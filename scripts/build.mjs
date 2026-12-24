// Builds the public pages of agioah.com into public/: the home, the lists, auction and skins pages, the error report page (/report),
// the sitemap, their scripts and styles
// (bundled from prototype/ with the public switches), the fonts they use (self-hosted, Latin subset), the font licence and the 404 page.
// `node scripts/build.mjs` writes public/; `--check` builds into a temporary folder and fails when public/ is out of date.
import { build } from "esbuild";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { sampleIcons, sampleItemIds } from "./sample-icons.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const PUBLIC = join(ROOT, "public");
const WORK = join(ROOT, "node_modules", ".cache", "agio-build");
const CHECK = process.argv.includes("--check");

// The weights the page uses. The first two are preloaded: body text and the titles.
const FONTS = [["inter", 400], ["inter", 500], ["inter", 600], ["inter", 700], ["inter", 800], ["manrope", 600], ["manrope", 700], ["manrope", 800]];
const PRELOAD = [["inter", 400], ["manrope", 800]];
const FONT_NAME = { inter: "Inter", manrope: "Manrope" };
const SITE = "https://agioah.com";
// The item icons (issue #276): the Worker's icon route, icons/<fdid>.png. The one place that names the icon host.
const ICON_BASE = "https://vault.agioah.com/icons/";
// The one switch of the Auction page: false takes the page, its menu entry, its sitemap entry and its build out.
const AUCTION = true;

const toPosix = (p) => p.split("\\").join("/");
const fontFile = (pkg, w) => join(ROOT, "node_modules", "@fontsource", pkg, "files", `${pkg}-latin-${w}-normal.woff2`);
const fontFace = ([pkg, w]) => `@font-face{font-family:${FONT_NAME[pkg]};font-style:normal;font-weight:${w};font-display:swap;src:url(${toPosix(relative(WORK, fontFile(pkg, w)))}) format("woff2")}`;

// The Agio mark, as the prototype's header draws it (one source for the page and the build).
const proto = readFileSync(join(ROOT, "prototype", "index.html"), "utf8");
const MARK = proto.match(/<svg[\s\S]*?<\/svg>/)[0];

const head = ({ lang, title, description, path, css, js, preload }) => `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<meta name="description" content="${description}">
<meta name="theme-color" content="#161b26">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Agio">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:url" content="${SITE}${path}">
<meta property="og:image" content="${SITE}/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="canonical" href="${SITE}${path}">
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<link rel="icon" type="image/png" href="/favicon.png">
${preload.map((f) => `<link rel="preload" href="/assets/${f}" as="font" type="font/woff2" crossorigin>`).join("\n")}
<link rel="stylesheet" href="/assets/${css}">
</head>
`;

// The menu of the public pages: the same in the header and, with icons, in the footer. Its labels follow the page language (CSS, by html lang).
const MENU = [["inicio", "/", "Inicio", "Home"], ["listas", "/listas", "Listas", "Lists"], ...(AUCTION ? [["subasta", "/subasta", "Subasta", "Auctions"]] : []), ["skins", "/skins", "Skins", "Skins"]];
const menu = (current) => MENU.map(([key, href, es, en]) => `<a href="${href}"${key === current ? ' aria-current="page"' : ""}><span class="l-es">${es}</span><span class="l-en">${en}</span></a>`).join("");
// The language list of the header. A new language is one more entry here (and its texts); "auto" follows the browser.
const LANGUAGES = [["auto", "Automático"], ["es", "Español"], ["en", "English"]];
// The 404 page has no script, so it shows no language list.
const header = (current, withLanguage = true) => `<header class="band top">
  <a class="brand" href="/">${MARK}Agio</a>
  <nav id="nav" aria-label="Agio">${menu(current)}</nav>
${withLanguage ? `  <select id="lang" aria-label="Idioma / Language" autocomplete="off">${LANGUAGES.map(([id, name]) => `<option value="${id}">${name}</option>`).join("")}</select>
` : ""}</header>
`;

