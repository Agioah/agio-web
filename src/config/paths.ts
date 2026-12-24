// The addresses of the site and the language each one is in. Spanish has the plain addresses ("/", "/listas"); English has
// the same slugs under "/en" ("/en", "/en/listas"). The address decides the language: the browser reads it with these
// functions (app and header links, the language of the page) and the build writes every link and page with them.
//
// Exports: Lang, LANGS, PageKey, PAGE_KEYS, langOf(path), pageOf(path), pathOf(page, lang), otherLang(lang).

export type Lang = "es" | "en";
export const LANGS: readonly Lang[] = ["es", "en"];

/** The pages of the site: the home, the three app pages and the error report page. */
export type PageKey = "inicio" | "listas" | "subasta" | "skins" | "report";
export const PAGE_KEYS: readonly PageKey[] = [
  "inicio",
  "listas",
  "subasta",
  "skins",
  "report",
];

// The address slug of each page in Spanish ("" is the root). English adds the prefix in front of it.
const SLUG: Readonly<Record<PageKey, string>> = {
  inicio: "",
  listas: "listas",
  subasta: "subasta",
  skins: "skins",
  report: "report",
};
const ENGLISH_PREFIX = "en";

/** The segments of an address: no query, no ".html", no trailing "index" and no empty part. */
function segments(path: string): string[] {
  const s = path
    .split(/[?#]/)[0]
    .replace(/\.html$/, "")
    .split("/")
    .filter(Boolean);
  if (s[s.length - 1] === "index") s.pop();
  return s;
}

/** The language of an address: "/en" and the addresses under it are English, every other address is Spanish. */
export function langOf(path: string): Lang {
  return segments(path)[0] === ENGLISH_PREFIX ? "en" : "es";
}

/** The page of an address, in either language. An address that is not a page is the home. */
export function pageOf(path: string): PageKey {
  const s = segments(path);
  if (s[0] === ENGLISH_PREFIX) s.shift();
  if (s.length > 1) return "inicio";
  const slug = s[0] ?? "";
  return PAGE_KEYS.find((k) => SLUG[k] === slug) ?? "inicio";
}

/** The address of a page in a language: "/listas" in Spanish, "/en/listas" in English, "/" and "/en" for the home. */
export function pathOf(page: PageKey, lang: Lang): string {
  const prefix = lang === "en" ? `/${ENGLISH_PREFIX}` : "";
  const slug = SLUG[page];
  if (slug) return `${prefix}/${slug}`;
  return prefix || "/";
}

/** The other language of the site. */
export const otherLang = (lang: Lang): Lang => (lang === "en" ? "es" : "en");
