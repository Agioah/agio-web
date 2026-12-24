// Generates the public price data into public/data/ from the Agio Vault pricebook files, read from R2 or from a local folder.
// `mise run data`. The bucket comes from AGIO_DATA_BUCKET or the key bucket of scripts/local.json (git-ignored);
// AGIO_DATA_PREFIX is an optional folder in the bucket. `--from-dir <dir>` reads the same file names from a local folder.
// Only the published columns leave this script; a leak check re-reads the output and removes it on any problem.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const OUT_DIR = join(ROOT, "public", "data");
const WORK = join(ROOT, "node_modules", ".cache", "agio-data");
const WRANGLER = join(ROOT, "node_modules", "wrangler", "bin", "wrangler.js");
const LOCAL = join(ROOT, "scripts", "local.json");
const CATALOGUE = join(ROOT, "scripts", "catalogue", "catalogue.json");

const MANIFEST = "manifest.json";
const MANIFEST_SCHEMA = "agio_vault.manifest";
// The only pricebook files that feed the page: the blizzard houses of the four regions.
const HOUSE_FILE = /^pricebook_(us|eu|kr|tw)_(normal|pvp|roleplay|roleplay_pvp)_(alliance|horde|neutral)_blizzard_\d+_\d+\.lua$/;
const HOUSE_KEY = /^(us|eu|kr|tw)-(normal|pvp|roleplay|roleplay_pvp)-(alliance|horde|neutral)$/;
// The columns of every house file, in the order of its packed rows. Any other layout fails the build.
const COLUMNS = ["lowest", "typical", "longTerm", "salesPerDay", "listings", "asOfDay", "recent", "asOfHour"];
// The items file has one row per item: [id, name es, name en, quality, level, class, subclass, icon FileDataID or 0].
// A catalogue made before the icon column has 7 fields per row; its rows get 0 as the icon.
const ITEMS_VERSION = 2;
const ITEM_FIELDS = 8;
// Files this script owns in public/data/: the only ones deleted before a rewrite.
const OUTPUT_NAME = /^(index\.json|prices-.+\.json|items-.+\.json)$/;
const OUTPUT_PATTERN = {
  index: /^index\.json$/,
  prices: /^prices-((?:us|eu|kr|tw)-(?:normal|pvp|roleplay|roleplay_pvp)-(?:alliance|horde|neutral))-([0-9a-f]{10})\.json$/,
  items: /^items-([0-9a-f]{10})\.json$/,
};
// Words that must never reach the public files: the unpublished columns and the Forever and history tables.
const FORBIDDEN = /typical|longTerm|forever|history|asOfDay/;

/** Error for a failed build step: its message is printed as is, without a stack or any path. */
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
 * Returns the value of --from-dir, or null when the flag is absent.
 * @param {string[]} argv
 * @returns {string | null}
 */
function readFromDirArg(argv) {
  const at = argv.indexOf("--from-dir");
  if (at === -1) return null;
  const value = argv[at + 1];
  if (!value || value.startsWith("--")) throw new BuildError("--from-dir needs a folder");
  return resolve(value);
}

/**
 * Removes the paths that could show in a message: the repository, the home folder and account ids.
 * @param {string} text
 * @param {string} bucket
 * @returns {string}
 */
function redact(text, bucket) {
  let out = text.split(ROOT).join("<repo>").split(homedir()).join("~");
  if (bucket) out = out.split(bucket).join("<bucket>");
  return out.replace(/\b[0-9a-f]{32}\b/g, "<id>").replace(/\s+/g, " ").trim().slice(0, 300);
}

/**
 * Downloads one object of the bucket with wrangler (read only) into dest.
 * @param {string} bucket
 * @param {string} key
 * @param {string} dest
 */
function downloadFromR2(bucket, key, dest) {
  const run = spawnSync(
    process.execPath,
    [WRANGLER, "r2", "object", "get", `${bucket}/${key}`, "--remote", "--file", dest],
    {
      cwd: ROOT,
      encoding: "utf8",
      timeout: 300_000,
      windowsHide: true,
      env: { ...process.env, WRANGLER_LOG: "error", WRANGLER_SEND_METRICS: "false" },
    },
  );
  if (run.error || run.status !== 0) {
    const detail = redact(run.stderr || run.error?.message || `exit ${run.status}`, bucket);
    throw new BuildError(`download of ${key} from R2 failed: ${detail}`);
  }
}