// The footer of every page: the mark, the pages as icons with their name, and one legal line. It is static, so it needs no
// script; the page's column keeps it at the end of the screen when the content is short (site.css).
const FOOT_ICONS = {
  inicio: '<path d="M4 11l8-7 8 7v9h-5.5v-6h-5v6H4z"/>',
  listas: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6h.01M4 12h.01M4 18h.01" stroke-width="2.6"/>',
  subasta: '<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>',
  skins: '<path d="M12 3a9 9 0 100 18c1.4 0 2-.9 2-1.9 0-1.4-1-1.7-1-2.9 0-1 .8-1.7 1.9-1.7H17a4 4 0 004-4c0-4.2-4-7.5-9-7.5z"/><path d="M7.5 12h.01M9.5 7.8h.01M14.5 7.5h.01" stroke-width="2.6"/>',
  report: '<path d="M8 9.5a4 4 0 018 0"/><path d="M7 9.5h10V14a5 5 0 01-10 0z"/><path d="M12 9.5V19M9.2 6.1L7.3 3.6M14.8 6.1l1.9-2.5M7 11.5L3.5 9.5M7 14H3M7.8 16.6l-3.3 2.4M17 11.5l3.5-2M17 14h4M16.2 16.6l3.3 2.4"/>',
};
const footer = (current) => `<footer class="band foot">
  <a class="brand" href="/">${MARK}Agio</a>
  <nav aria-label="Agio">${[...MENU, ["report", "/report", "Reportar un error", "Report an error"]].map(([key, href, es, en]) => `<a href="${href}"${key === current ? ' aria-current="page"' : ""}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${FOOT_ICONS[key]}</svg><span class="l-es">${es}</span><span class="l-en">${en}</span></a>`).join("")}</nav>
  <p><span class="l-es">Proyecto independiente, sin relación con Blizzard Entertainment. Las marcas y los iconos de objetos son de sus dueños.</span><span class="l-en">An independent project, not affiliated with Blizzard Entertainment. Trademarks and item icons belong to their owners.</span></p>
</footer>`;

