// The icons of the website's sample data: the home page's example items and the ready-made lists. Their ids are read by
// loading the sample modules of src/data (TypeScript, transpiled here) in an empty sandbox; their icon FileDataIDs come from
// scripts/catalogue/catalogue.json. The result is written to src/data/sample-icons.json, which the page bundles, so the page never
// downloads the catalogue just to show these few icons.
//   node scripts/icons/samples.mjs           write src/data/sample-icons.json
//   node scripts/icons/samples.mjs --check   fail when the file is not what the sample data gives (writes nothing)
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const DATA = join(ROOT, "src", "data");
const CATALOGUE = join(ROOT, "scripts", "catalogue", "catalogue.json");
const OUT = join(DATA, "sample-icons.json");

/**
 * Loads a TypeScript module of src/ in a fresh sandbox. It is transpiled to CommonJS; its relative imports are loaded the same
 * way, once each. Only the modules of the sample data are loaded, and they touch no browser global when they load.
 * @param {string} file absolute path of a .ts file
 * @param {Map<string, { exports: Record<string, unknown> }>} cache modules loaded so far, by path
 * @returns {Record<string, unknown>} the module's exports
 */
function loadModule(file, cache = new Map()) {
  if (cache.has(file)) return cache.get(file).exports;
  const { outputText } = ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
    fileName: file,
  });
  const module = { exports: {} };
  cache.set(file, module);
  const load = (spec) => {
    const own = spec.startsWith("@/");
    if (!own && !spec.startsWith("."))
      throw new Error(
        `samples: only the site's own modules load, got "${spec}" in ${file}`,
      );
    const path = own
      ? join(ROOT, "src", spec.slice(2))
      : resolve(dirname(file), spec);
    return loadModule(existsSync(`${path}.ts`) ? `${path}.ts` : path, cache);
  };
  const factory = runInNewContext(
    `(function (exports, require, module) {\n${outputText}\n})`,
    {},
  );
  factory(module.exports, load, module);
  return module.exports;
}

/**
 * Returns the item ids of the sample data in src/data/sample.ts and src/data/ready.ts.
 * @param {string} dataDir
 * @returns {number[]}
 */
export function sampleItemIds(dataDir = DATA) {
  const sample = loadModule(resolve(dataDir, "sample.ts"));
  const ready = loadModule(resolve(dataDir, "ready.ts"));
  const ids = [
    ...sample.ITEMS.map((i) => i.id),
    ...ready.READY_LISTS.flatMap((l) =>
      l.groups.flatMap((g) => g.items.map((i) => i.id)),
    ),
  ];
  return [...new Set(ids)]
    .filter((id) => Number.isInteger(id) && id > 0)
    .sort((a, b) => a - b);
}

/**
 * Maps each of the given item ids to its icon FileDataID in the catalogue. Ids without an icon, or missing from the catalogue, are left out.
 * @param {unknown[][]} catalogueRows rows of scripts/catalogue/catalogue.json: [id, es, en, quality, level, class, subclass, icon]
 * @param {number[]} ids
 * @returns {Map<number, number>}
 */
export function sampleIcons(catalogueRows, ids) {
  const wanted = new Set(ids);
  const icons = new Map();
  for (const row of catalogueRows) {
    const [id, , , , , , , icon] = row;
    if (wanted.has(id) && Number.isInteger(icon) && icon > 0)
      icons.set(id, icon);
  }
  return icons;
}

/**
 * The text of src/data/sample-icons.json for the given map: an object from item id to icon, sorted by id, with a final newline.
 * @param {Map<number, number>} icons
 * @returns {string}
 */
export function sampleIconsJson(icons) {
  const sorted = [...icons].sort((a, b) => a[0] - b[0]);
  return `${JSON.stringify(Object.fromEntries(sorted), null, 2)}\n`;
}

/**
 * Builds the sample icons file from the catalogue and the sample data.
 * @returns {{ text: string, count: number }}
 */
export function buildSampleIcons() {
  const catalogueRows = JSON.parse(readFileSync(CATALOGUE, "utf8")).items;
  const icons = sampleIcons(catalogueRows, sampleItemIds(DATA));
  return { text: sampleIconsJson(icons), count: icons.size };
}

const isMain =
  process.argv[1] !== undefined &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const rel = "src/data/sample-icons.json";
  const { text, count } = buildSampleIcons();
  if (process.argv.includes("--check")) {
    const current = existsSync(OUT) ? readFileSync(OUT, "utf8") : null;
    if (current !== text) {
      console.error(`${rel} is out of date: run node scripts/icons/samples.mjs`);
      process.exit(1);
    }
    console.log(`${rel} is up to date: ${count} sample icons`);
  } else {
    writeFileSync(OUT, text, "utf8");
    console.log(`${rel} written: ${count} sample icons`);
  }
}
