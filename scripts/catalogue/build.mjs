// Builds scripts/catalogue/catalogue.json (item id, names, quality, required level, class) from the Forever item tables of a Wago export.
// The Forever tables carry no name for part of the old items: those names come from the WoW Classic Era tables, by the same id.
// Each row also carries the item's icon FileDataID (0 when unknown): the Forever Item table first, then the Classic Era
// Item table for the same id. `mise run catalogue`. The folder comes from AGIO_WAGO_DIR or the key wagoDir of scripts/local.json
// (git-ignored). Inputs, all in that folder: wago-forever-enUS/Item.csv, wago-forever-enUS/ItemSparse.csv,
// wago-forever-esMX/ItemSparse_esES.csv, wago-era-enUS/ItemSparse.csv, wago-era-esES/ItemSparse.csv and wago-era-enUS/Item.csv
// (the Classic Era Item table, copied from the Wago export's fx/era folder).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const LOCAL = join(ROOT, "scripts", "local.json");
const OUT = join(ROOT, "scripts", "catalogue", "catalogue.json");
const MAX_BYTES = 2_500_000; // a build input, never served: only the priced items reach public/data
// The row layout of the catalogue and of the items file: [id, name es, name en, quality, level, class, subclass, icon].
const CATALOGUE_VERSION = 2;

// The inputs, relative to the Wago folder. Columns are looked up by name in each header row.
const TABLES = {
  item: { path: ["wago-forever-enUS", "Item.csv"], columns: ["ID", "ClassID", "SubclassID", "IconFileDataID"] },
  eraItem: { path: ["wago-era-enUS", "Item.csv"], columns: ["ID", "IconFileDataID"] },
  enSparse: { path: ["wago-forever-enUS", "ItemSparse.csv"], columns: ["ID", "Display_lang", "OverallQualityID", "RequiredLevel"] },
  esSparse: { path: ["wago-forever-esMX", "ItemSparse_esES.csv"], columns: ["ID", "Display_lang", "OverallQualityID", "RequiredLevel"] },
  enEra: { path: ["wago-era-enUS", "ItemSparse.csv"], columns: ["ID", "Display_lang", "OverallQualityID", "RequiredLevel"] },
  esEra: { path: ["wago-era-esES", "ItemSparse.csv"], columns: ["ID", "Display_lang", "OverallQualityID", "RequiredLevel"] },
};

/** Error for a failed build step: its message is printed as is, without a stack. */
class BuildError extends Error {}

/** Reads scripts/local.json (git-ignored private settings), or an empty object when it is absent. */
function readLocalConfig() {
  if (!existsSync(LOCAL)) return {};
  try {
    return JSON.parse(readFileSync(LOCAL, "utf8"));
  } catch {
    throw new BuildError("scripts/local.json is not valid JSON");
  }
}

/**
 * Parses CSV text into rows of fields: quoted fields, "" escapes, commas and line breaks inside quotes.
 * @param {string} text
 * @returns {string[][]}
 */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 2;
        } else {
          quoted = false;
          i += 1;
        }
      } else {
        field += c;
        i += 1;
      }
    } else if (c === '"') {
      quoted = true;
      i += 1;
    } else if (c === ",") {
      row.push(field);
      field = "";
      i += 1;
    } else if (c === "\r" || c === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      i += c === "\r" && text[i + 1] === "\n" ? 2 : 1;
    } else {
      field += c;
      i += 1;
    }
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => !(r.length === 1 && r[0] === ""));
}

/**
 * Reads one Wago table and maps its required columns to their indexes in the header row.
 * @param {keyof typeof TABLES} key
 * @param {string} wagoDir
 * @returns {{ rows: string[][], col: Record<string, number> }}
 */
