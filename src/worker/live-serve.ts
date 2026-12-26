// The handler of /live/: the checks in order (the site's own page, the allowlist, the method, the rate limit, the bindings), then
// the edge cache, then the bucket. Every refusal and error is answered without a body and without caching, and logged as one
// JSON line with no address, no key and no detail of the client. The bucket and the cache are passed in, so the tests run
// without a Cloudflare runtime; index.ts passes the real ones.
import {
  LIVE_PREFIX,
  LIVE_SECURITY_HEADERS,
  VARY_LIVE,
  cacheControlOf,
  fromOwnPage,
  matchesEtag,
  objectOf,
} from "./live";

/** The part of an R2 bucket binding the Worker uses: get reads the body, head only the metadata. */
export interface BucketObject {
  httpEtag: string;
  body?: ReadableStream;
}
export interface Bucket {
  get(key: string): Promise<BucketObject | null>;
  head(key: string): Promise<BucketObject | null>;
}
/** The part of the Rate Limiting binding the Worker uses: limit returns whether the key may make one more request. */
export interface RateLimit {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}
/** The part of caches.default the Worker uses. */
export interface EdgeCache {
  match(request: Request): Promise<Response | undefined>;
  put(request: Request, response: Response): Promise<void>;
}
export interface LiveEnv {
  PRICES?: Bucket;
  LIVE_RATE_LIMIT?: RateLimit;
}
export interface Waiter {
  waitUntil(promise: Promise<unknown>): void;
}

const JSON_TYPE = "application/json; charset=utf-8";
const RATE_WINDOW_SECONDS = 60;

type Level = "warn" | "error";

/** One structured log line. It never carries an address, a key or the body of a request. */
function log(level: Level, event: string, fields: Record<string, string | number> = {}): void {
  const line = JSON.stringify({ level, event, component: "live", ...fields });
  if (level === "error") console.error(line);
  else console.warn(line);
}

/** An answer without a body, never cached. */
function refusal(status: number, extra: Record<string, string> = {}): Response {
  return new Response(null, {
    status,
    headers: { "Cache-Control": "no-store", Vary: VARY_LIVE, ...LIVE_SECURITY_HEADERS, ...extra },
  });
}

/** The headers of a price answer: the validator, the cache policy, the type and the security headers. */
function answerHeaders(object: string, etag: string): Record<string, string> {
  return {
    "Content-Type": JSON_TYPE,
    "Cache-Control": cacheControlOf(object),
    ETag: etag,
    Vary: VARY_LIVE,
    ...LIVE_SECURITY_HEADERS,
  };
}

function notModified(headers: Headers): Response {
  const keep = new Headers();
  for (const name of ["ETag", "Cache-Control", "Vary", ...Object.keys(LIVE_SECURITY_HEADERS)]) {
    const value = headers.get(name);
    if (value !== null) keep.set(name, value);
  }
  return new Response(null, { status: 304, headers: keep });
}

/** The client's address for the rate limit only. It is used as a key and is never logged. */
function clientKey(request: Request): string {
  return request.headers.get("CF-Connecting-IP") ?? "unknown";
}

/** Answers a request under /live/. The caller has checked the prefix. */
export async function serveLive(
  request: Request,
  env: LiveEnv,
  cache: EdgeCache | null,
  ctx?: Waiter,
): Promise<Response> {
  if (!fromOwnPage(request)) {
    log("warn", "live.refused", { reason: "origin" });
    return refusal(403);
  }
  const object = objectOf(new URL(request.url).pathname);
  if (object === null) return refusal(404);
  if (request.method !== "GET" && request.method !== "HEAD") return refusal(405, { Allow: "GET, HEAD" });

  if (!env.LIVE_RATE_LIMIT) {
    log("error", "live.binding_missing", { binding: "LIVE_RATE_LIMIT" });
    return refusal(503);
  }
  try {
    const { success } = await env.LIVE_RATE_LIMIT.limit({ key: clientKey(request) });
    if (!success) {
      log("warn", "live.rate_limited", {});
      return refusal(429, { "Retry-After": String(RATE_WINDOW_SECONDS) });
    }
  } catch (error) {
    log("error", "live.rate_limit_failed", { message: messageOf(error) });
    return refusal(503);
  }

  if (!env.PRICES) {
    log("error", "live.binding_missing", { binding: "PRICES" });
    return refusal(503);
  }

  // The cache is read only after the checks above, so it never answers a request that they would refuse.
  // The cache key is the address of the object on this host: every request for it, whatever its headers, reads one entry.
  const key = new Request(new URL(`${LIVE_PREFIX}${object}`, request.url), { method: "GET" });
  if (cache) {
    const hit = await cache.match(key).catch((error: unknown) => {
      log("warn", "live.cache_read_failed", { message: messageOf(error) });
      return undefined;
    });
    if (hit) return answerFrom(hit, request);
  }

  let stored: BucketObject | null;
  try {
    stored = request.method === "HEAD" ? await env.PRICES.head(object) : await env.PRICES.get(object);
  } catch (error) {
    log("error", "live.bucket_failed", { object, message: messageOf(error) });
    return refusal(503);
  }
  if (!stored) {
    log("warn", "live.not_found", { object });
    return refusal(404);
  }

  const headers = answerHeaders(object, stored.httpEtag);
  if (matchesEtag(request.headers.get("If-None-Match"), stored.httpEtag)) {
    await stored.body?.cancel().catch(() => undefined);
    return notModified(new Headers(headers));
  }
  if (request.method === "HEAD") {
    await stored.body?.cancel().catch(() => undefined);
    return new Response(null, { status: 200, headers });
  }
  const response = new Response(stored.body, { status: 200, headers });
  if (cache) {
    const write = cache.put(key, response.clone()).catch((error: unknown) => {
      log("warn", "live.cache_write_failed", { message: messageOf(error) });
    });
    if (ctx) ctx.waitUntil(write);
    else await write;
  }
  return response;
}

/** A cached answer for this request: a body for GET, none for HEAD, and 304 when the validator matches. */
function answerFrom(hit: Response, request: Request): Response {
  const etag = hit.headers.get("ETag") ?? "";
  if (etag && matchesEtag(request.headers.get("If-None-Match"), etag)) return notModified(hit.headers);
  if (request.method === "HEAD") return new Response(null, { status: hit.status, headers: hit.headers });
  return hit;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