// Outputs: the generated files, by their path under public/.
async function produce() {
  rmSync(WORK, { recursive: true, force: true });
  mkdirSync(WORK, { recursive: true });
  const data = readFileSync(join(ROOT, "prototype", "data.js"), "utf8");
  const site = readFileSync(join(ROOT, "prototype", "site.js"), "utf8");
  const css = readFileSync(join(ROOT, "prototype", "site.css"), "utf8");
  const readyData = readFileSync(join(ROOT, "prototype", "ready-data.js"), "utf8");
  // The icons of the sample data, resolved here so that the page never downloads the catalogue for them.
  const catalogueRows = JSON.parse(readFileSync(join(ROOT, "scripts", "catalogue.json"), "utf8")).items;
  const sampleMap = sampleIcons(catalogueRows, sampleItemIds(join(ROOT, "prototype")));
  // Which icon is on which sheet, small enough to travel with the page.
  const plan = JSON.parse(readFileSync(join(ROOT, "scripts", "icon-sheets.json"), "utf8"));
  const sheets = { columns: plan.columns, cell: plan.cell, sheets: plan.sheets.map((s) => [s.name, s.icons]) };
  writeFileSync(join(WORK, "app.js"), `${data}\n${readyData}\nconst SAMPLE_ICONS = new Map(${JSON.stringify([...sampleMap])});\nconst ICON_SHEETS = ${JSON.stringify(sheets)};\n${site}`);
  const readyCss = readFileSync(join(ROOT, "prototype", "ready-lists.css"), "utf8");
  writeFileSync(join(WORK, "app.css"), `${FONTS.map(fontFace).join("\n")}\n${css}\n${readyCss}`);
  // The report page: the same fonts and header styles, plus its own rules.
  const reportCss = readFileSync(join(ROOT, "prototype", "report.css"), "utf8");
  writeFileSync(join(WORK, "report.css"), `${FONTS.map(fontFace).join("\n")}\n${css}\n${reportCss}`);
  const out = join(WORK, "out");
  await build({
    absWorkingDir: ROOT,
    entryPoints: [join(WORK, "app.js"), join(WORK, "app.css"), join(WORK, "report.css")],
    outdir: out,
    entryNames: "[name]-[hash]",
    assetNames: "[name]-[hash]",
    bundle: true,
    minify: true,
    format: "iife",
    target: ["es2020"],
    define: { __FULL__: "true", __LIVE__: "true", __AUCTION__: String(AUCTION), __ICON_BASE__: JSON.stringify(ICON_BASE) },
    loader: { ".woff2": "file" },
    legalComments: "none",
    charset: "utf8",
    logLevel: "warning",
  });
  // The report script is the prototype's report code built for the public page: the send is real there.
  await build({
    absWorkingDir: ROOT,
    entryPoints: [join(ROOT, "prototype", "report.js")],
    outdir: out,
    entryNames: "[name]-[hash]",
    bundle: true,
    minify: true,
    format: "iife",
    target: ["es2020"],
    define: { __LIVE__: "true" },
    legalComments: "none",
    charset: "utf8",
    logLevel: "warning",
  });
  const names = readdirSync(out);
  const js = names.find((f) => /^app-[0-9A-Za-z_-]+\.js$/.test(f));
  const css2 = names.find((f) => /^app-[0-9A-Za-z_-]+\.css$/.test(f));
  const reportJs = names.find((f) => /^report-[0-9A-Za-z_-]+\.js$/.test(f));
  const reportCss2 = names.find((f) => /^report-[0-9A-Za-z_-]+\.css$/.test(f));
  const fonts = names.filter((f) => f.endsWith(".woff2"));
  const preload = PRELOAD.map(([pkg, w]) => fonts.find((f) => f.startsWith(`${pkg}-latin-${w}-normal-`)));
  const files = new Map();
  files.set(`assets/${js}`, readFileSync(join(out, js)));
  files.set(`assets/${css2}`, readFileSync(join(out, css2)));
  files.set(`assets/${reportJs}`, readFileSync(join(out, reportJs)));
  files.set(`assets/${reportCss2}`, readFileSync(join(out, reportCss2)));
  for (const f of fonts) files.set(`assets/${f}`, readFileSync(join(out, f)));
  const common = { css: css2, js, preload };
  files.set("index.html", head({
    ...common, lang: "es", path: "/",
    title: "Agio: todo tu oro, en un solo addon",
    description: "Agio reúne la subasta, el correo, las profesiones, el farmeo y la contabilidad de World of Warcraft: Forever. El addon no envía nada.",
  }) + `<body>
${header("inicio")}<main id="view" tabindex="-1"><noscript><p class="band">Agio necesita JavaScript para mostrar esta página. / Agio needs JavaScript to show this page.</p></noscript></main>
${footer("inicio")}
<div id="toast" role="status" aria-live="polite"></div>
<script defer src="/assets/${js}"></script>
</body>
</html>
`);
  // The pages of the public site: the same script, which reads the address and draws its page.
  const appPage = (current, path, title, description) => head({ ...common, lang: "es", path, title, description }) + `<body>
${header(current)}<main id="view" tabindex="-1"><noscript><p class="band">Agio necesita JavaScript para mostrar esta página. / Agio needs JavaScript to show this page.</p></noscript></main>
${footer(current)}
<div id="toast" role="status" aria-live="polite"></div>
<script defer src="/assets/${js}"></script>
</body>
</html>
`;
  files.set("listas.html", appPage("listas", "/listas", "Listas de compra · Agio", "Arma tus listas de compra con los precios de la casa de subastas que elijas, y cópialas a Agio."));
  if (AUCTION) files.set("subasta.html", appPage("subasta", "/subasta", "Subasta · Agio", "Busca objetos con los precios de la casa de subastas que elijas: mínimo, mercado y ventas por día."));
  files.set("skins.html", appPage("skins", "/skins", "Skins · Agio", "Elige tres colores y una forma para la ventana de Agio, y copia el texto para el addon."));
  files.set("report.html", head({
    ...common, css: reportCss2, js: reportJs, lang: "es", path: "/report",
    title: "Reportar un error · Agio",
    description: "Envía a Agio el reporte de un error que copiaste del juego. Solo lo lee el autor de Agio.",
  }) + `<body>
${header("")}<main id="view" tabindex="-1"><noscript><p class="band">Agio necesita JavaScript para enviar el reporte. / Agio needs JavaScript to send the report.</p></noscript></main>
${footer("report")}
<script defer src="/assets/${reportJs}"></script>
</body>
</html>
`);
  files.set("404.html", head({
    ...common, lang: "es", path: "/404.html",
    title: "Agio: página no encontrada",
    description: "Esta página no existe. / This page does not exist.",
  }) + `<body>
${header("", false)}<main class="band">
  <h1>Página no encontrada</h1>
  <p>Esta dirección no existe. <a href="/">Volver al inicio</a></p>
  <h1>Page not found</h1>
  <p>This address does not exist. <a href="/">Back to the home page</a></p>
</main>
${footer("")}
</body>
</html>
`);
  // The sitemap: the public addresses (the Auction page only when it is on).
  const urls = ["/", "/listas", ...(AUCTION ? ["/subasta"] : []), "/skins", "/report"];
  files.set("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url>\n    <loc>${SITE}${u}</loc>\n  </url>`).join("\n")}\n</urlset>\n`);
  const licences = ["inter", "manrope"].map((pkg) => `${FONT_NAME[pkg]}\n${readFileSync(join(ROOT, "node_modules", "@fontsource", pkg, "LICENSE"), "utf8")}`);
  files.set("licenses/OFL.txt", `The fonts on agioah.com are Inter and Manrope, licensed under the SIL Open Font License 1.1.\n\n${licences.join("\n----\n\n")}`);
  return files;
}

// Only the files this build owns: the bundle, the fonts and the licence. Everything else in public/ is maintained by hand.
const OWNED = (p) => /^assets\/(app|report)-[0-9A-Za-z_-]+\.(js|css)$/.test(p) || /^assets\/[a-z]+-latin-[0-9]+-normal-[0-9A-Za-z_-]+\.woff2$/.test(p) || p === "licenses/OFL.txt" || p === "index.html" || p === "report.html" || p === "404.html" || /^(listas|subasta|skins)\.html$/.test(p) || p === "sitemap.xml";

function ownedOnDisk() {
  const found = [];
  for (const dir of ["", "assets", "licenses"]) {
    const abs = join(PUBLIC, dir);
    if (!existsSync(abs)) continue;
    for (const f of readdirSync(abs, { withFileTypes: true })) {
      if (f.isFile()) { const p = dir ? `${dir}/${f.name}` : f.name; if (OWNED(p)) found.push(p); }
    }
  }
  return found;
}

const files = await produce();
if (CHECK) {
  const problems = [];
  for (const [p, body] of files) {
    const abs = join(PUBLIC, p);
    if (!existsSync(abs)) { problems.push(`missing ${p}`); continue; }
    const current = readFileSync(abs);
    if (!Buffer.from(body).equals(current)) problems.push(`stale ${p}`);
  }
  for (const p of ownedOnDisk()) if (!files.has(p)) problems.push(`not produced any more ${p}`);
  if (problems.length) {
    console.error(`public/ is out of date (${problems.length}). Run: mise run build\n${problems.join("\n")}`);
    process.exit(1);
  }
  console.log(`public/ is up to date (${files.size} generated files)`);
} else {
  for (const p of ownedOnDisk()) rmSync(join(PUBLIC, p));
  for (const [p, body] of files) {
    const abs = join(PUBLIC, p);
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, body);
    console.log(`${p}\t${Buffer.byteLength(body)} bytes`);
  }
}
