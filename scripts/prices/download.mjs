// Copies the price files the live website serves into public/data/, so a publish on GitHub keeps the current prices.
// The new prices are made on the owner's machine (`mise run data`); this script only carries over what is already public.
//   node scripts/prices/download.mjs
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { fetchBuildFile, refusal } from "../build-files.mjs";

const OUT = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "public",
  "data",
);
const SOURCE = "https://agioah.com";
const INDEX_VERSION = 1;
const FILE_NAME = /^(items|prices-[a-z_-]+)-[0-9a-f]{10}\.json$/;
const PARALLEL = 6;
const TIMEOUT_MS = 20_000;

/** Reads one file and proves it is JSON, so an error page is never published as prices. */
async function read(name) {
  const res = await fetchBuildFile(SOURCE, `/data/${name}`, TIMEOUT_MS);
  if (!res.ok) throw new Error(`${name}: ${refusal(res)}`);
  const text = await res.text();
  try {
    return { text, json: JSON.parse(text) };
  } catch (cause) {
    throw new Error(`${name}: not a JSON file`, { cause });
  }
}

const index = await read("index.json");
if (index.json.v !== INDEX_VERSION || !index.json.houses?.length)
  throw new Error("index.json: unexpected content");
const names = [
  index.json.items.file,
  ...index.json.houses.map((house) => house.file),
];
const odd = names.find((name) => !FILE_NAME.test(name));
if (odd) throw new Error(`index.json names an unexpected file: ${odd}`);

const files = new Map();
const queue = [...names];
await Promise.all(
  Array.from({ length: PARALLEL }, async () => {
    for (let name = queue.shift(); name; name = queue.shift())
      files.set(name, (await read(name)).text);
  }),
);

mkdirSync(OUT, { recursive: true });
for (const name of readdirSync(OUT))
  if (FILE_NAME.test(name)) rmSync(join(OUT, name));
for (const [name, text] of files) writeFileSync(join(OUT, name), text, "utf8");
writeFileSync(join(OUT, "index.json"), index.text, "utf8");
console.log(`${files.size + 1} price files copied from the live website`);
