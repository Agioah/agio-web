// The site's language. The page starts in Spanish for Spanish browsers and in English for the rest. The visitor may choose
// another one in the header's list: "auto" (the default) goes back to the browser's rule. The choice is kept under "lang".
import { store } from "./store";

export type Lang = "es" | "en";
export const LANGS = ["es", "en"] as const;

const isLang = (v: unknown): v is Lang => v === "es" || v === "en";

/** The language of the browser: Spanish when its language starts with "es", else English. */
export function autoLang(): Lang {
  return (navigator.language || "").toLowerCase().startsWith("es")
    ? "es"
    : "en";
}

// The visitor's choice, read from the store on first use (so that importing this module touches no storage).
let pick: string | undefined;

/** The visitor's choice: "auto", "es" or "en". */
export function getLangPick(): string {
  if (pick === undefined) {
    const stored = store.get<unknown>("lang", "auto");
    pick = isLang(stored) ? stored : "auto";
  }
  return pick;
}

/** Stores the visitor's choice and applies it at once. Any other value means "auto". */
export function setLangPick(v: string): void {
  pick = isLang(v) ? v : "auto";
  store.set("lang", pick);
}

/** The language the page is shown in now. */
export function currentLang(): Lang {
  const p = getLangPick();
  return isLang(p) ? p : autoLang();
}

/** The text in the current language: `en` in English, `es` otherwise. */
export function L<T>(es: T, en: T): T {
  return currentLang() === "en" ? en : es;
}
