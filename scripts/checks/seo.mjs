// Fails when the built site (dist/, from `astro build`) is not what the search engines need. Every page (but the 404 pages)
// is one of the site's pages in one of its languages (src/config/paths.ts): the html lang is the language's tag, one h1 and a
// real text in <main> (its words counted with Intl.Segmenter in that language), a title, a description and its own canonical
// address. Each page has the language alternates of all the languages plus x-default (English), and every alternate points
// back to it. Its Open Graph locale is its own, and each other language is one og:locale:alternate. Its structured data (JSON-LD)
// is valid, its internal links are in its own language, and it has one entry in the sitemap with the same alternates.
// Each language has its 404 page: English at /404.html, the others at /<code>/404.html (/es/404.html, /de/404.html...). The 404
// pages are not indexed: each needs its language, one h1, its title, noindex, internal links in its language, and no alternates
// and no sitemap entry.
// The changelog page (/changelog) is English only: one address, its alternates are English and x-default only, its Open Graph
// locale has no alternate, and its one sitemap entry has the same two alternates. Every footer links to it, in any language.
// Usage: node scripts/checks/seo.mjs [dist folder]   (the default is dist)
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import {
  LANGS,
  LANGUAGE,
  langOf,
  pageOf,
  pathOf,
} from "../../src/config/paths.ts";
import { CHANGELOG_PATH } from "../../src/config/changelog.ts";

const DIST = process.argv[2] ?? "dist";
const SITE = "https://agioah.com";
// A page's main text has at least this many words, counted in its language (Intl.Segmenter, granularity "word"). The shortest
// page (the report) has about 75 English words. Chinese and Korean have fewer words for the same text, so their minimum is lower.
// PROVISIONAL: these minimums are set before the first real build; check them against the shortest page of each language.
const MIN_WORDS = { default: 50, ko: 30, "zh-CN": 20, "zh-TW": 20 };
const problems = [];
const problem = (where, what) => problems.push(`${where}: ${what}`);

/** The 404 page of each language: English at the root, the others under their code. Not indexed, no alternates, not in the sitemap. */
const NOT_FOUND_PAGES = new Set(
  LANGS.map((lang) => (lang === "en" ? "/404.html" : `/${lang}/404.html`)),
);

/** Every .html file under a folder, as paths with forward slashes, relative to the folder. */
function htmlFiles(dir, prefix = "") {
  return readdirSync(join(dir, prefix)).flatMap((name) => {
    const rel = prefix ? `${prefix}/${name}` : name;
    if (statSync(join(dir, rel)).isDirectory()) return htmlFiles(dir, rel);
    return name.endsWith(".html") ? [rel] : [];
  });
}

/** The address of a built file: "index.html" is "/", "de.html" is "/de", "de/lists.html" is "/de/lists", "de/404.html" is "/de/404.html". */
function addressOf(rel) {
  if (/(^|\/)404\.html$/.test(rel)) return `/${rel}`;
  const a = `/${rel.replace(/\.html$/, "")}`;
  if (a === "/index") return "/";
  return a.endsWith("/index") ? a.slice(0, -"/index".length) : a;
}

/** The built file of an address (the inverse of addressOf), for the links. */
const fileOf = (address) =>
  address === "/" ? "index.html" : `${address.slice(1)}.html`;

/** The words of a text in a language: what Intl.Segmenter counts as word-like, so Chinese (no spaces) is counted too. */
const wordsIn = (text, tag) =>
  [...new Intl.Segmenter(tag, { granularity: "word" }).segment(text)].filter(
    (part) => part.isWordLike,
  ).length;

