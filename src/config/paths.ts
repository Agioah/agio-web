// The addresses of the site and the language each one is in. English has the root addresses ("/", "/lists"); Spanish has
// its slugs under "/es" ("/es", "/es/listas"). The address decides the language: the browser reads it with these
// functions (app and header links, the language of the page) and the build writes every link and page with them.
//
// Exports: Lang, LANGS, PageKey, PAGE_KEYS, langOf(path), pageOf(path), pathOf(page, lang), otherLang(lang).

export type Lang = "en" | "es";
export const LANGS: readonly Lang[] = ["en", "es"];

/** The pages of the site: the home, the three app pages, prices, account, privacy and the error report page. */
export type PageKey =
  | "inicio"
  | "listas"
  | "subasta"
  | "skins"
  | "precios"
  | "cuenta"
  | "privacidad"
  | "report";
export const PAGE_KEYS: readonly PageKey[] = [
  "inicio",
  "listas",
  "subasta",
  "skins",
  "precios",
  "cuenta",
  "privacidad",
  "report",
];

// The address slug of each page in English and Spanish ("" is the root). Spanish adds the prefix in front of it.
const SLUG: Readonly<Record<PageKey, Readonly<Record<Lang, string>>>> = {
  inicio: { en: "", es: "" },
  listas: { en: "lists", es: "listas" },
  subasta: { en: "auction", es: "subasta" },
  skins: { en: "skins", es: "skins" },
  precios: { en: "prices", es: "precios" },
  cuenta: { en: "account", es: "cuenta" },
  privacidad: { en: "privacy", es: "privacidad" },
  report: { en: "report", es: "report" },
};
const SPANISH_PREFIX = "es";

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

/** The language of an address: "/es" and the addresses under it are Spanish, every other address is English. */
export function langOf(path: string): Lang {
  return segments(path)[0] === SPANISH_PREFIX ? "es" : "en";
}

/** The page of an address, in either language. An address that is not a page is the home. */
export function pageOf(path: string): PageKey {
  const s = segments(path);
  const lang: Lang = s[0] === SPANISH_PREFIX ? "es" : "en";
  if (lang === "es") s.shift();
  if (s.length > 1) return "inicio";
  const slug = s[0] ?? "";
  return PAGE_KEYS.find((k) => SLUG[k][lang] === slug) ?? "inicio";
}

/** The address of a page in a language: "/lists" in English, "/es/listas" in Spanish, "/" and "/es" for the home. */
export function pathOf(page: PageKey, lang: Lang): string {
  const prefix = lang === "es" ? `/${SPANISH_PREFIX}` : "";
  const slug = SLUG[page][lang];
  if (slug) return `${prefix}/${slug}`;
  return prefix || "/";
}

/** The other language of the site. */
export const otherLang = (lang: Lang): Lang => (lang === "en" ? "es" : "en");
