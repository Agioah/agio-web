// The decisions for /live/: the hourly price files the website reads from the R2 bucket (binding PRICES). Pure functions, so the
// tests check them without a runtime: which paths exist, which requests come from the site's own pages, the headers of each
// answer and the cache policy. The handler that uses them is in live-serve.ts.
//
// The bucket has no public address and no custom domain: the Worker is its only reader, and it answers only the site's own
// scripts (the browser sends Sec-Fetch-* or the Origin of the site with them). Nothing here sends a CORS header.

/** The address prefix of the live files. */
export const LIVE_PREFIX = "/live/";

const REGIONS = "us|eu|kr|tw";
const RULESETS = "normal|pvp|roleplay|roleplay_pvp";
const FACTIONS = "alliance|horde|neutral";
// A price file: prices-<region>-<ruleset>-<faction>-<10 lowercase hex>.json. Anything else under /live/ is not a file.
const PRICE_FILE = new RegExp(
  `^prices-(?:${REGIONS})-(?:${RULESETS})-(?:${FACTIONS})-[0-9a-f]{10}\\.json$`,
);
const INDEX_FILE = "index.json";

/** The bucket object a path names, or null. The name is compared as it arrives: an encoded or dotted name matches nothing. */
export function objectOf(pathname: string): string | null {
  if (!pathname.startsWith(LIVE_PREFIX)) return null;
  const name = pathname.slice(LIVE_PREFIX.length);
  if (name === INDEX_FILE) return name;
  return PRICE_FILE.test(name) ? name : null;
}

/** True for every address under /live/, whether or not it names a file. */
export function isLivePath(pathname: string): boolean {
  return pathname.startsWith(LIVE_PREFIX);
}

/** The cache of an answer: the index is revalidated every five minutes, a price file never changes (its name is its hash). */
export function cacheControlOf(object: string): string {
  return object === INDEX_FILE
    ? "public, max-age=300, must-revalidate"
    : "public, max-age=31536000, immutable";
}

/** The Vary of every answer under /live/: each answer depends on the headers that tell where the request comes from. */
export const VARY_LIVE = "Origin, Referer, Sec-Fetch-Site, Sec-Fetch-Mode, Sec-Fetch-Dest";

/** The headers of the global policy of public/_headers (the /* rule), which a Worker answer does not get from the assets, and
 * the headers that keep these files out of other sites and search engines. Checked against public/_headers by the tests. */
export const LIVE_SECURITY_HEADERS: Readonly<Record<string, string>> = {
  "Content-Security-Policy":
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; manifest-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "DENY",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  "Strict-Transport-Security": "max-age=31536000",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Resource-Policy": "same-origin",
  "X-Robots-Tag": "noindex",
};

function originOf(value: string | null): string | null {
  if (!value) return null;
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

/**
 * True when the request is made by a script of the site's own pages. A browser that sends the Sec-Fetch-* headers must send
 * them as a same-origin script does: same-origin, cors or same-origin mode, and the empty destination of a script's fetch. A
 * browser without them (or a tool) must send the Origin, or else the Referer, and its origin must be exactly the site's origin
 * (the origin of the request itself). Any other request, a navigation included, is refused.
 */
export function fromOwnPage(request: Request): boolean {
  const site = new URL(request.url).origin;
  const headers = request.headers;
  const fetchSite = headers.get("Sec-Fetch-Site");
  if (fetchSite !== null) {
    const mode = headers.get("Sec-Fetch-Mode") ?? "";
    return (
      fetchSite === "same-origin" &&
      (mode === "cors" || mode === "same-origin") &&
      headers.get("Sec-Fetch-Dest") === "empty"
    );
  }
  const origin = headers.get("Origin") ?? originOf(headers.get("Referer"));
  return origin === site;
}

/** True when an If-None-Match header names the given entity tag (or is *). Weak and strong tags compare as the same value. */
export function matchesEtag(ifNoneMatch: string | null, etag: string): boolean {
  if (!ifNoneMatch) return false;
  const strip = (tag: string): string => tag.trim().replace(/^W\//, "");
  return ifNoneMatch.trim() === "*" || ifNoneMatch.split(",").some((tag) => strip(tag) === strip(etag));
}
