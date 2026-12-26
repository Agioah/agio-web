// Checks the translations of the site (src/texts/<lang>.json, one file per translated language) against the English texts of
// the sources (collect.mjs). A text is right when: it is present and not empty; the file has no key that is not a text of the
// sources; every placeholder {n} of the English text is there, once; the HTML tags are the same, in the same number; no
// straight double quote is written outside a tag; no < > & more than the English text has; and the spaces at the start and
// at the end are the same.
// Exports: problemsOf(lang, texts, wanted) -> string[], one message per problem ([] when the texts are right).
// Usage: node scripts/texts/check.mjs [folder]   (the default is src/texts). Prints one line per problem and exits 1.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { EXTRA_LANGS } from "../../src/config/paths.ts";
import { collect } from "./collect.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const PLACEHOLDER = /\{(\d+)\}/g;
const TAG = /<\/?[a-zA-Z][^<>]*>/g;

/** The placeholders of a text, as the numbers in braces ("{0}" is "0"). */
const placeholdersOf = (text) => [...text.matchAll(PLACEHOLDER)].map((m) => m[1]);

/** The HTML tags of a text, in the order they appear. */
const tagsOf = (text) => text.match(TAG) ?? [];

/** The count of a character in a text. */
const countOf = (text, char) => text.split(char).length - 1;

/** The problems of the translations of one language. texts is the file's object, wanted the Map of the sources (English -> Spanish). */
export function problemsOf(lang, texts, wanted) {
  const problems = [];
  const bad = (en, what) =>
    problems.push(`${lang}: ${JSON.stringify(en).slice(0, 90)}: ${what}`);

  if (typeof texts !== "object" || texts === null || Array.isArray(texts)) {
    problems.push(`${lang}: the file is not a JSON object of English -> translation`);
    return problems;
  }

  for (const key of Object.keys(texts))
    if (!wanted.has(key))
      problems.push(`${lang}: extra key ${JSON.stringify(key).slice(0, 90)}, not a text of the sources`);

  for (const en of wanted.keys()) {
    if (!Object.hasOwn(texts, en)) {
      bad(en, "missing");
      continue;
    }
    const text = texts[en];
    if (typeof text !== "string" || text.trim() === "") {
      bad(en, "empty");
      continue;
    }

    // Each placeholder of the English text, once; no other placeholder.
    const want = [...new Set(placeholdersOf(en))];
    for (const n of want) {
      const count = placeholdersOf(text).filter((p) => p === n).length;
      if (count !== 1) bad(en, `placeholder {${n}} appears ${count} times, once is needed`);
    }
    for (const n of new Set(placeholdersOf(text)))
      if (!want.includes(n)) bad(en, `placeholder {${n}} is not in the English text`);

    // The same HTML tags, in the same number.
    const tagsEn = tagsOf(en).sort();
    const tagsText = tagsOf(text).sort();
    if (tagsEn.join("\n") !== tagsText.join("\n"))
      bad(en, `HTML tags differ: expected ${tagsEn.join(" ") || "none"}, found ${tagsText.join(" ") || "none"}`);

    // No straight double quote outside a tag (use « » or “ ”).
    if (text.split(TAG).some((part) => part.includes('"')))
      bad(en, 'straight double quote (") outside a tag');

    // No < > & beyond what the English text has.
    for (const char of ["<", ">", "&"])
      if (countOf(text, char) > countOf(en, char))
        bad(en, `"${char}" appears ${countOf(text, char)} times, the English text has ${countOf(en, char)}`);

    // The same spaces at the start and at the end.
    const lead = (s) => s.match(/^\s*/)[0];
    const trail = (s) => s.match(/\s*$/)[0];
    if (lead(text) !== lead(en)) bad(en, "the spaces at the start differ");
    if (trail(text) !== trail(en)) bad(en, "the spaces at the end differ");
  }
  return problems;
}

// The command line: every src/texts/<lang>.json (or the folder given).
if (import.meta.url === pathToFileURL(resolve(process.argv[1] ?? "")).href) {
  const folder = resolve(process.argv[2] ?? join(ROOT, "src", "texts"));
  // collect() reads the sources from the repository root.
  process.chdir(ROOT);
  const wanted = collect();
  const problems = [];
  for (const lang of EXTRA_LANGS) {
    const file = join(folder, `${lang}.json`);
    if (!existsSync(file)) {
      problems.push(`${lang}: ${file} is missing`);
      continue;
    }
    let texts;
    try {
      texts = JSON.parse(readFileSync(file, "utf8"));
    } catch (error) {
      problems.push(`${lang}: ${file} is not valid JSON (${error.message})`);
      continue;
    }
    problems.push(...problemsOf(lang, texts, wanted));
  }
  if (problems.length) {
    for (const problem of problems) console.error(problem);
    process.exit(1);
  }
  console.log(
    `ok   texts: ${EXTRA_LANGS.length} languages, ${wanted.size} texts each, in ${folder}`,
  );
}
