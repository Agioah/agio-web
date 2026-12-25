// The language a visitor wants on the English 404 page. A wrong address has no language, so the Worker does not run for it:
// the page script decides here, by the same rule as the Worker (worker/routing.ts wantedLanguage): the cookie agio_lang when
// it names "es" or "en", else the browser's language.
import { languageFromAcceptLanguage, languageFromCookie } from "@/worker/routing";

/** True when the visitor wants Spanish. `cookie` is document.cookie, `browserLanguage` is navigator.language. */
export function wantsSpanish(cookie: string, browserLanguage: string): boolean {
  return (
    (languageFromCookie(cookie) ??
      languageFromAcceptLanguage(browserLanguage)) === "es"
  );
}