/**
 * Returns a reader for the source files: a local folder, or the R2 bucket downloaded one file at a time.
 * @param {{ fromDir: string | null, bucket: string, prefix: string }} source
 * @returns {(name: string) => Buffer}
 */
function openSource({ fromDir, bucket, prefix }) {
  if (fromDir) {
    return (name) => {
      const file = join(fromDir, name);
      if (!existsSync(file)) throw new BuildError(`missing file in the local folder: ${name}`);
      return readFileSync(file);
    };
  }
  return (name) => {
    mkdirSync(WORK, { recursive: true });
    const dest = join(WORK, name);
    downloadFromR2(bucket, prefix ? `${prefix}/${name}` : name, dest);
    const bytes = readFileSync(dest);
    rmSync(dest, { force: true });
    return bytes;
  };
}

/**
 * Returns the first 10 hex characters of the sha256 of a text's UTF-8 bytes.
 * @param {string} text
 * @returns {string}
 */
function hashOf(text) {
  return createHash("sha256").update(text, "utf8").digest("hex").slice(0, 10);
}

/**
 * Parses the manifest and checks its schema.
 * @param {Buffer} bytes
 * @returns {{ name: string, sha256: string, size: number }[]}
 */
function parseManifest(bytes) {
  let manifest;
  try {
    manifest = JSON.parse(bytes.toString("utf8"));
  } catch {
    throw new BuildError("manifest.json is not valid JSON");
  }
  if (manifest?.schema !== MANIFEST_SCHEMA || !Array.isArray(manifest.files)) {
    throw new BuildError(`manifest.json is not a ${MANIFEST_SCHEMA} manifest`);
  }
  return manifest.files;
}

/**
 * Fails when a downloaded file does not match its manifest entry (sha256 and size).
 * @param {{ name: string, sha256: string, size: number }} entry
 * @param {Buffer} bytes
 */
function verifyEntry(entry, bytes) {
  const sha = createHash("sha256").update(bytes).digest("hex");
  if (bytes.length !== entry.size || sha !== entry.sha256) {
    throw new BuildError(`${entry.name} does not match the manifest (size or sha256)`);
  }
}

/**
 * Compares two lists item by item.
 * @param {string[]} a
 * @param {string[]} b
 * @returns {boolean}
 */
function sameList(a, b) {
  return a.length === b.length && a.every((value, i) => value === b[i]);
}

/**
 * Rounds to two decimals.
 * @param {number} n
 * @returns {number}
 */
function round2(n) {
  return Math.round(n * 100) / 100;
}

/**
 * Parses one house pricebook and returns its rows with the published values only.
 * @param {string} text
 * @param {string} name
 * @returns {{ id: number, lowest: number, market: number, listings: number, salesPerDay: number, asOfHour: number }[]}
 */
function parseHouse(text, name) {
  if (!/\bpacked\s*=\s*true\b/.test(text)) throw new BuildError(`${name}: not a packed table`);
  const columnsMatch = /\bcolumns\s*=\s*\{([^}]*)\}/.exec(text);
  const columns = columnsMatch ? [...columnsMatch[1].matchAll(/"([^"]*)"/g)].map((m) => m[1]) : [];
  if (!sameList(columns, COLUMNS)) throw new BuildError(`${name}: the columns list differs from the expected one`);

  const dataMatch = /\bdata\s*=\s*\{/.exec(text);
  if (!dataMatch) throw new BuildError(`${name}: no data table`);
  const seen = new Set();
  const rows = [];
  for (const [, idText, packed] of text.slice(dataMatch.index).matchAll(/\[(\d+)\] = "([^"]*)"/g)) {
    const id = Number(idText);
    if (seen.has(id)) throw new BuildError(`${name}: row ${id} appears twice`);
    seen.add(id);
    const fields = packed.split(",");
    if (fields.length !== COLUMNS.length) throw new BuildError(`${name}: row ${id} has ${fields.length} fields`);
    const value = (column) => {
      const raw = fields[COLUMNS.indexOf(column)];
      const n = Number(raw);
      if (raw.trim() === "" || !Number.isFinite(n)) throw new BuildError(`${name}: row ${id} has a bad ${column}`);
      return n;
    };
    rows.push({
      id,
      lowest: value("lowest"),
      market: value("recent"),
      listings: value("listings"),
      salesPerDay: round2(value("salesPerDay")),
      asOfHour: value("asOfHour"),
    });
  }
  return rows;
}

/**
 * Builds every public file in memory: one price file per house, the items file and index.json.
 * @param {{ key: string, region: string, type: string, faction: string, rows: object[] }[]} houses
 * @param {Map<number, unknown[]>} catalogue
 * @returns {{ files: Map<string, string>, houses: object[], items: number }}
 */
