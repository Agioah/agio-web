// The decisions of the Worker in front of the static assets of agioah.com: pure functions, so the tests check them without
// a runtime. A module of the Worker may export only its handler (index.ts), so the logic lives here.
// The Worker answers /live/ itself (live.ts, live-serve.ts), moves www.agioah.com to agioah.com, permanently redirects legacy paths, sends a visitor who wants another
// language from an English root address to the address of that language, and marks the English root pages as varying by language and cookie.

import { isLang, pageOf, pathOf, type Lang } from "../config/paths";
import { CHANGELOG_PATH, MEDIA_PATH } from "../config/changelog";
import { isLivePath } from "./live";

export type Route =
  | {
      kind: "redirect";
      status: 301 | 302;
      location: string;
      headers: Record<string, string>;
    }
  | { kind: "asset"; vary: boolean }
  // The price files under /live/ (live.ts decides which exist and who may read them).
  | { kind: "live" }
  // The changelog page (changelog.ts): the built page with its content from the addon's branch.
  | { kind: "changelog" }
  // One picture of the changelog, proxied from the addon's branch (changelog.ts).
  | { kind: "media" };

export const CANONICAL_HOST = "agioah.com";
export const WWW_HOST = "www.agioah.com";
export const LANGUAGE_COOKIE = "agio_lang";
export const VARY = "Accept-Language, Cookie";

// The addresses the Worker answers for the changelog. wrangler.jsonc lists the same addresses in run_worker_first.
export const CHANGELOG_ROUTES: readonly string[] = [CHANGELOG_PATH, `${MEDIA_PATH}*`];

// The root pages in English. The other languages are under their code (/es, /de). wrangler.jsonc lists the same
// addresses in run_worker_first: a page added here is added there too.
export const ENGLISH_PAGES: readonly string[] = [
  "/",
  "/lists",
  "/auction",
  "/skins",
  "/prices",
  "/account",
  "/privacy",
  "/report",
];

// Legacy paths permanently redirected (301) to the English-primary canonical URLs.
export const LEGACY_REDIRECTS: Readonly<Record<string, string>> = {
  "/en": "/",
  "/en/listas": "/lists",
  "/en/lists": "/lists",
  "/en/subasta": "/auction",
  "/en/auction": "/auction",
  "/en/skins": "/skins",
  "/en/prices": "/prices",
  "/en/account": "/account",
  "/en/privacy": "/privacy",
  "/en/report": "/report",
  "/listas": "/es/listas",
  "/subasta": "/es/subasta",
  "/precios": "/es/precios",
  "/cuenta": "/es/cuenta",
  "/privacidad": "/es/privacidad",
};

// A language tag as RFC 4647 writes it (letters, then groups of letters or digits). Anything else is malformed.
const LANGUAGE_TAG = /^[a-z]{1,8}(?:-[a-z0-9]{1,8})*$/i;
// A quality value as RFC 9110 allows it: 0 to 1 with at most three decimals.
const QUALITY = /^(?:0(?:\.\d{1,3})?|1(?:\.0{1,3})?)$/;

/** The language a cookie names; null when the cookie is absent or names no language of the site. */
export function languageFromCookie(header: string | null): Lang | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1 || part.slice(0, eq).trim() !== LANGUAGE_COOKIE) continue;
    const value = part.slice(eq + 1).trim();
    return isLang(value) ? value : null;
  }
  return null;
}

// The script and the regions that write Chinese in Traditional characters.
const TRADITIONAL = new Set(["hant", "tw", "hk", "mo"]);

/**
 * The language the browser prefers, from Accept-Language: the entry with the highest q (the first one on a tie). Entries
 * with q=0, the "*" wildcard and malformed entries are ignored. Null when no entry is left, so no language is wanted.
 * Its primary subtag decides (es-MX is Spanish, pt-PT is Brazilian Portuguese); Chinese is Traditional for Taiwan, Hong Kong,
 * Macau and the Hant script, else Simplified. A language the site does not have is English.
 */
export function languageFromAcceptLanguage(
  header: string | null,
): Lang | null {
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
  const [primary = "", ...rest] = best.tag.toLowerCase().split("-");
  if (primary === "zh")
    return rest.some((x) => TRADITIONAL.has(x)) ? "zh-tw" : "zh-cn";
  return isLang(primary) ? primary : "en";
}

/** The language a visitor wants: the cookie when it names one, otherwise the browser's Accept-Language. */
export function wantedLanguage(request: Request): Lang | null {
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
  const legacyTarget = LEGACY_REDIRECTS[url.pathname];
  if (legacyTarget) {
    return {
      kind: "redirect",
      status: 301,
      location: `${legacyTarget}${url.search}`,
      headers: {},
    };
  }
  if (isLivePath(url.pathname)) return { kind: "live" };
  // The changelog is English only and never redirects by language: its page is the same for every visitor.
  if (url.pathname === CHANGELOG_PATH) {
    const readsPage = request.method === "GET" || request.method === "HEAD";
    return readsPage ? { kind: "changelog" } : { kind: "asset", vary: false };
  }
  if (url.pathname.startsWith(MEDIA_PATH)) return { kind: "media" };
  if (!ENGLISH_PAGES.includes(url.pathname))
    return { kind: "asset", vary: false };
  const readsPage = request.method === "GET" || request.method === "HEAD";
  const lang = wantedLanguage(request) ?? "en";
  if (readsPage && lang !== "en") {
    return {
      kind: "redirect",
      status: 302,
      location: `${pathOf(pageOf(url.pathname), lang)}${url.search}`,
      headers: { "Cache-Control": "no-store", Vary: VARY },
    };
  }
  return { kind: "asset", vary: true };
}
