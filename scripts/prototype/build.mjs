// Builds the website as a prototype that runs inside a claude.ai artifact: a folder of static files with no server, no Worker
// and no other host. The site is built by Astro (the same sources as the site), then made flat and relative:
//   - every page is one file at the top of the folder ("de/lists.html" is "de-lists.html", "/" is "en.html"), so a relative
//     address works from every page; "/assets/...", "/icons/..." and "/data/..." lose their leading slash;
//   - the site's scripts read the page's site address through window.__agioLoc (shim.js) instead of location, and the
//     dev mock of the vault (src/scripts/vault/mock.ts, selected by ?mock=) runs by default, so the account and the prices
//     are simulated; the report is accepted by the shim;
//   - index.html is the shell: a full-size frame that opens the page named by the outer hash (shell.js).
// Every rule of the rewrite checks that its pattern was found, and the build stops when one is not (never silently).
// Usage: mise run prototype [folder]   (the default folder is outside the repository, in the system temp folder)
import { existsSync } from "node:fs";
import { copyFile, cp, mkdir, readdir, readFile, rm, stat, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "astro";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, "../..");
const DIST = join(REPO, "dist");
const MARK = "*\n";
const MAX_FILES = 250;
const MAX_BYTES = 60 * 1024 * 1024;
const SITE = "https://agioah.com";
const LANG_CODES = ["en", "es", "de", "fr", "it", "pt", "ru", "ko", "zh-cn", "zh-tw"];
// The English address of each page is its key (the hash of the shell and the page's report to it).
const ENGLISH_KEYS = {
  "/": "home",
  "/lists": "lists",
  "/auction": "auction",
  "/skins": "skins",
  "/prices": "prices",
  "/account": "account",
  "/privacy": "privacy",
  "/report": "report",
};
// The pages whose data is simulated: each one gets the line that says so.
const SIMULATED = new Set(["account", "prices", "report"]);
const NOTE = {
  es: "Datos simulados: esta copia no se conecta a ningún servidor.",
  en: "Simulated data: this copy does not connect to any server.",
};
// Kept at the top of the folder besides the pages; every other file that Astro writes there is removed.
const KEEP_DIRS = new Set(["assets", "icons", "data", "licenses"]);
const KEEP_FILES = new Set(["favicon.svg", "favicon.png"]);
const TEXT_EXTENSIONS = [".html", ".js", ".css"];

const fail = (message) => {
  throw new Error(`prototype: ${message}`);
};

