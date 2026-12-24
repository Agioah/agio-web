// Lists the item icons the website shows, one FileDataID per line: `node scripts/icons.mjs ids [--out <file>]` (`mise run icons:ids`).
// The list is the items file the site serves (public/data/, after `mise run data`) when it exists, else scripts/catalogue.json,
// plus the icons of the sample data (scripts/sample-icons.mjs). It is the input of the game-client step (`viewer:item-icons`
// in the Agio repository); the conversion and the upload run in the Agio server tools, not here.
// The default file is node_modules/.cache/agio-icons/ids.txt, which git ignores.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { sampleIcons, sampleItemIds } from "./sample-icons.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const CATALOGUE = join(ROOT, "scripts", "catalogue.json");
const PROTOTYPE = join(ROOT, "prototype");
const DATA = join(ROOT, "public", "data");
const DEFAULT_OUT = join(
  ROOT,
  "node_modules",
  ".cache",
  "agio-icons",
  "ids.txt",
);

/** Error for a failed step: its message is printed as is, without a stack. */
class StepError extends Error {}

/**
 * Returns the value of a --name flag, or null when it is absent.
 * @param {string[]} argv
 * @param {string} name
 * @returns {string | null}
 */
function flagValue(argv, name) {
  const at = argv.indexOf(name);
  if (at === -1) return null;
  const value = argv[at + 1];
  if (!value || value.startsWith("--"))
    throw new StepError(`${name} needs a value`);
  return value;
}

/**
 * Reads the item rows the site serves, or the catalogue when the site's data has not been generated.
 * @returns {{ source: string, rows: unknown[][] }}
 */
function itemRows() {
  const index = join(DATA, "index.json");
  if (existsSync(index)) {
    const file = JSON.parse(readFileSync(index, "utf8")).items?.file;
    if (typeof file !== "string" || !file)
      throw new StepError("public/data/index.json lists no items file");
    return {
      source: `public/data/${file}`,
      rows: JSON.parse(readFileSync(join(DATA, file), "utf8")).items,
    };
  }
  if (!existsSync(CATALOGUE))
    throw new StepError(
      "scripts/catalogue.json is missing: run mise run catalogue first",
    );
  return {
    source: "scripts/catalogue.json",
    rows: JSON.parse(readFileSync(CATALOGUE, "utf8")).items,
  };
}

/**
 * Writes the distinct icon FileDataIDs, sorted, one per line.
 * @param {string[]} argv the arguments after `ids`
 */
function ids(argv) {
  const out = resolve(flagValue(argv, "--out") ?? DEFAULT_OUT);
  const { source, rows } = itemRows();
  const found = new Set();
  let withoutIcon = 0;
  for (const row of rows) {
    const icon = row[7];
    if (Number.isInteger(icon) && icon > 0) found.add(icon);
    else withoutIcon += 1;
  }
  const sample = sampleIcons(
    JSON.parse(readFileSync(CATALOGUE, "utf8")).items,
    sampleItemIds(PROTOTYPE),
  );
  for (const icon of sample.values()) found.add(icon);

  const list = [...found].sort((a, b) => a - b);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, list.map((id) => `${id}\n`).join(""), "utf8");
  console.log(`source: ${source}`);
  console.log(`items: ${rows.length}, without an icon: ${withoutIcon}`);
  console.log(`sample icons added: ${sample.size}`);
  console.log(`ids: ${list.length} distinct FileDataIDs written`);
}

const [command, ...rest] = process.argv.slice(2);
try {
  if (command === "ids") ids(rest);
  else throw new StepError("usage: node scripts/icons.mjs ids [--out <file>]");
} catch (error) {
  console.error(
    `icons: ${error instanceof StepError ? error.message : "unexpected error " + (error.code ?? error.name)}`,
  );
  process.exitCode = 1;
}
