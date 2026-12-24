// The decisions of the Worker in front of the static assets of agioah.com: pure functions, so the tests check them without
// a runtime. A module of the Worker may export only its handler (index.ts), so the logic lives here.
// The Worker moves www.agioah.com to agioah.com, sends a visitor who wants English from a Spanish address to its English
// address, and marks the Spanish pages as varying by language and cookie.

export type Language = "es" | "en";

export type Route =
  | {
      kind: "redirect";
      status: 301 | 302;
      location: string;
      headers: Record<string, string>;
    }
  | { kind: "asset"; vary: boolean };

export const CANONICAL_HOST = "agioah.com";
export const WWW_HOST = "www.agioah.com";
export const LANGUAGE_COOKIE = "agio_lang";
export const VARY = "Accept-Language, Cookie";

// The five pages in Spanish. Their English versions are the same addresses under /en. wrangler.jsonc lists the same
// addresses in run_worker_first: a page added here is added there too.
export const SPANISH_PAGES: readonly string[] = [
  "/",
  "/listas",
  "/subasta",
  "/skins",
  "/report",
];

// A language tag as RFC 4647 writes it (letters, then groups of letters or digits). Anything else is malformed.
const LANGUAGE_TAG = /^[a-z]{1,8}(?:-[a-z0-9]{1,8})*$/i;
// A quality value as RFC 9110 allows it: 0 to 1 with at most three decimals.
const QUALITY = /^(?:0(?:\.\d{1,3})?|1(?:\.0{1,3})?)$/;

/** The address of the English version of a Spanish page: / becomes /en, /listas becomes /en/listas. */
export function englishPath(path: string): string {
  return path === "/" ? "/en" : `/en${path}`;
}

/** The language a cookie names; null when the cookie is absent or names neither "es" nor "en". */
export function languageFromCookie(header: string | null): Language | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1 || part.slice(0, eq).trim() !== LANGUAGE_COOKIE) continue;
    const value = part.slice(eq + 1).trim();
    return value === "es" || value === "en" ? value : null;
  }
  return null;
}

/**
 * The language the browser prefers, from Accept-Language: the entry with the highest q (the first one on a tie). Entries
 * with q=0, the "*" wildcard and malformed entries are ignored. Null when no entry is left, so no language is wanted.
 * A primary subtag of "es" (es, es-MX) is Spanish; any other language is English.
 */
export function languageFromAcceptLanguage(
  header: string | null,
): Language | null {
  if (!header) return null;
  let best: { tag: string; q: number } | null = null;
  for (const item of header.split(",")) {
    const [rawTag = "", ...params] = item.split(";");
    const tag = rawTag.trim();
    if (!LANGUAGE_TAG.test(tag)) continue;
    let q = 1;
    let malformed = false;
    for (const param of params) {
      const [name = "", value = ""] = param.split("=");
      if (name.trim().toLowerCase() !== "q") continue;
      if (!QUALITY.test(value.trim())) malformed = true;
      else q = Number(value.trim());
    }
    if (malformed || q === 0) continue;
    if (!best || q > best.q) best = { tag, q };
  }
  if (!best) return null;
  const primary = best.tag.split("-")[0]?.toLowerCase() ?? "";
  return primary === "es" ? "es" : "en";
}

/** The language a visitor wants: the cookie when it names one, otherwise the browser's Accept-Language. */
export function wantedLanguage(request: Request): Language | null {
  return (
    languageFromCookie(request.headers.get("Cookie")) ??
    languageFromAcceptLanguage(request.headers.get("Accept-Language"))
  );
}

/** What the Worker does with one request. Pure: it reads the request and returns the decision. */
export function routeFor(request: Request): Route {
  const url = new URL(request.url);
  if (url.hostname === WWW_HOST) {
    return {
      kind: "redirect",
      status: 301,
      location: `https://${CANONICAL_HOST}${url.pathname}${url.search}`,
      headers: {},
    };
  }
  if (!SPANISH_PAGES.includes(url.pathname))
    return { kind: "asset", vary: false };
  const readsPage = request.method === "GET" || request.method === "HEAD";
  if (readsPage && wantedLanguage(request) === "en") {
    return {
      kind: "redirect",
      status: 302,
      location: `${englishPath(url.pathname)}${url.search}`,
      headers: { "Cache-Control": "no-store", Vary: VARY },
    };
  }
  return { kind: "asset", vary: true };
}