// The rewrite rules of the site's scripts (minified by Astro). Each one must match at least `min` times in all the files.
const JS_RULES = [
  { name: "window.location -> window.__agioLoc", re: /window\.location(?![\w$])/g, to: "window.__agioLoc", min: 1 },
  { name: "location -> __agioLoc", re: /(?<![\w$.])location(?![\w$])/g, to: "__agioLoc", min: 6 },
  { name: "mock default -> __agioSim()", re: /\.get\((["`])mock\1\)(?!\?\?)/g, to: ".get($1mock$1)??__agioSim()", min: 2 },
  { name: "worker url -> module relative", re: /(["`])\/assets\//g, to: "$1./", min: 1 },
  { name: "icon and data folders -> relative", re: /(["`])\/(icons|data)\//g, to: "$1$2/", min: 2 },
];
const CSS_RULES = [{ name: "css assets -> relative", re: /url\((["']?)\/assets\//g, to: "url($1./", min: 0 }];
const RESIDUE = [
  { name: "location left", re: /(?<![\w$.])location(?![\w$])|window\.location(?![\w$])/g },
  { name: "absolute site path left", re: /(["`])\/(assets|icons|data)\//g },
  { name: "mock read without default", re: /\.get\((["`])mock\1\)(?!\?\?)/g },
];
const POLYFILL =
  'globalThis.__agioLoc??={pathname:"/",search:"",hash:"",origin:"",assign(){},replace(){}};globalThis.__agioSim??=()=>"guest";';

async function walk(dir) {
  const found = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) found.push(...(await walk(path)));
    else found.push(path);
  }
  return found;
}

// The output folder must be new, empty, or a folder of an earlier prototype (it has the MARK .gitignore). It is replaced
// only when the new build is complete, so a failed build keeps the last good one.
async function checkFolder(out) {
  if (out === REPO || REPO.startsWith(out + sep) || out === DIST || out.startsWith(DIST + sep)) {
    fail(`${out} is not a folder for the prototype`);
  }
  if (!existsSync(out)) return;
  if ((await readdir(out)).length === 0) return;
  const mark = join(out, ".gitignore");
  if (!existsSync(mark) || (await readFile(mark, "utf8")) !== MARK) {
    fail(`${out} is not a prototype folder (no .gitignore with "${MARK.trim()}"); choose another one`);
  }
}

// The pages Astro wrote, with their site address and language, read from the head of each page.
async function readPages(dir) {
  const pages = [];
  for (const path of await walk(dir)) {
    if (extname(path) !== ".html") continue;
    const rel = path.slice(dir.length + 1).split(sep).join("/");
    if (/(^|\/)404\.html$/.test(rel)) continue;
    const html = await readFile(path, "utf8");
    const canonical = [...html.matchAll(new RegExp(`<link rel="canonical" href="${SITE}(/[^"]*)">`, "g"))];
    const english = [...html.matchAll(new RegExp(`<link rel="alternate" hreflang="en" href="${SITE}(/[^"]*)">`, "g"))];
    if (canonical.length !== 1 || english.length !== 1) fail(`${rel}: expected one canonical and one English alternate`);
    const site = canonical[0][1];
    const key = ENGLISH_KEYS[english[0][1]];
    if (key === undefined) fail(`${rel}: unknown English address ${english[0][1]}`);
    const code = site.split("/")[1];
    const lang = LANG_CODES.includes(code) ? code : "en";
    const file = site === "/" ? "en.html" : `${site.slice(1).split("/").join("-")}.html`;
    pages.push({ rel, path, html, site, key, lang, file });
  }
  if (pages.length !== LANG_CODES.length * Object.keys(ENGLISH_KEYS).length) {
    fail(`expected ${LANG_CODES.length * Object.keys(ENGLISH_KEYS).length} pages, found ${pages.length}`);
  }
  return pages;
}

// Rewrites the addresses of one page: site pages become their files, the folders of the site become relative.
function rewritePage(page, sites) {
  let count = 0;
  let html = page.html.replace(/\b(href|src|action|formaction)="(\/[^"]*)"/g, (whole, attr, value) => {
    const cut = value.search(/[?#]/);
    const path = cut < 0 ? value : value.slice(0, cut);
    const rest = cut < 0 ? "" : value.slice(cut);
    count += 1;
    if (Object.hasOwn(sites, path)) return `${attr}="${sites[path]}${rest}"`;
    if (/^\/(assets|icons|data|licenses)\//.test(path) || /^\/favicon\.(svg|png)$/.test(path)) {
      return `${attr}="${path.slice(1)}${rest}"`;
    }
    return fail(`${page.rel}: address ${value} has no file in the prototype`);
  });
  const heads = html.split("<head>").length - 1;
  if (heads !== 1) fail(`${page.rel}: expected one <head>, found ${heads}`);
  html = html.replace("<head>", '<head><script src="shim.js"></script>');
  if (html.split("</head>").length !== 2) fail(`${page.rel}: expected one </head>`);
  html = html.replace("</head>", '<link rel="stylesheet" href="proto.css"></head>');
  if (SIMULATED.has(page.key)) {
    const mains = [...html.matchAll(/<main\b[^>]*>/g)];
    if (mains.length !== 1) fail(`${page.rel}: expected one <main>, found ${mains.length}`);
    const at = mains[0].index + mains[0][0].length;
    const note = `<p class="proto-note">${NOTE[page.lang === "es" ? "es" : "en"]}</p>`;
    html = html.slice(0, at) + note + html.slice(at);
  }
  return { html, count };
}

// Applies the rules to every file of one kind; the number of matches of each rule must reach its minimum.
async function applyRules(files, rules) {
  const totals = new Map(rules.map((rule) => [rule.name, 0]));
  for (const path of files) {
    let text = await readFile(path, "utf8");
    for (const rule of rules) {
      text = text.replace(rule.re, (...args) => {
        totals.set(rule.name, totals.get(rule.name) + 1);
        return rule.to.replace(/\$(\d)/g, (_, n) => args[Number(n)]);
      });
    }
    if (/__agio(Loc|Sim)/.test(text) && !text.startsWith("globalThis.__agioLoc")) text = POLYFILL + text;
    await writeFile(path, text);
  }
  for (const rule of rules) {
    const found = totals.get(rule.name);
    if (found < rule.min) fail(`rule "${rule.name}" matched ${found} times, expected at least ${rule.min}`);
    console.log(`  ${rule.name}: ${found}`);
  }
}

async function checkResidue(files) {
  for (const path of files) {
    const text = await readFile(path, "utf8");
    for (const check of RESIDUE) {
      const left = text.match(check.re);
      if (left) fail(`${check.name} in ${path.slice(-60)}: ${left.length} occurrence(s)`);
    }
  }
}

// The assets that no page and no kept script or style names (by basename) are not shipped. Returns how many were removed.
async function pruneAssets(folder, rootFiles) {
  const all = await walk(folder);
  const byName = new Map(all.map((path) => [basename(path), path]));
  const kept = new Set();
  const queue = [...rootFiles];
  while (queue.length > 0) {
    const text = await readFile(queue.pop(), "utf8");
    for (const [name, path] of byName) {
      if (!kept.has(path) && text.includes(name)) {
        kept.add(path);
        if (TEXT_EXTENSIONS.includes(extname(path))) queue.push(path);
      }
    }
  }
  let removed = 0;
  for (const path of all) {
    if (!kept.has(path)) {
      await unlink(path);
      removed += 1;
    }
  }
  return removed;
}

async function main() {
  const out = resolve(process.argv[2] ?? join(tmpdir(), "agio-prototype"));
  await checkFolder(out);
  // Astro keeps its own files in the repository cache (.astro/, ignored) and renames them within the build, which fails
  // across drives: the build runs there, and only the finished folder is copied to the output.
  const work = join(REPO, ".astro", "prototype-build");
  await rm(work, { recursive: true, force: true });

  console.log(`prototype: building into ${out}`);
  await build({
    root: REPO,
    outDir: work,
    logLevel: "warn",
    vite: { define: { "import.meta.env.DEV": "true" } },
  });

  // 1. The pages: one flat file each, the addresses rewritten.
  const pages = await readPages(work);
  const sites = {};
  const files = {};
  const keys = {};
  const accounts = {};
  const fileLang = {};
  for (const page of pages) {
    sites[page.site] = page.file;
    files[page.file] = page.site;
    keys[page.site] = page.key;
    fileLang[page.file] = page.lang;
    if (page.key === "account") accounts[page.lang] = page.file;
  }
  if (Object.keys(accounts).length !== LANG_CODES.length) fail("the account page is not in every language");
  const rewritten = pages.map((page) => ({ page, ...rewritePage(page, sites) }));
  const pageAddresses = rewritten.reduce((sum, r) => sum + r.count, 0);
  console.log(`prototype: ${pages.length} pages, ${pageAddresses} addresses rewritten`);

  // 2. Remove what Astro wrote, then write the flat pages.
  for (const entry of await readdir(work, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!KEEP_DIRS.has(entry.name)) await rm(join(work, entry.name), { recursive: true, force: true });
    } else if (!KEEP_FILES.has(entry.name)) {
      await unlink(join(work, entry.name));
    }
  }
  for (const r of rewritten) await writeFile(join(work, r.page.file), r.html);

  // 3. The scripts and the styles of the site.
  const assets = await walk(join(work, "assets"));
  await applyRules(assets.filter((p) => extname(p) === ".js"), JS_RULES);
  await applyRules(assets.filter((p) => extname(p) === ".css"), CSS_RULES);
  await checkResidue(assets.filter((p) => extname(p) === ".js" || extname(p) === ".css"));

  // 4. The prototype's own files: the shim with the page map, the shell with the file of each page and language.
  const fileMap = { files, sites, keys, accounts, fileLang };
  const shimSource = await readFile(join(HERE, "shim.js"), "utf8");
  await writeFile(join(work, "shim.js"), `window.__agioPages=${JSON.stringify(fileMap)};\n${shimSource}`);
  const shellFiles = {};
  for (const page of pages) {
    shellFiles[page.key] ??= {};
    shellFiles[page.key][page.lang] = page.file;
  }
  for (const key of Object.values(ENGLISH_KEYS)) {
    if (Object.keys(shellFiles[key] ?? {}).length !== LANG_CODES.length) fail(`the shell has no ${key} page in every language`);
  }
  const shellSource = await readFile(join(HERE, "shell.js"), "utf8");
  await writeFile(join(work, "shell.js"), `window.__agioFiles=${JSON.stringify(shellFiles)};\n${shellSource}`);
  await copyFile(join(HERE, "shell.html"), join(work, "index.html"));
  await copyFile(join(HERE, "proto.css"), join(work, "proto.css"));

  // 5. Only the files that something names are shipped (the 404 pages and the other chunks of them are gone).
  const assetFolder = join(work, "assets");
  const rootFiles = (await walk(work)).filter(
    (p) => !p.startsWith(assetFolder + sep) && TEXT_EXTENSIONS.includes(extname(p)),
  );
  const pruned = await pruneAssets(assetFolder, rootFiles);
  console.log(`prototype: ${pruned} unused asset file(s) left out`);

  // 6. Replace the output folder with the finished build, and remove the build folder.
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });
  await writeFile(join(out, ".gitignore"), MARK);
  for (const entry of await readdir(work)) {
    await cp(join(work, entry), join(out, entry), { recursive: true });
  }
  await rm(work, { recursive: true, force: true });

  // 7. Checks of the result: every local address exists, and the size limits hold.
  const final = await walk(out);
  for (const path of final.filter((p) => extname(p) === ".html")) {
    const html = await readFile(path, "utf8");
    for (const [, value] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
      if (/^(https?:|data:|#|mailto:)/.test(value) || value.includes(":")) continue;
      const file = join(out, value.split(/[?#]/)[0]);
      if (!existsSync(file)) fail(`${path.slice(out.length + 1)} links to a missing file ${value}`);
    }
  }
  const files_ = final.filter((p) => !p.includes(`${sep}.gitignore`));
  let bytes = 0;
  for (const path of files_) bytes += (await stat(path)).size;
  if (files_.length > MAX_FILES || bytes > MAX_BYTES) {
    fail(`${files_.length} files and ${bytes} bytes are over the limits (${MAX_FILES} files, ${MAX_BYTES} bytes)`);
  }
  console.log(`prototype: ${files_.length} files, ${(bytes / 1024 / 1024).toFixed(1)} MB in ${out}`);
  console.log("prototype: done. Open index.html of that folder from a static server, or the artifact.");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
