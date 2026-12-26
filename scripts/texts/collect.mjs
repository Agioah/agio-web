// The English texts of the site that need a translation, read from the sources: the second argument of every L(es, en), the
// text tables and the { es, en } texts. A value inside a text is written as {0}, {1}. Item names of the game are not texts.
// Exports: collect() -> Map(English text -> Spanish text).
import { globSync, readFileSync } from "node:fs";
import ts from "typescript";

/** The tables whose texts are shown through L(es, en) with variables: their name and where the Spanish text is in a row. */
const TABLES = {
  TYPES: 1,
  FACTIONS: 1,
  QUALITY: 1,
  SORTS: 1,
  NAVS: 1,
  PALETTES: 1,
  LANGUAGES: 1,
  ILL_TEXT: 0,
  CATS: 0,
};

/** The text of a literal or a template, with its values as {n}. Null for anything else. */
function textOf(node) {
  if (ts.isStringLiteralLike(node)) return node.text;
  if (ts.isTemplateExpression(node))
    return (
      node.head.text +
      node.templateSpans.map((s, i) => `{${i}}${s.literal.text}`).join("")
    );
  return null;
}

export function collect() {
  const texts = new Map();
  // A colour code (the palettes of the skins) is data, not a text.
  const add = (es, en) => {
    if (en && /\p{L}/u.test(en.replace(/\{\d+\}/g, "")) && !/^#[0-9a-f]{3,8}$/i.test(en))
      texts.set(en, es);
  };
  const rows = (node, at) => {
    if (ts.isArrayLiteralExpression(node)) {
      const es = node.elements[at];
      const en = node.elements[at + 1];
      if (es && en && ts.isStringLiteralLike(es) && ts.isStringLiteralLike(en))
        add(es.text, en.text);
    }
    ts.forEachChild(node, (child) => rows(child, at));
  };
  const files = globSync("src/**/*.{ts,astro}").filter(
    (f) => !f.endsWith(".test.ts"),
  );
  for (const file of files) {
    let code = readFileSync(file, "utf8");
    // The frontmatter of an Astro file is TypeScript; its markup is read as TSX.
    if (file.endsWith(".astro")) code = code.replace(/^---$/gm, "");
    const source = ts.createSourceFile(
      file,
      code,
      ts.ScriptTarget.Latest,
      true,
      file.endsWith(".astro") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
    );
    const visit = (node) => {
      if (ts.isCallExpression(node)) {
        const name = node.expression.getText(source);
        const args = name === "textIn" ? node.arguments.slice(1) : node.arguments;
        if ((name === "L" || name === "textIn") && args.length === 2) {
          const [es, en] = args.map(textOf);
          if (en !== null) add(es, en);
        }
      }
      if (ts.isVariableDeclaration(node) && node.initializer) {
        const at = TABLES[node.name.getText(source)];
        if (at !== undefined) rows(node.initializer, at);
      }
      // { es, en } with texts or lists of texts; an object with an id is an item of the game.
      if (ts.isObjectLiteralExpression(node)) {
        const prop = (key) =>
          node.properties.find(
            (p) => p.name && p.name.getText(source).replace(/"/g, "") === key,
          )?.initializer;
        const es = prop("es");
        const en = prop("en");
        if (es && en && !prop("id")) pair(es, en);
      }
      ts.forEachChild(node, visit);
    };
    const pair = (es, en) => {
      if (textOf(en) !== null) add(textOf(es), textOf(en));
      else if (ts.isArrayLiteralExpression(en))
        en.elements.forEach((e, i) => pair(es.elements[i], e));
      else if (ts.isObjectLiteralExpression(en))
        en.properties.forEach((p, i) =>
          pair(es.properties[i].initializer, p.initializer),
        );
    };
    visit(source);
  }
  return texts;
}
