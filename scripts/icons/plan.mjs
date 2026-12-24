// Lists the item icons the website shows, one FileDataID per line: `node scripts/icons/plan.mjs ids [--out <file>]` (`mise run icons:ids`).
// The list is the items file the site serves (public/data/, after `mise run data`) when it exists, else scripts/catalogue/catalogue.json,
// plus the icons of the sample data (scripts/icons/samples.mjs). It is the input of the game-client step (`viewer:item-icons`
// in the Agio repository); the conversion and the upload run in the Agio server tools, not here.
// `node scripts/icons/plan.mjs sheets` writes src/data/icon-sheets.json, the plan of the icon sheets the Agio tool builds and the pages
// read (after `mise run data`; upload the new sheets before the site is published).
// The default file is node_modules/.cache/agio-icons/ids.txt, which git ignores.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { sampleIcons, sampleItemIds } from "./samples.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const CATALOGUE = join(ROOT, "scripts", "catalogue", "catalogue.json");
const DATA_SRC = join(ROOT, "src", "data");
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
      "scripts/catalogue/catalogue.json is missing: run mise run catalogue first",
    );
  return {
    source: "scripts/catalogue/catalogue.json",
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
    sampleItemIds(DATA_SRC),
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

const PLAN = join(ROOT, "src", "data", "icon-sheets.json");
// The grid of a sheet: ten icons a row, a hundred a sheet, 64 pixels each. ENCODING changes when the Agio tool draws them another way.
const COLUMNS = 10, PER_SHEET = 100, CELL = 64, ENCODING = "webp-82";

/**
 * Units sold per day of each item, over all the houses of public/data (0 when it has not been generated).
 * @returns {Map<number, number>}
 */
function salesByItem() {
  const sold = new Map();
  if (!existsSync(DATA)) return sold;
  for (const name of readdirSync(DATA).filter((n) => n.startsWith("prices-")))
    for (const row of JSON.parse(readFileSync(join(DATA, name), "utf8")).rows)
      sold.set(row[0], (sold.get(row[0]) ?? 0) + (row[4] ?? 0));
  return sold;
}

/**
 * Writes src/data/icon-sheets.json: which icon is on which sheet. The first sheet is the home's own (its sample items). Then each
 * category (item class) has its own sheets: its most sold items on the first one, the rest by subclass. An icon that several
 * categories share is on the sheet of the category that sells it most. A sheet is named after its content.
 */
function sheets() {
  const { source, rows } = itemRows();
  const catalogue = JSON.parse(readFileSync(CATALOGUE, "utf8")).items;
  const sold = salesByItem();
  const plan = { v: 1, columns: COLUMNS, cell: CELL, sheets: [] };
  const push = (group, icons) => {
    const hash = createHash("sha256").update(`${ENCODING} ${COLUMNS} ${CELL} ${icons.join(" ")}`).digest("hex").slice(0, 12);
    plan.sheets.push({ name: `sheet-${hash}`, group, icons });
  };
  push("home", [...new Set(sampleIcons(catalogue, sampleItemIds(DATA_SRC)).values())]);
  const bySales = (a, b) => (sold.get(b[0]) ?? 0) - (sold.get(a[0]) ?? 0) || a[0] - b[0];
  const taken = new Set(), classes = new Map();
  for (const row of rows.filter((r) => r[7] > 0).sort(bySales)) {
    if (taken.has(row[7])) continue;
    taken.add(row[7]);
    if (!classes.has(row[5])) classes.set(row[5], []);
    classes.get(row[5]).push(row);
  }
  for (const [cls, list] of [...classes].sort((a, b) => a[0] - b[0])) {
    const rest = list.slice(PER_SHEET).sort((a, b) => a[6] - b[6] || bySales(a, b));
    const ordered = [...list.slice(0, PER_SHEET), ...rest].map((row) => row[7]);
    for (let i = 0; i < ordered.length; i += PER_SHEET) push(cls, ordered.slice(i, i + PER_SHEET));
  }
  writeFileSync(PLAN, `${JSON.stringify(plan)}\n`, "utf8");
  console.log(`source: ${source}`);
  for (const sheet of plan.sheets) console.log(`${sheet.name}: ${sheet.group === "home" ? "home" : `class ${sheet.group}`}, ${sheet.icons.length} icons`);
}

const [command, ...rest] = process.argv.slice(2);
try {
  if (command === "ids") ids(rest);
  else if (command === "sheets") sheets();
  else throw new StepError("usage: node scripts/icons/plan.mjs ids [--out <file>] | sheets");
} catch (error) {
  console.error(
    `icons: ${error instanceof StepError ? error.message : "unexpected error " + (error.code ?? error.name)}`,
  );
  process.exitCode = 1;
}
