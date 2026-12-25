// The language of a page. It is the language of its address (config/paths.ts): "/es" and the addresses under it are Spanish,
// the rest English. The browser reads it from location.pathname. At build, a page is rendered inside renderIn(lang, fn), which
// sets the language for the text of its markup while fn runs.
import { langOf, type Lang } from "@/config/paths";

export type { Lang };

// The language set by renderIn (build only). Null in the browser, where the address decides.
let forced: Lang | null = null;

/** The language the page is shown in: the one set by renderIn, else the one of the address (English without a browser). */
export function currentLang(): Lang {
  if (forced) return forced;
  return typeof location === "undefined" ? "en" : langOf(location.pathname);
}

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

/** The text in the current language: `en` in English, `es` otherwise. */
export function L<T>(es: T, en: T): T {
  return currentLang() === "en" ? en : es;
}
