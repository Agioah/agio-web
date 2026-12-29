// The language choice of the footer ("auto" or a language), its cookie and the move to the address of the choice.
// The choice is kept in localStorage (key "lang", through lib/store) and, for a language, in the cookie agio_lang, which the
// Cloudflare Worker reads. Choosing "auto" stores it and clears the cookie; the browser's languages then decide the address.
// A choice switches the open page in place (switch-language.ts). A page moves at its start only for a visitor who has a
// choice in localStorage but no cookie (see alignTarget).
//
// The pure choice (Choice, storedChoice, saveChoice, autoLanguage, the cookie) is in choice.ts and re-exported here.
// The changelog page (/changelog) keeps the language of the visitor: keepLanguage() does nothing on that page.
// Exports: alignTarget(...), targetOf(lang, page, here), alignLanguage(page), chooseLanguage(value, page, repaint),
// keepLanguage(), syncLanguageList(), and the re-exports of choice.ts.
import { langOf, pathOf, type Lang, type PageKey } from "@/config/paths";
import { isChangelogPath } from "@/config/changelog";
import { $ } from "@/scripts/lib/dom";
import { switchLanguage } from "./switch-language";
import {
  autoLanguage,
  browserJar,
  COOKIE,
  isChoice,
  saveChoice,
  storedChoice,
  type Choice,
  type Jar,
} from "./choice";

export {
  autoLanguage,
  browserJar,
  COOKIE,
  isChoice,
  storedChoice,
  type Choice,
  type Jar,
};

/**
 * The address a page moves to when the visitor has an explicit choice (a language) and no cookie yet: the cookie is written,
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
 * The address of a page in a language, with the query and the hash kept. Returns null when the page is already that address.
 */
export function targetOf(
  lang: Lang,
  page: PageKey,
  here: { pathname: string; search: string; hash: string },
): string | null {
  const to = pathOf(page, lang) + here.search + here.hash;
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
 * The footer's list: stores the choice, sets (a language) or clears (auto) the cookie, and shows the same page in the chosen
 * language without a reload (switchLanguage; `repaint` draws the page's own parts). "auto" takes the language of the browser's
 * list. A choice whose address is the page's own only stores it.
 */
export async function chooseLanguage(
  value: string,
  page: PageKey,
  repaint: () => void,
): Promise<void> {
  const choice = saveChoice(value);
  const lang =
    choice === "auto"
      ? autoLanguage(navigator.languages ?? [navigator.language])
      : choice;
  const to = targetOf(lang, page, location);
  if (to !== null) await switchLanguage(to, repaint);
}

/** Keeps the page's language in the cookie, for a visit that leaves the site and comes back to an English address. */
export function keepLanguage(): void {
  // The changelog page is English whatever the visitor chose: a sign-in there keeps the stored choice as it is.
  if (isChangelogPath(location.pathname)) return;
  try {
    browserJar.write(langOf(location.pathname));
  } catch (error) {
    console.warn("agio: language cookie refused", {
      name: error instanceof Error ? error.name : undefined,
    });
  }
}

/** Shows the stored choice in the footer's list (the list is painted without a choice, so it is set here). */
export function syncLanguageList(): void {
  const list = $<HTMLSelectElement>("#lang");
  if (list) list.value = storedChoice();
}
