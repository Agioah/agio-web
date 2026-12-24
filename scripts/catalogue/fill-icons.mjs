// Gives an icon to the catalogue rows that have none: `node scripts/catalogue/fill-icons.mjs --dir <folder>`. The Item table leaves the
// icon at 0 for the items (armour, mostly) whose icon comes from their appearance, so it is read from there:
// ItemModifiedAppearance (item -> appearance) and ItemAppearance (appearance -> DefaultIconFileDataID), both CSV files of the
// Forever build. Run it after `mise run catalogue`, then `mise run data`. A row that already has an icon is never changed.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const CATALOGUE = join(resolve(dirname(fileURLToPath(import.meta.url)), "..", ".."), "scripts", "catalogue", "catalogue.json");

/**
 * Reads the numeric columns of a CSV file with no quoted fields.
 * @param {string} path
 * @param {string[]} columns
 * @returns {number[][]}
 */
function readNumbers(path, columns) {
  const [head, ...lines] = readFileSync(path, "utf8").split(/\r?\n/);
  const at = columns.map((name) => head.split(",").indexOf(name));
  if (at.includes(-1)) throw new Error(`a column of ${columns.join(", ")} is missing`);
  return lines.filter(Boolean).map((line) => { const cells = line.split(","); return at.map((i) => Number(cells[i])); });
}

const flag = process.argv.indexOf("--dir");
const dir = flag === -1 ? null : process.argv[flag + 1];
if (!dir) {
  console.error("usage: node scripts/catalogue/fill-icons.mjs --dir <folder with ItemModifiedAppearance.csv and ItemAppearance.csv>");
  process.exit(2);
}
const icons = new Map(readNumbers(join(dir, "ItemAppearance.csv"), ["ID", "DefaultIconFileDataID"]));
const byItem = new Map();
// The first appearance (OrderIndex 0) is the item's own look.
for (const [item, appearance, order] of readNumbers(join(dir, "ItemModifiedAppearance.csv"), ["ItemID", "ItemAppearanceID", "OrderIndex"]).sort((a, b) => a[2] - b[2])) {
  const icon = icons.get(appearance);
  if (icon > 0 && !byItem.has(item)) byItem.set(item, icon);
}
const catalogue = JSON.parse(readFileSync(CATALOGUE, "utf8"));
let missing = 0, filled = 0;
for (const row of catalogue.items) {
  if (row[7]) continue;
  missing += 1;
  const icon = byItem.get(row[0]);
  if (icon) { row[7] = icon; filled += 1; }
}
writeFileSync(CATALOGUE, JSON.stringify(catalogue));
console.log(`items without an icon: ${missing}; filled from their appearance: ${filled}`);
