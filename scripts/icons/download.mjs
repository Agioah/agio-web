// Downloads the icon sheets named in src/data/icon-sheets.json into public/icons/, so the website serves them itself: a
// static file costs no Worker request. The images are never committed (public/icons/ is git-ignored).
//   node scripts/icons/download.mjs           download what is missing, remove the sheets the plan no longer names
//   node scripts/icons/download.mjs --check   fail when a sheet or the price data is missing (used before a deploy)
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { fetchBuildFile, refusal } from "../build-files.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const OUT = join(ROOT, "public", "icons");
const SOURCE = "https://vault.agioah.com";
const PARALLEL = 6;
const TIMEOUT_MS = 20_000;

const names = JSON.parse(readFileSync(join(ROOT, "src", "data", "icon-sheets.json"), "utf8")).sheets.map((s) => {
  if (!/^sheet-[0-9a-f]{12}$/.test(s.name)) throw new Error(`Unexpected sheet name: ${s.name}`);
  return `${s.name}.webp`;
});

/** A whole WebP file: the RIFF header states the length, so a cut download is refused. */
const isWebp = (b) =>
  b.length > 12 && b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP" && b.readUInt32LE(4) + 8 === b.length;

const good = (name) => existsSync(join(OUT, name)) && isWebp(readFileSync(join(OUT, name)));

if (process.argv.includes("--check")) {
  const missing = names.filter((n) => !good(n));
  if (missing.length) {
    console.error(`${missing.length} of ${names.length} icon sheets are missing: run \`mise run sheets\``);
    process.exit(1);
  }
  if (!existsSync(join(ROOT, "public", "data", "index.json"))) {
    console.error("public/data/ has no prices: a deploy would publish the website without them. Run `mise run data`");
    process.exit(1);
  }
  console.log(`${names.length} icon sheets and the price data are ready`);
} else {
  mkdirSync(OUT, { recursive: true });
  const queue = names.filter((n) => !good(n));
  const total = queue.length;
  await Promise.all(
    Array.from({ length: PARALLEL }, async () => {
      for (let name = queue.shift(); name; name = queue.shift()) {
        const res = await fetchBuildFile(SOURCE, `/icons/${name}`, TIMEOUT_MS);
        if (!res.ok) throw new Error(`${name}: ${refusal(res)}`);
        const body = Buffer.from(await res.arrayBuffer());
        if (!isWebp(body)) throw new Error(`${name}: not a complete WebP file`);
        writeFileSync(join(OUT, `${name}.part`), body);
        renameSync(join(OUT, `${name}.part`), join(OUT, name));
      }
    }),
  );
  const old = readdirSync(OUT).filter((f) => !names.includes(f));
  for (const f of old) rmSync(join(OUT, f));
  console.log(`${total} icon sheets downloaded, ${old.length} old files removed, ${names.length} in total`);
}
