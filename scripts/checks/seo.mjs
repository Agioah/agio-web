// Fails when the built site (dist/, from `astro build`) is not what the search engines need. Every page (but the two 404
// pages) has its language, one h1 and a real text in <main>, a title, a description and its own canonical address, the
// language alternates (es, en, x-default) that point to each other, the Open Graph locales, valid structured data (JSON-LD),
// internal links in its own language, and an entry in the sitemap with the same alternates. The 404 pages are not indexed:
// /404.html is English and /es/404.html is Spanish. Each needs its language, one h1, its title, noindex, internal links in
// its language, and no alternates and no sitemap entry.
// Usage: node scripts/checks/seo.mjs [dist folder]   (the default is dist)
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const DIST = process.argv[2] ?? "dist";
const SITE = "https://agioah.com";
// A page's main text has at least this many words. The shortest page (the report) has about 75.
const MIN_WORDS = 50;
const problems = [];
const problem = (where, what) => problems.push(`${where}: ${what}`);

/** The two 404 pages: English at the root, Spanish under /es. Not indexed, no alternates, not in the sitemap. */
const NOT_FOUND_PAGES = new Set(["/404.html", "/es/404.html"]);

/** Every .html file under a folder, as paths with forward slashes, relative to the folder. */
function htmlFiles(dir, prefix = "") {
  return readdirSync(join(dir, prefix)).flatMap((name) => {
    const rel = prefix ? `${prefix}/${name}` : name;
    if (statSync(join(dir, rel)).isDirectory()) return htmlFiles(dir, rel);
    return name.endsWith(".html") ? [rel] : [];
  });
}

/** The address of a built file: "index.html" is "/", "en.html" is "/en", "en/listas.html" is "/en/listas". */
function addressOf(rel) {
  if (rel === "404.html" || rel === "es/404.html") return `/${rel}`;
  const a = `/${rel.replace(/\.html$/, "")}`;
  if (a === "/index") return "/";
  return a.endsWith("/index") ? a.slice(0, -"/index".length) : a;
}

/** The built file of an address (the inverse of addressOf), for the links. */
const fileOf = (address) =>
  address === "/" ? "index.html" : `${address.slice(1)}.html`;

/** The Spanish address of a page, and its English one: "/es/listas" is "/lists" in English, "/es/precios" is "/prices", "/es" is "/". */
const TRANSLATED_TO_ES = {
  "/lists": "/es/listas",
  "/auction": "/es/subasta",
  "/prices": "/es/precios",
  "/account": "/es/cuenta",
  "/privacy": "/es/privacidad",
};
const TRANSLATED_TO_EN = {
  "/es/listas": "/lists",
  "/es/subasta": "/auction",
  "/es/precios": "/prices",
  "/es/cuenta": "/account",
  "/es/privacidad": "/privacy",
};
function pairOf(address, lang) {
  if (lang === "es") {
    const en =
      TRANSLATED_TO_EN[address] ?? (address === "/es" ? "/" : address.slice(3));
    return { es: address, en };
  }
  const es =
    TRANSLATED_TO_ES[address] ?? (address === "/" ? "/es" : `/es${address}`);
  return { es, en: address };
}

