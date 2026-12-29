// The language choice of a visitor, without the page: the type, the stored value, the cookie and the language "auto" opens.
// Pages that only need the choice (the changelog page) import this file; the language list of the app pages is in language.ts.
// Exports: Choice, COOKIE, isChoice(v), storedChoice(), Jar, browserJar, autoLanguage(languages), saveChoice(value).
import { LANGS, isLang, type Lang } from "@/config/paths";
import { store } from "@/scripts/lib/store";
import { languageFromAcceptLanguage } from "@/worker/routing";

export type Choice = "auto" | Lang;

export const COOKIE = "agio_lang";
const KEY = "lang";
const ONE_YEAR = 31536000;

export const isChoice = (v: unknown): v is Choice =>
  v === "auto" || isLang(v);

/** The visitor's stored choice; "auto" when there is none, or when the stored value is not a choice. */
export function storedChoice(): Choice {
  const v = store.get<unknown>(KEY, "auto");
  return isChoice(v) ? v : "auto";
}

/** Where the language cookie is kept: the browser's cookies, or a fake one in the tests. */
export interface Jar {
  /** The value of the cookie, or null when it is missing. */
  read(): string | null;
  write(lang: Lang): void;
  clear(): void;
}

export const browserJar: Jar = {
  read() {
    for (const part of document.cookie.split(";")) {
      const [name, ...value] = part.trim().split("=");
      if (name === COOKIE) return value.join("=");
    }
    return null;
  },
  write(lang) {
    document.cookie = `${COOKIE}=${lang}; Path=/; Max-Age=${ONE_YEAR}; SameSite=Lax; Secure`;
  },
  clear() {
    document.cookie = `${COOKIE}=; Path=/; Max-Age=0; SameSite=Lax; Secure`;
  },
};

/** The language "auto" opens: the first language of the browser's list that the site has, English when none is. */
export const autoLanguage = (languages: readonly string[]): Lang =>
  languageFromAcceptLanguage(languages.join(",")) ?? "en";

/**
 * Stores the footer's choice ("auto" or a language), sets its cookie (a language) or clears it (auto), and returns the choice.
 * The site's own value is taken, never the text of the page: it ends up in an address.
 */
export function saveChoice(value: string): Choice {
  const choice: Choice = LANGS.find((lang) => lang === value) ?? "auto";
  store.set(KEY, choice);
  try {
    if (choice === "auto") browserJar.clear();
    else browserJar.write(choice);
  } catch (error) {
    console.warn("agio: language cookie refused", {
      name: error instanceof Error ? error.name : undefined,
    });
  }
  return choice;
}