/** The minimum words of a page of a language. */
const minWordsOf = (lang) => MIN_WORDS[LANGUAGE[lang].tag] ?? MIN_WORDS.default;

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
    ogAlternates: [
      ...head.matchAll(/<meta property="og:locale:alternate"[^>]*>/g),
    ].map((m) => attrs(m[0]).content),
    robots: /<meta name="robots"[^>]*>/.test(head)
      ? attrs(/<meta name="robots"[^>]*>/.exec(head)[0]).content
      : undefined,
  };
});
const byAddress = new Map(pages.map((p) => [p.address, p]));

const redirects = new Set(
  existsSync("public/_redirects")
    ? readFileSync("public/_redirects", "utf8")
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => line && !line.startsWith("#"))
        .map((line) => line.split(/\s+/)[0])
    : [],
);

/** Internal links: each one is in the page's language and opens a built page (or a configured redirect). */
function checkLinks(page, lang) {
  for (const m of page.html.matchAll(/<a [^>]*>/g)) {
    const href = attrs(m[0]).href;
    if (!href || !href.startsWith("/") || href.startsWith("//")) continue;
    const address = href.split(/[?#]/)[0].replace(/\/$/, "") || "/";
    if (redirects.has(address)) continue;
    // The changelog page is English in every language: a footer of another language links to it on purpose.
    if (address !== CHANGELOG_PATH && langOf(address) !== lang)
      problem(page.rel, `link ${href} leaves the ${lang} page for another language`);
    if (!byAddress.has(address) && !files.includes(fileOf(address)))
      problem(page.rel, `link ${href} does not open a built page`);
  }
}

/** The changelog page: English, one h1, its text, its head, its alternates (English and x-default only), its structured data. */
function checkChangelog(page) {
  const where = page.rel;
  if (page.lang !== LANGUAGE.en.tag) problem(where, `lang is "${page.lang}", the changelog is English`);
  const h1 = (page.html.match(/<h1[\s>]/g) ?? []).length;
  if (h1 !== 1) problem(where, `${h1} h1 elements, one is needed`);
  const words = wordsIn(textOf(page.html), LANGUAGE.en.tag);
  if (words < MIN_WORDS.default) problem(where, `only ${words} words in main (at least ${MIN_WORDS.default})`);
  if (!page.title) problem(where, "no title");
  if (!page.description) problem(where, "no description");
  if (page.canonical !== `${SITE}${CHANGELOG_PATH}`)
    problem(where, `canonical is ${page.canonical}, not its own address`);
  const want = [
    `en ${SITE}${CHANGELOG_PATH}`,
    `x-default ${SITE}${CHANGELOG_PATH}`,
  ].sort();
  const got = page.alternates.map((a) => `${a.hreflang} ${a.href}`).sort();
  if (got.join("\n") !== want.join("\n"))
    problem(where, `alternates are ${got.join(", ") || "none"}, expected only en and x-default for ${CHANGELOG_PATH}`);
  if (page.ogLocale !== LANGUAGE.en.og)
    problem(where, `og:locale is ${page.ogLocale}, expected ${LANGUAGE.en.og}`);
  if (page.ogAlternates.length)
    problem(where, "og:locale:alternate is set, the changelog has no other language");
  for (const m of page.html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try {
      JSON.parse(m[1]);
    } catch (error) {
      problem(where, `structured data is not valid JSON: ${error.message}`);
    }
  }
}

for (const page of pages) {
  const where = page.rel;
  if (!page.lang) {
    problem(where, "the html element has no lang");
    continue;
  }

  // The 404 pages: one per language, not indexed, no alternates.
  if (NOT_FOUND_PAGES.has(page.address)) {
    const lang = langOf(page.address);
    if (page.lang !== LANGUAGE[lang].tag)
      problem(where, `lang is "${page.lang}", its language is ${LANGUAGE[lang].tag}`);
    if (page.robots !== "noindex")
      problem(where, "the 404 page is not noindex");
    const notFoundH1 = (page.html.match(/<h1[\s>]/g) ?? []).length;
    if (notFoundH1 !== 1)
      problem(where, `${notFoundH1} h1 elements, the 404 page needs one`);
    if (!page.title) problem(where, "no title");
    if (page.alternates.length)
      problem(where, "the 404 page has hreflang alternates");
    checkLinks(page, lang);
    continue;
  }

  // The changelog page: English only, with its own address, its own alternates and no other language.
  if (page.address === CHANGELOG_PATH) {
    checkChangelog(page);
    checkLinks(page, "en");
    continue;
  }

  // The page is one of the site's pages, in its language, at the address the paths give it.
  const lang = langOf(page.address);
  const key = pageOf(page.address);
  if (pathOf(key, lang) !== page.address) {
    problem(where, `${page.address} is not an address of the site`);
    continue;
  }
  if (page.lang !== LANGUAGE[lang].tag)
    problem(where, `lang is "${page.lang}", its language is ${LANGUAGE[lang].tag}`);

  const h1 = (page.html.match(/<h1[\s>]/g) ?? []).length;
  if (h1 !== 1) problem(where, `${h1} h1 elements, one is needed`);

  const words = wordsIn(textOf(page.html), LANGUAGE[lang].tag);
  if (words < minWordsOf(lang))
    problem(where, `only ${words} words in main (at least ${minWordsOf(lang)} in ${LANGUAGE[lang].tag})`);

  if (!page.title) problem(where, "no title");
  if (!page.description) problem(where, "no description");

  if (page.canonical !== `${SITE}${page.address}`)
    problem(where, `canonical is ${page.canonical}, not its own address`);

  // The alternates: every language and x-default (English). Each one names the page of its language.
  const want = new Map([
    ...LANGS.map((code) => [
      LANGUAGE[code].tag,
      `${SITE}${pathOf(key, code)}`,
    ]),
    ["x-default", `${SITE}${pathOf(key, "en")}`],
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

  // Each alternate points to a built page that points back to this one with this page's language.
  for (const code of LANGS) {
    if (code === lang) continue;
    const address = pathOf(key, code);
    const target = byAddress.get(address);
    if (!target) {
      problem(where, `hreflang ${LANGUAGE[code].tag} points to ${address}, which is not built`);
      continue;
    }
    const back = target.alternates.find((a) => a.hreflang === LANGUAGE[lang].tag);
    if (!back || back.href !== `${SITE}${page.address}`)
      problem(where, `${address} does not link back with hreflang ${LANGUAGE[lang].tag}`);
  }

  // The Open Graph locales: its own, and one alternate for each other language.
  if (page.ogLocale !== LANGUAGE[lang].og)
    problem(where, `og:locale is ${page.ogLocale}, expected ${LANGUAGE[lang].og}`);
  const wantAlternates = LANGS.filter((code) => code !== lang)
    .map((code) => LANGUAGE[code].og)
    .sort();
  const gotAlternates = [...page.ogAlternates].sort();
  if (gotAlternates.join(" ") !== wantAlternates.join(" "))
    problem(
      where,
      `og:locale:alternate is ${gotAlternates.join(" ") || "none"}, expected one for each other language: ${wantAlternates.join(" ")}`,
    );

  // Structured data: every JSON-LD block parses and has its context and type; "<" never appears in it.
  const blocks = [
    ...page.html.matchAll(
      /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g,
    ),
  ].map((m) => m[1]);
  const isHome = key === "inicio";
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

  checkLinks(page, lang);
}

// Every language has its home and its 404 page.
for (const code of LANGS) {
  if (!byAddress.has(pathOf("inicio", code)))
    problem(pathOf("inicio", code), `the home of ${LANGUAGE[code].tag} is not built`);
}
for (const address of NOT_FOUND_PAGES)
  if (!byAddress.has(address)) problem(address, "the 404 page is not built");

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
  `seo: ${indexable.length} pages in ${LANGS.length} languages, the ${NOT_FOUND_PAGES.size} 404 pages are noindex, the sitemap lists the pages only.`,
);