/** The attributes of one tag, by name. */
function attrs(tag) {
  return Object.fromEntries(
    [...tag.matchAll(/([\w:-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]),
  );
}

/** The text a visitor reads in <main>: no scripts, no noscript line, no tags, no entities, no runs of spaces. */
function textOf(html) {
  const main = /<main[^>]*>([\s\S]*)<\/main>/.exec(html)?.[1] ?? "";
  return main
    .replace(/<(script|style|noscript)[\s\S]*?<\/\1>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

// Read every built page once.
let files;
try {
  files = htmlFiles(DIST).sort();
} catch {
  console.error(`seo: ${DIST} is missing: run the build first`);
  process.exit(1);
}
const pages = files.map((rel) => {
  const html = readFileSync(join(DIST, rel), "utf8");
  const head = /<head>([\s\S]*?)<\/head>/.exec(html)?.[1] ?? "";
  return {
    rel,
    address: addressOf(rel),
    html,
    head,
    lang: /<html[^>]*\slang="([^"]+)"/.exec(html)?.[1],
    title: /<title>([\s\S]*?)<\/title>/.exec(head)?.[1]?.trim() ?? "",
    description:
      attrs(/<meta name="description"[^>]*>/.exec(head)?.[0] ?? "").content ??
      "",
    canonical: attrs(/<link rel="canonical"[^>]*>/.exec(head)?.[0] ?? "").href,
    alternates: [...head.matchAll(/<link [^>]*rel="alternate"[^>]*>/g)]
      .map((m) => attrs(m[0]))
      .filter((a) => a.hreflang)
      .map((a) => ({ hreflang: a.hreflang, href: a.href })),
    ogLocale: attrs(/<meta property="og:locale"[^>]*>/.exec(head)?.[0] ?? "")
      .content,
    ogAlternate: attrs(
      /<meta property="og:locale:alternate"[^>]*>/.exec(head)?.[0] ?? "",
    ).content,
    robots: /<meta name="robots"[^>]*>/.test(head)
      ? attrs(/<meta name="robots"[^>]*>/.exec(head)[0]).content
      : undefined,
  };
});
const byAddress = new Map(pages.map((p) => [p.address, p]));

/** Internal links: each one is in the page's language and opens a built page. */
function checkLinks(page, expected) {
  for (const m of page.html.matchAll(/<a [^>]*>/g)) {
    const href = attrs(m[0]).href;
    if (!href || !href.startsWith("/") || href.startsWith("//")) continue;
    const address = href.split(/[?#]/)[0].replace(/\/$/, "") || "/";
    if (expected === "en" && (address === "/es" || address.startsWith("/es/")))
      problem(page.rel, `link ${href} leaves the English page for Spanish`);
    if (expected === "es" && !(address === "/es" || address.startsWith("/es/")))
      problem(page.rel, `link ${href} leaves the Spanish page for English`);
    if (!byAddress.has(address) && !files.includes(fileOf(address)))
      problem(page.rel, `link ${href} does not open a built page`);
  }
}

for (const page of pages) {
  const where = page.rel;
  if (!page.lang) {
    problem(where, "the html element has no lang");
    continue;
  }
  const expected =
    page.address === "/es" || page.address.startsWith("/es/") ? "es" : "en";
  if (page.lang !== expected)
    problem(where, `lang is "${page.lang}", its address is ${expected}`);
  if (NOT_FOUND_PAGES.has(page.address)) {
    if (page.robots !== "noindex")
      problem(where, "the 404 page is not noindex");
    const notFoundH1 = (page.html.match(/<h1[\s>]/g) ?? []).length;
    if (notFoundH1 !== 1)
      problem(where, `${notFoundH1} h1 elements, the 404 page needs one`);
    if (!page.title) problem(where, "no title");
    if (page.alternates.length)
      problem(where, "the 404 page has hreflang alternates");
    checkLinks(page, expected);
    continue;
  }

  const h1 = (page.html.match(/<h1[\s>]/g) ?? []).length;
  if (h1 !== 1) problem(where, `${h1} h1 elements, one is needed`);

  const words = textOf(page.html)
    .split(" ")
    .filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
  if (words < MIN_WORDS)
    problem(where, `only ${words} words in main (at least ${MIN_WORDS})`);

  if (!page.title) problem(where, "no title");
  if (!page.description) problem(where, "no description");

  const pair = pairOf(page.address, expected);
  if (page.canonical !== `${SITE}${page.address}`)
    problem(where, `canonical is ${page.canonical}, not its own address`);

  const want = new Map([
    ["en", `${SITE}${pair.en}`],
    ["es", `${SITE}${pair.es}`],
    ["x-default", `${SITE}${pair.en}`],
  ]);
  const got = new Map(page.alternates.map((a) => [a.hreflang, a.href]));
  for (const [code, href] of want)
    if (got.get(code) !== href)
      problem(
        where,
        `hreflang ${code} is ${got.get(code) ?? "missing"}, expected ${href}`,
      );
  if (page.alternates.length !== want.size)
    problem(
      where,
      `${page.alternates.length} hreflang links, expected ${want.size}`,
    );

  // Each alternate points to a page that points back to this one.
  for (const code of ["es", "en"]) {
    const target = byAddress.get(pair[code]);
    if (!target) {
      problem(
        where,
        `hreflang ${code} points to ${pair[code]}, which is not built`,
      );
      continue;
    }
    const back = target.alternates.find((a) => a.hreflang === expected);
    if (!back || back.href !== `${SITE}${page.address}`)
      problem(
        where,
        `${pair[code]} does not link back with hreflang ${expected}`,
      );
  }

  const locales = { es: "es_ES", en: "en_US" };
  if (page.ogLocale !== locales[expected])
    problem(
      where,
      `og:locale is ${page.ogLocale}, expected ${locales[expected]}`,
    );
  const other = expected === "es" ? "en" : "es";
  if (page.ogAlternate !== locales[other])
    problem(
      where,
      `og:locale:alternate is ${page.ogAlternate}, expected ${locales[other]}`,
    );

  // Structured data: every JSON-LD block parses and has its context and type; "<" never appears in it.
  const blocks = [
    ...page.html.matchAll(
      /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g,
    ),
  ].map((m) => m[1]);
  const isHome = pair.en === "/";
  if (isHome && blocks.length !== 3)
    problem(
      where,
      `${blocks.length} structured data blocks, the home needs WebSite, SoftwareApplication and FAQPage`,
    );
  if (!isHome && blocks.length !== 1)
    problem(
      where,
      `${blocks.length} structured data blocks, a page needs one BreadcrumbList`,
    );
  for (const block of blocks) {
    if (block.includes("<")) problem(where, 'structured data has a raw "<"');
    try {
      const data = JSON.parse(block);
      if (!data["@context"] || !data["@type"])
        problem(where, "structured data without @context or @type");
    } catch (error) {
      problem(where, `structured data is not valid JSON: ${error.message}`);
    }
  }

  checkLinks(page, expected);
}

// The sitemap: every indexable page, with its alternates, and no entry for a page that is not built.
let sitemap = "";
try {
  sitemap = readFileSync(join(DIST, "sitemap.xml"), "utf8");
} catch {
  problem("sitemap.xml", "missing");
}
const entries = new Map(
  [...sitemap.matchAll(/<url>([\s\S]*?)<\/url>/g)].map((m) => {
    const loc = /<loc>([^<]+)<\/loc>/.exec(m[1])?.[1];
    const alts = [...m[1].matchAll(/hreflang="([^"]+)" href="([^"]+)"/g)]
      .map((a) => `${a[1]} ${a[2]}`)
      .sort();
    return [loc, alts.join("\n")];
  }),
);
const indexable = pages.filter((p) => !NOT_FOUND_PAGES.has(p.address));
for (const page of indexable) {
  const loc = `${SITE}${page.address}`;
  if (!entries.has(loc)) {
    problem("sitemap.xml", `${loc} is missing`);
    continue;
  }
  const want = page.alternates
    .map((a) => `${a.hreflang} ${a.href}`)
    .sort()
    .join("\n");
  if (entries.get(loc) !== want)
    problem("sitemap.xml", `${loc} has other alternates than its page`);
}
for (const loc of entries.keys()) {
  const address = loc.slice(SITE.length);
  if (!byAddress.has(address) || NOT_FOUND_PAGES.has(address))
    problem("sitemap.xml", `${loc} is not a built page`);
}

if (problems.length) {
  console.error(`seo: ${problems.length} problem(s) in ${DIST}:`);
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log(
  `seo: ${indexable.length} pages in two languages, the two 404 pages are noindex, the sitemap lists the pages only.`,
);
