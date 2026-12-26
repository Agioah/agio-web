// The languages of the site (the ones of the game client) and the addresses of each one. English has the root addresses
// ("/", "/lists"); Spanish has its own slugs under "/es" ("/es/listas"); every other language has the English slugs under its
// code ("/de/lists"). The address decides the language: the browser reads it with these functions (app and header links, the
// language of the page) and the build writes every link and page with them. The Worker uses them too.
//
// Exports: BaseLang, Lang, LANGS, EXTRA_LANGS, isLang(v), LANGUAGE (tag, Open Graph locale and own name), langOf(path),
// PageKey, PAGE_KEYS, pageOf(path), pathOf(page, lang), extraLanguagePaths().

/** The languages the texts are written in (src/). The others are translated from English (src/texts). */
export type BaseLang = "en" | "es";
export const EXTRA_LANGS = [
  "de",
  "fr",
  "it",
  "pt",
  "ru",
  "ko",
  "zh-cn",
  "zh-tw",
] as const;
export type Lang = BaseLang | (typeof EXTRA_LANGS)[number];
export const LANGS: readonly Lang[] = ["en", "es", ...EXTRA_LANGS];

/** Whether a value is a language of the site. */
export const isLang = (v: unknown): v is Lang =>
  (LANGS as readonly unknown[]).includes(v);

/** Each language's tag (html lang, hreflang, number and date formats), its Open Graph locale and its own name. */
export const LANGUAGE: Readonly<
  Record<Lang, { tag: string; og: string; name: string }>
> = {
  en: { tag: "en", og: "en_US", name: "English" },
  es: { tag: "es", og: "es_ES", name: "Español" },
  de: { tag: "de", og: "de_DE", name: "Deutsch" },
  fr: { tag: "fr", og: "fr_FR", name: "Français" },
  it: { tag: "it", og: "it_IT", name: "Italiano" },
  pt: { tag: "pt-BR", og: "pt_BR", name: "Português (Brasil)" },
  ru: { tag: "ru", og: "ru_RU", name: "Русский" },
  ko: { tag: "ko", og: "ko_KR", name: "한국어" },
  "zh-cn": { tag: "zh-CN", og: "zh_CN", name: "简体中文" },
  "zh-tw": { tag: "zh-TW", og: "zh_TW", name: "繁體中文" },
};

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

// The address slug of each page in English and Spanish ("" is the root). The other languages use the English one.
const SLUG: Readonly<Record<PageKey, Readonly<Record<BaseLang, string>>>> = {
  inicio: { en: "", es: "" },
  listas: { en: "lists", es: "listas" },
  subasta: { en: "auction", es: "subasta" },
  skins: { en: "skins", es: "skins" },
  precios: { en: "prices", es: "precios" },
  cuenta: { en: "account", es: "cuenta" },
  privacidad: { en: "privacy", es: "privacidad" },
  report: { en: "report", es: "report" },
};
const slugOf = (page: PageKey, lang: Lang): string =>
  SLUG[page][lang === "es" ? "es" : "en"];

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

/** The language of an address: the one its first segment names ("/es", "/de/lists"), else English. */
export function langOf(path: string): Lang {
  const first = segments(path)[0];
  return first !== "en" && isLang(first) ? first : "en";
}

/** The page of an address, in any language. An address that is not a page is the home. */
export function pageOf(path: string): PageKey {
  const s = segments(path);
  const lang = langOf(path);
  if (lang !== "en") s.shift();
  if (s.length > 1) return "inicio";
  const slug = s[0] ?? "";
  return PAGE_KEYS.find((k) => slugOf(k, lang) === slug) ?? "inicio";
}

/** The address of a page in a language: "/lists" in English, "/es/listas" in Spanish, "/de/lists" in German; the home is "/", "/es", "/de". */
export function pathOf(page: PageKey, lang: Lang): string {
  const prefix = lang === "en" ? "" : `/${lang}`;
  const slug = slugOf(page, lang);
  if (slug) return `${prefix}/${slug}`;
  return prefix || "/";
}

/** The static paths of the pages under src/pages/[lang]: one for each translated language. */
export const extraLanguagePaths = () =>
  EXTRA_LANGS.map((lang) => ({ params: { lang }, props: { lang } }));