function buildOutputs(houses, catalogue) {
  const files = new Map();
  const indexHouses = [];
  const itemIds = new Set();
  for (const house of [...houses].sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))) {
    const rows = house.rows
      .sort((a, b) => a.id - b.id)
      .map((r) => [r.id, r.lowest, r.market, r.listings, r.salesPerDay, r.asOfHour]);
    const hour = rows.reduce((max, r) => Math.max(max, r[5]), 0);
    const text = JSON.stringify({ v: 1, house: house.key, hour, rows });
    const file = `prices-${house.key}-${hashOf(text)}.json`;
    files.set(file, text);
    indexHouses.push({ key: house.key, region: house.region, type: house.type, faction: house.faction, hour, file, rows: rows.length });
    for (const r of rows) itemIds.add(r[0]);
  }

  const items = [...itemIds]
    .sort((a, b) => a - b)
    .filter((id) => catalogue.has(id))
    .map((id) => catalogue.get(id));
  const icons = new Set(items.map((row) => row[7]).filter((icon) => icon > 0)).size;
  const itemsText = JSON.stringify({ v: ITEMS_VERSION, items });
  const itemsFile = `items-${hashOf(itemsText)}.json`;
  files.set(itemsFile, itemsText);

  const hour = indexHouses.reduce((max, h) => Math.max(max, h.hour), 0);
  const index = { v: 1, hour, items: { file: itemsFile, count: items.length, icons }, houses: indexHouses };
  files.set("index.json", JSON.stringify(index));
  return { files, houses: indexHouses, items: items.length, icons };
}

/**
 * Checks one generated file for the leak rules and returns the problems found (none when clean).
 * @param {string} name
 * @param {string} text
 * @param {Set<string>} generated
 * @returns {string[]}
 */
function checkFile(name, text, generated) {
  const problems = [];
  const forbidden = text.match(FORBIDDEN);
  if (forbidden) problems.push(`${name}: contains the forbidden word "${forbidden[0]}"`);

  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return [...problems, `${name}: not valid JSON`];
  }

  if (OUTPUT_PATTERN.index.test(name)) {
    for (const h of data.houses ?? []) {
      if (!HOUSE_KEY.test(h.key)) problems.push(`${name}: house key is not a selected one`);
      if (!generated.has(h.file)) problems.push(`${name}: lists a file that was not written`);
    }
    if (!generated.has(data.items?.file)) problems.push(`${name}: lists an items file that was not written`);
    if (!Number.isInteger(data.items?.icons)) problems.push(`${name}: the items count of icons is missing`);
    return problems;
  }

  const prices = OUTPUT_PATTERN.prices.exec(name);
  if (prices) {
    if (!Object.keys(data).every((k) => ["v", "house", "hour", "rows"].includes(k))) {
      problems.push(`${name}: top-level keys outside v, house, hour, rows`);
    }
    if (data.house !== prices[1]) problems.push(`${name}: house field does not match the file name`);
    if (!Array.isArray(data.rows) || data.rows.some((r) => !Array.isArray(r) || r.length !== 6)) {
      problems.push(`${name}: a price row does not have 6 fields`);
    }
  } else if (OUTPUT_PATTERN.items.test(name)) {
    if (!Array.isArray(data.items) || data.items.some((r) => !Array.isArray(r) || r.length !== ITEM_FIELDS)) {
      problems.push(`${name}: an item row does not have ${ITEM_FIELDS} fields`);
    } else if (data.items.some((r) => !Number.isInteger(r[7]) || r[7] < 0)) {
      problems.push(`${name}: an item icon is not a FileDataID (0 when unknown)`);
    }
  } else {
    problems.push(`${name}: file name is not an expected output name`);
  }

  const hashed = /-([0-9a-f]{10})\.json$/.exec(name);
  if (hashed && hashed[1] !== hashOf(text)) problems.push(`${name}: the hash in the name does not match the content`);
  return problems;
}

/**
 * Re-reads the written files from disk and checks them. On any problem the generated files are removed.
 * @param {Map<string, string>} files
 */
function leakCheck(files) {
  const generated = new Set(files.keys());
  const problems = [];
  for (const name of files.keys()) {
    problems.push(...checkFile(name, readFileSync(join(OUT_DIR, name), "utf8"), generated));
  }
  if (problems.length > 0) {
    for (const name of files.keys()) rmSync(join(OUT_DIR, name), { force: true });
    throw new BuildError(`leak check failed, output removed:\n  ${problems.join("\n  ")}`);
  }
}

