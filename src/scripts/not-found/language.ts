// The language a visitor wants on the English 404 page. A wrong address has no language, so the Worker does not run for it:
// the page script decides here, by the same rule as the Worker (worker/routing.ts wantedLanguage): the cookie agio_lang when
// it names a language of the site, else the browser's language.
import type { Lang } from "@/config/paths";
import {
  languageFromAcceptLanguage,
  languageFromCookie,
} from "@/worker/routing";

/** The language the visitor wants. `cookie` is document.cookie, `browserLanguage` is navigator.language. */
export const wantedOnNotFound = (
  cookie: string,
  browserLanguage: string,
): Lang =>
  languageFromCookie(cookie) ??
  languageFromAcceptLanguage(browserLanguage) ??
  "en";
