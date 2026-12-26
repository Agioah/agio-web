// The language of a page and its texts. The language is the one of the page's address (config/paths.ts). The browser reads it
// from location.pathname. At build, a page is rendered inside renderIn(lang, fn), which sets the language for the text of its
// markup while fn runs.
// The sources carry each text in Spanish and English: L(es, en). The other languages are looked up by the English text in
// src/texts/<lang>.json: the build registers them all (texts/all.ts) and the browser only the one of its page (texts/load.ts).
// A text with values keeps their place as {0}, {1}: `Add “${name}” to a list` is "Add “{0}” to a list" in those files.
import { LANGUAGE, langOf, type BaseLang, type Lang } from "@/config/paths";

export type { BaseLang, Lang };
/** The texts of a language, by their English text. */
export type Texts = Readonly<Record<string, string>>;

interface Pattern {
  match: RegExp;
  order: number[];
  text: string;
}
const registered = new Map<Lang, { texts: Texts; patterns: Pattern[] }>();
const warned = new Set<string>();

// The language set by renderIn (build only). Null in the browser, where the address decides.
let forced: Lang | null = null;

/** The language the page is shown in: the one set by renderIn, else the one of the address (English without a browser). */
export function currentLang(): Lang {
  if (forced) return forced;
  return typeof location === "undefined" ? "en" : langOf(location.pathname);
}

/** Spanish for a Spanish page, English for any other: the language of the data that exists only in those two. */
export const baseLang = (): BaseLang => (currentLang() === "es" ? "es" : "en");

/** The language tag of the page, for the formats of numbers and dates and for sorting. */
export const currentTag = (): string => LANGUAGE[currentLang()].tag;

/** Runs fn with the language `lang` set, and returns what it returns. The language before is restored even when fn throws. */
export function renderIn<T>(lang: Lang, fn: () => T): T {
  const before = forced;
  forced = lang;
  try {
    return fn();
  } finally {
    forced = before;
  }
}

const PLACE = /\{(\d+)\}/g;
const escaped = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Adds the texts of a language. The keys with places become patterns, the ones with more fixed text first. */
export function registerTexts(lang: Lang, texts: Texts): void {
  const patterns = Object.entries(texts)
    .filter(([key]) => /\{\d+\}/.test(key))
    .sort(
      ([a], [b]) => b.replace(PLACE, "").length - a.replace(PLACE, "").length,
    )
    .map(([key, text]) => ({
      match: new RegExp(
        `^${key.split(PLACE).map((part, i) => (i % 2 ? "([\\s\\S]*?)" : escaped(part))).join("")}$`,
      ),
      order: [...key.matchAll(PLACE)].map((m) => Number(m[1])),
      text,
    }));
  registered.set(lang, { texts, patterns });
}

/** The text in `lang` of an English text. Without a translation the English text stays; the build stops instead. */
function translate(lang: Lang, en: string): string {
  const known = registered.get(lang);
  if (known) {
    if (Object.hasOwn(known.texts, en)) return known.texts[en];
    for (const { match, order, text } of known.patterns) {
      const found = match.exec(en);
      if (!found) continue;
      const values = new Map(order.map((n, i) => [n, found[i + 1]]));
      return text.replace(PLACE, (_, n) => values.get(Number(n)) ?? "");
    }
  }
  if (forced) throw new Error(`No ${lang} text for: ${en}`);
  if (!warned.has(en)) {
    warned.add(en);
    console.warn("agio: text without a translation", { lang });
  }
  return en;
}

/** The text in the current language, from its Spanish and English versions. */
export function L(es: string, en: string): string {
  const lang = currentLang();
  if (lang === "en") return en;
  if (lang === "es") return es;
  return en ? translate(lang, en) : en;
}

/** The name of an item of the game: the data has it in Spanish and English only. */
export const nameIn = (i: { es: string; en: string }): string => i[baseLang()];
