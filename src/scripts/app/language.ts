// The language choice of the header ("auto", "es" or "en"), its cookie and the move to the address of the choice.
// The choice is kept in localStorage (key "lang", through lib/store) and, for es and en, in the cookie agio_lang, which the
// Cloudflare Worker reads. Choosing "auto" stores it and clears the cookie; the Worker then decides by the browser's language.
// A page moves only at its start, and only for a visitor who has a choice in localStorage but no cookie (see alignTarget).
//
// Exports: Choice, COOKIE, isChoice(v), storedChoice(), Jar, browserJar, alignTarget(...), targetOf(...), alignLanguage(page),
// chooseLanguage(value, page), syncLanguageList().
import { langOf, pathOf, type Lang, type PageKey } from "@/config/paths";
import { $ } from "@/scripts/lib/dom";
import { store } from "@/scripts/lib/store";

export type Choice = "auto" | Lang;

export const COOKIE = "agio_lang";
const KEY = "lang";
const ONE_YEAR = 31536000;

export const isChoice = (v: unknown): v is Choice =>
  v === "auto" || v === "es" || v === "en";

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

/**
 * The address a page moves to when the visitor has an explicit choice (es or en) and no cookie yet: the cookie is written,
 * and only when it reads back as the choice, and the choice is another language than the page's, the page moves to the
 * choice's address. A cookie the browser refuses (blocked storage) stops here, and the next page finds no reason to move,
 * so no page moves in a loop. Returns the address (the caller keeps the query and the hash), or null when the page stays.
 */
export function alignTarget(
  choice: Choice,
  pageLang: Lang,
  jar: Jar,
  addressOf: (lang: Lang) => string,
): string | null {
  if (choice === "auto" || jar.read() !== null) return null;
  try {
    jar.write(choice);
  } catch (error) {
    console.warn("agio: language cookie refused", {
      name: error instanceof Error ? error.name : undefined,
    });
    return null;
  }
  if (jar.read() !== choice || choice === pageLang) return null;
  return addressOf(choice);
}

/**
 * The address the header's choice opens for the same page, with the query and the hash kept. "auto" opens the English
 * root address (the Worker redirects it to /es/... by the browser's language). Returns null when the page is already that address.
 */
export function targetOf(
  choice: Choice,
  page: PageKey,
  here: { pathname: string; search: string; hash: string },
): string | null {
  const to =
    pathOf(page, choice === "es" ? "es" : "en") + here.search + here.hash;
  return to === here.pathname + here.search + here.hash ? null : to;
}

/** The start of a page: moves it when alignTarget says so. Returns true when the page is moved, so the caller stops. */
export function alignLanguage(page: PageKey): boolean {
  const to = alignTarget(
    storedChoice(),
    langOf(location.pathname),
    browserJar,
    (lang) => pathOf(page, lang),
  );
  if (to === null) return false;
  location.replace(to + location.search + location.hash);
  return true;
}

/**
 * The header's list: stores the choice, sets (es, en) or clears (auto) the cookie, and opens the same page in the chosen
 * language. A choice that is already the page's address only stores it, except "auto", which loads the page again.
 */
export function chooseLanguage(value: string, page: PageKey): void {
  const choice: Choice = isChoice(value) ? value : "auto";
  store.set(KEY, choice);
  try {
    if (choice === "auto") browserJar.clear();
    else browserJar.write(choice);
  } catch (error) {
    console.warn("agio: language cookie refused", {
      name: error instanceof Error ? error.name : undefined,
    });
  }
  const to = targetOf(choice, page, location);
  if (to !== null) location.assign(to);
  // "auto" on an English root address: only a new request lets the Worker decide by the browser's language.
  else if (choice === "auto") location.reload();
}

/** Shows the stored choice in the header's list (the list is painted without a choice, so it is set here). */
export function syncLanguageList(): void {
  const list = $<HTMLSelectElement>("#lang");
  if (list) list.value = storedChoice();
}