function readTable(key, wagoDir) {
  const { path, columns } = TABLES[key];
  const label = path.join("/");
  const file = join(wagoDir, ...path);
  if (!existsSync(file)) throw new BuildError(`missing input: ${label}`);
  const [header, ...rows] = parseCsv(readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
  const col = {};
  for (const name of columns) {
    const index = header.indexOf(name);
    if (index === -1) throw new BuildError(`${label}: column ${name} not found`);
    col[name] = index;
  }
  return { rows, col };
}

/**
 * Maps item id to its names, quality and required level from one ItemSparse table.
 * @param {{ rows: string[][], col: Record<string, number> }} table
 * @returns {Map<number, { name: string, quality: number, level: number }>}
 */
function readSparse(table) {
  const byId = new Map();
  for (const r of table.rows) {
    const id = Number(r[table.col.ID]);
    if (!Number.isInteger(id) || byId.has(id)) continue;
    byId.set(id, {
      name: (r[table.col.Display_lang] ?? "").trim(),
      quality: Number(r[table.col.OverallQualityID]) || 0,
      level: Number(r[table.col.RequiredLevel]) || 0,
    });
  }
  return byId;
}

/**
 * Maps item id to its icon FileDataID, leaving out the ids with no icon (0 or empty).
 * @param {{ rows: string[][], col: Record<string, number> }} table an Item table with an IconFileDataID column
 * @returns {Map<number, number>}
 */
function readIcons(table) {
  const byId = new Map();
  for (const r of table.rows) {
    const id = Number(r[table.col.ID]);
    const icon = Number(r[table.col.IconFileDataID]);
    if (!Number.isInteger(id) || byId.has(id)) continue;
    if (Number.isInteger(icon) && icon > 0) byId.set(id, icon);
  }
  return byId;
}

/**
 * Adds the items of a second table that the first one does not name.
 * @param {Map<number, { name: string, quality: number, level: number }>} main
 * @param {Map<number, { name: string, quality: number, level: number }>} fallback
 * @returns {number} how many were added
 */
function addUnnamed(main, fallback) {
  let added = 0;
  for (const [id, value] of fallback) {
    if (value.name && !main.get(id)?.name) {
      main.set(id, value);
      added += 1;
    }
  }
  return added;
}

/**
 * Builds the catalogue rows, sorted by id: items with at least one name, and the other language as fallback.
 * The icon is the Forever Item table's, or the Classic Era one for the same id; 0 when neither has it.
 * @param {{ rows: string[][], col: Record<string, number> }} item
 * @param {Map<number, { name: string, quality: number, level: number }>} en
 * @param {Map<number, { name: string, quality: number, level: number }>} es
 * @param {Map<number, number>} eraIcons icon FileDataIDs of the Classic Era Item table
 * @returns {{ items: unknown[][], skipped: number, sparseOnly: number, iconFromEra: number }}
 */
function buildCatalogue(item, en, es, eraIcons) {
  const items = [];
  const seen = new Set();
  let skipped = 0;
  let iconFromEra = 0;
  for (const r of item.rows) {
    const id = Number(r[item.col.ID]);
    if (!Number.isInteger(id) || seen.has(id)) continue;
    seen.add(id);
    const e = en.get(id);
    const s = es.get(id);
    let nameEn = e?.name ?? "";
    let nameEs = s?.name ?? "";
    if (!nameEn && !nameEs) {
      skipped += 1;
      continue;
    }
    nameEn ||= nameEs;
    nameEs ||= nameEn;
    const base = e ?? s;
    let icon = Number(r[item.col.IconFileDataID]);
    if (!Number.isInteger(icon) || icon <= 0) {
      icon = eraIcons.get(id) ?? 0;
      if (icon) iconFromEra += 1;
    }
    items.push([id, nameEs, nameEn, base.quality, base.level, Number(r[item.col.ClassID]) || 0, Number(r[item.col.SubclassID]) || 0, icon]);
  }
  items.sort((a, b) => a[0] - b[0]);
  const sparseOnly = [...new Set([...en.keys(), ...es.keys()])].filter((id) => !seen.has(id)).length;
  return { items, skipped, sparseOnly, iconFromEra };
}

/**
 * Generates scripts/catalogue/catalogue.json, or fails without writing when it would be over the size limit.
 * @returns {Promise<void>}
 */
async function main() {
  const local = readLocalConfig();
  const wagoDir = process.env.AGIO_WAGO_DIR || local.wagoDir;
  if (!wagoDir) throw new BuildError("set AGIO_WAGO_DIR or the key wagoDir in scripts/local.json");

  const item = readTable("item", wagoDir);
  const en = readSparse(readTable("enSparse", wagoDir));
  const es = readSparse(readTable("esSparse", wagoDir));
  const forever = new Set([...en.keys(), ...es.keys()]);
  addUnnamed(en, readSparse(readTable("enEra", wagoDir)));
  addUnnamed(es, readSparse(readTable("esEra", wagoDir)));
  const eraIcons = readIcons(readTable("eraItem", wagoDir));
  const { items, skipped, sparseOnly, iconFromEra } = buildCatalogue(item, en, es, eraIcons);

  const text = JSON.stringify({ v: CATALOGUE_VERSION, items });
  const bytes = Buffer.byteLength(text, "utf8");
  if (bytes > MAX_BYTES) {
    throw new BuildError(`catalogue is ${bytes} bytes, over the ${MAX_BYTES} byte limit: nothing written`);
  }
  writeFileSync(OUT, text, "utf8");
  console.log(`catalogue: ${items.length} items, ${bytes} bytes`);
  console.log(`named by the Classic Era tables: ${items.filter((row) => !forever.has(row[0])).length}`);
  console.log(`skipped without any name: ${skipped}; named in the sparse tables but missing from Item.csv: ${sparseOnly}`);
  const icons = new Set(items.map((row) => row[7]).filter((icon) => icon > 0));
  console.log(`icons: ${icons.size} distinct FileDataIDs; ${items.length - items.filter((row) => row[7] > 0).length} items without one; ${iconFromEra} taken from the Classic Era table`);
}

main().catch((error) => {
  console.error(`catalogue: ${error instanceof BuildError ? error.message : "unexpected error " + (error.code ?? error.name)}`);
  process.exitCode = 1;
});