/**
 * Deletes the outputs of an earlier run and writes the new files.
 * @param {Map<string, string>} files
 */
function writeOutputs(files) {
  mkdirSync(OUT_DIR, { recursive: true });
  for (const name of readdirSync(OUT_DIR)) {
    if (OUTPUT_NAME.test(name)) rmSync(join(OUT_DIR, name), { force: true });
  }
  for (const [name, text] of files) writeFileSync(join(OUT_DIR, name), text, "utf8");
}

/**
 * Prints the gzip size (level 9) and the raw size of one generated file.
 * @param {string} label
 * @param {string} name
 * @param {string} text
 */
function reportSize(label, name, text) {
  const raw = Buffer.byteLength(text, "utf8");
  const gz = gzipSync(Buffer.from(text, "utf8"), { level: 9 }).length;
  console.log(`${label} ${name}: ${raw} bytes, gzip ${gz} bytes`);
}

/**
 * Generates public/data/ from the manifest and the selected house files.
 * @returns {Promise<void>}
 */
async function main() {
  const local = readLocalConfig();
  const fromDir = readFromDirArg(process.argv.slice(2));
  const bucket = process.env.AGIO_DATA_BUCKET || local.bucket || "";
  const prefix = (process.env.AGIO_DATA_PREFIX || "").replace(/^\/+|\/+$/g, "");
  if (!fromDir && !bucket) throw new BuildError("set AGIO_DATA_BUCKET or the key bucket in scripts/local.json (or use --from-dir)");

  const read = openSource({ fromDir, bucket, prefix });
  const entries = parseManifest(read(MANIFEST));
  const selected = entries.filter((e) => HOUSE_FILE.test(e.name));
  if (selected.length === 0) throw new BuildError("the manifest lists no house file");

  const catalogue = new Map();
  if (!existsSync(CATALOGUE)) throw new BuildError("scripts/catalogue/catalogue.json is missing: run mise run catalogue first");
  const catalogueData = JSON.parse(readFileSync(CATALOGUE, "utf8"));
  for (const row of catalogueData.items) {
    // A catalogue from before the icon column: the icon is unknown (0).
    catalogue.set(row[0], row.length === ITEM_FIELDS - 1 ? [...row, 0] : row);
  }

  const houses = [];
  const keys = new Set();
  const perHouse = new Map();
  for (const entry of selected) {
    const bytes = read(entry.name);
    verifyEntry(entry, bytes);
    const m = HOUSE_FILE.exec(entry.name);
    const key = `${m[1]}-${m[2]}-${m[3]}`;
    if (keys.has(key)) throw new BuildError(`two house files for ${key}`);
    keys.add(key);
    const rows = parseHouse(bytes.toString("utf8"), entry.name);
    const kept = rows.filter((r) => r.market > 0);
    perHouse.set(key, { total: rows.length, kept: kept.length });
    if (kept.length === 0) continue;
    houses.push({ key, region: m[1], type: m[2], faction: m[3], rows: kept });
  }
  if (houses.length === 0) throw new BuildError("no house has a row with a market price");

  const { files, houses: indexHouses, items, icons } = buildOutputs(houses, catalogue);
  writeOutputs(files);
  leakCheck(files);

  for (const h of indexHouses) {
    const counts = perHouse.get(h.key);
    console.log(`OK ${h.key}: ${h.rows} rows kept of ${counts.total} in the file`);
  }
  console.log(`items: ${items} ids in the catalogue, ${icons} distinct icons`);

  const largest = indexHouses.reduce((best, h) => {
    const size = readFileSync(join(OUT_DIR, h.file)).length;
    return size > best.size ? { file: h.file, size } : best;
  }, { file: "", size: -1 });
  const itemsFile = JSON.parse(readFileSync(join(OUT_DIR, "index.json"), "utf8")).items.file;
  reportSize("items file", itemsFile, readFileSync(join(OUT_DIR, itemsFile), "utf8"));
  reportSize("largest house file", largest.file, readFileSync(join(OUT_DIR, largest.file), "utf8"));
  reportSize("index", "index.json", readFileSync(join(OUT_DIR, "index.json"), "utf8"));
}

main()
  .catch((error) => {
    console.error(`data: ${error instanceof BuildError ? error.message : "unexpected error " + (error.code ?? error.name)}`);
    process.exitCode = 1;
  })
  .finally(() => rmSync(WORK, { recursive: true, force: true }));
