// The /live/ answers: the allowlist, the methods, the origin rule, the cache headers, the 304, the 429, the missing bindings and
// the bucket errors. The bucket, the rate limit and the edge cache are fakes (live-serve.ts takes them as arguments).
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import worker from "./index";
import {
  LIVE_SECURITY_HEADERS,
  VARY_LIVE,
  fromOwnPage,
  isLivePath,
  matchesEtag,
  objectOf,
} from "./live";
import { serveLive, type Bucket, type BucketObject, type EdgeCache, type LiveEnv, type RateLimit } from "./live-serve";
import { routeFor } from "./routing";

const SITE = "https://agioah.com";
const INDEX = "/live/index.json";
const PRICES = "/live/prices-eu-roleplay_pvp-horde-a8bcc84e95.json";
const ETAG = '"index-etag"';

// The headers a script of the site's own page sends with a fetch.
const SCRIPT = { "Sec-Fetch-Site": "same-origin", "Sec-Fetch-Mode": "cors", "Sec-Fetch-Dest": "empty" };

function req(path: string, init: { method?: string; headers?: Record<string, string> } = {}): Request {
  return new Request(`${SITE}${path}`, { method: init.method ?? "GET", headers: { ...SCRIPT, ...init.headers } });
}

/** A bucket with the given objects. get and head count their calls, so a test sees whether R2 was read. */
function bucket(objects: Record<string, string> = { "index.json": "{}", [PRICES.slice(6)]: '{"v":1,"rows":[]}' }) {
  const calls = { get: 0, head: 0 };
  const find = (key: string): BucketObject | null =>
    key in objects ? { httpEtag: key === "index.json" ? ETAG : '"price-etag"', body: new Response(objects[key]).body ?? undefined } : null;
  const store: Bucket = {
    get: async (key) => {
      calls.get += 1;
      return find(key);
    },
    head: async (key) => {
      calls.head += 1;
      const found = find(key);
      if (found) await found.body?.cancel();
      return found && { httpEtag: found.httpEtag };
    },
  };
  return { store, calls };
}

/** A limiter that allows every call, or none. */
function limiter(success = true): RateLimit & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    limit: async ({ key }) => {
      calls.push(key);
      return { success };
    },
  };
}

/** An edge cache that honours max-age and stores clones, the way caches.default does. */
function edge(): EdgeCache & { entries: Map<string, Response> } {
  const entries = new Map<string, Response>();
  return {
    entries,
    match: async (request) => entries.get(request.url)?.clone(),
    put: async (request, response) => {
      if (/max-age=\d+/.test(response.headers.get("Cache-Control") ?? "")) entries.set(request.url, response);
    },
  };
}

function envWith(over: Partial<LiveEnv> & { PRICES?: Bucket | undefined } = {}): LiveEnv {
  const { store } = bucket();
  return { PRICES: store, LIVE_RATE_LIMIT: limiter(), ...over };
}

let errors: ReturnType<typeof vi.spyOn>;
let warnings: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
  warnings = vi.spyOn(console, "warn").mockImplementation(() => undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe("allowlist of paths", () => {
  it("names the index and the price files of every house", () => {
    expect(objectOf("/live/index.json")).toBe("index.json");
    expect(objectOf("/live/prices-us-normal-alliance-0123456789.json")).toBe("prices-us-normal-alliance-0123456789.json");
    expect(objectOf("/live/prices-kr-pvp-neutral-abcdef0123.json")).toBe("prices-kr-pvp-neutral-abcdef0123.json");
    expect(objectOf("/live/prices-tw-roleplay-horde-0000000000.json")).not.toBeNull();
    expect(objectOf("/live/prices-eu-roleplay_pvp-horde-a8bcc84e95.json")).not.toBeNull();
  });

  it.each([
    ["an unknown region", "/live/prices-cn-normal-alliance-0123456789.json"],
    ["an unknown ruleset", "/live/prices-eu-hardcore-alliance-0123456789.json"],
    ["an unknown faction", "/live/prices-eu-normal-orc-0123456789.json"],
    ["an upper-case hash", "/live/prices-eu-normal-alliance-ABCDEF0123.json"],
    ["a hash of the wrong length", "/live/prices-eu-normal-alliance-012345678.json"],
    ["the items file", "/live/items-af26e4d116.json"],
    ["an index with a suffix", "/live/index.json/x"],
    ["an index without extension", "/live/index"],
    ["the folder itself", "/live/"],
    ["no name", "/live"],
    ["a trailing slash on a file", "/live/index.json/"],
    ["a double slash", "/live//index.json"],
    ["a dot segment", "/live/../live/index.json"],
    ["an encoded dot segment", "/live/%2e%2e/index.json"],
    ["an encoded index name", "/live/%69ndex.json"],
    ["an encoded slash", "/live/..%2findex.json"],
    ["a backslash", "/live/..\\index.json"],
    ["a file in a sub-folder", "/live/x/index.json"],
    ["a name with a query-like tail", "/live/index.json%3Fx"],
  ])("refuses %s", (_, path) => {
    expect(objectOf(path)).toBeNull();
  });

  it("knows which addresses belong to /live/", () => {
    expect(isLivePath("/live/index.json")).toBe(true);
    expect(isLivePath("/live")).toBe(false);
    expect(isLivePath("/data/index.json")).toBe(false);
  });
});

describe("origin of the request", () => {
  it("accepts a script of the site's own page", () => {
    expect(fromOwnPage(req(INDEX))).toBe(true);
    expect(fromOwnPage(req(INDEX, { headers: { "Sec-Fetch-Mode": "same-origin" } }))).toBe(true);
  });

  it.each([
    ["a navigation typed in a tab", { "Sec-Fetch-Site": "none", "Sec-Fetch-Mode": "navigate", "Sec-Fetch-Dest": "document" }],
    ["a click on a link of the site", { "Sec-Fetch-Site": "same-origin", "Sec-Fetch-Mode": "navigate", "Sec-Fetch-Dest": "document" }],
    ["an image of the site", { "Sec-Fetch-Site": "same-origin", "Sec-Fetch-Mode": "no-cors", "Sec-Fetch-Dest": "image" }],
    ["a cross-site fetch", { "Sec-Fetch-Site": "cross-site", "Sec-Fetch-Mode": "cors", "Sec-Fetch-Dest": "empty" }],
    ["a fetch from a subdomain", { "Sec-Fetch-Site": "same-site", "Sec-Fetch-Mode": "cors", "Sec-Fetch-Dest": "empty" }],
    ["a script without its destination", { "Sec-Fetch-Site": "same-origin", "Sec-Fetch-Mode": "cors", "Sec-Fetch-Dest": "script" }],
    ["a missing mode", { "Sec-Fetch-Site": "same-origin", "Sec-Fetch-Dest": "empty" }],
  ])("refuses %s when the Sec-Fetch headers say so", (_, headers) => {
    expect(fromOwnPage(new Request(`${SITE}${INDEX}`, { headers }))).toBe(false);
  });

  it("refuses a cross-site fetch even with a site Referer", () => {
    expect(
      fromOwnPage(
        req(INDEX, {
          headers: { "Sec-Fetch-Site": "cross-site", "Sec-Fetch-Mode": "cors", "Sec-Fetch-Dest": "empty", Referer: `${SITE}/lists` },
        }),
      ),
    ).toBe(false);
  });

  it("accepts a browser without Sec-Fetch headers when its Origin is the site's", () => {
    const bare = (headers: Record<string, string>) => new Request(`${SITE}${INDEX}`, { headers });
    expect(fromOwnPage(bare({ Origin: SITE }))).toBe(true);
    expect(fromOwnPage(bare({ Referer: `${SITE}/auction?x=1` }))).toBe(true);
  });

  it.each([
    ["no header at all", {}],
    ["another Origin", { Origin: "https://example.com" }],
    ["a look-alike Origin", { Origin: "https://agioah.com.example.com" }],
    ["an http Origin of the site", { Origin: "http://agioah.com" }],
    ["a null Origin", { Origin: "null" }],
    ["another Referer", { Referer: "https://example.com/page" }],
    ["a malformed Referer", { Referer: "not a url" }],
    ["an Origin that is not the site's, with a site Referer", { Origin: "https://example.com", Referer: `${SITE}/lists` }],
  ])("refuses a browser without Sec-Fetch headers and with %s", (_, headers) => {
    expect(fromOwnPage(new Request(`${SITE}${INDEX}`, { headers }))).toBe(false);
  });
});

describe("the answers", () => {
  it("refuses a tab, another site and a plain tool with 403 and no body, never cached", async () => {
    const cache = edge();
    const { store, calls } = bucket();
    const env = envWith({ PRICES: store });
    const cases: Record<string, string>[] = [
      { "Sec-Fetch-Site": "none", "Sec-Fetch-Mode": "navigate", "Sec-Fetch-Dest": "document" },
      { "Sec-Fetch-Site": "cross-site", "Sec-Fetch-Mode": "cors", "Sec-Fetch-Dest": "empty" },
      {},
    ];
    for (const headers of cases) {
      const response = await serveLive(new Request(`${SITE}${INDEX}`, { headers }), env, cache);
      expect(response.status).toBe(403);
      expect(response.headers.get("Cache-Control")).toBe("no-store");
      expect(response.headers.get("Vary")).toBe(VARY_LIVE);
      expect(await response.text()).toBe("");
    }
    expect(calls.get + calls.head).toBe(0);
    expect(cache.entries.size).toBe(0);
  });

  it("does not let the cache answer a refused request", async () => {
    const cache = edge();
    const env = envWith();
    expect((await serveLive(req(INDEX), env, cache)).status).toBe(200);
    const refused = await serveLive(new Request(`${SITE}${INDEX}`, { headers: { "Sec-Fetch-Site": "cross-site" } }), env, cache);
    expect(refused.status).toBe(403);
  });

  it("answers 404 for an unknown name, with no-store and no body", async () => {
    const response = await serveLive(req("/live/items-af26e4d116.json"), envWith(), edge());
    expect(response.status).toBe(404);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.text()).toBe("");
  });

  it("answers 405 to every method but GET and HEAD, with Allow", async () => {
    for (const method of ["POST", "PUT", "DELETE", "PATCH", "OPTIONS"]) {
      const response = await serveLive(req(INDEX, { method }), envWith(), edge());
      expect(response.status, method).toBe(405);
      expect(response.headers.get("Allow")).toBe("GET, HEAD");
      expect(response.headers.get("Cache-Control")).toBe("no-store");
    }
  });

  it("answers the index with its cache, type, validator and security headers", async () => {
    const response = await serveLive(req(INDEX), envWith(), null);
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("application/json; charset=utf-8");
    expect(response.headers.get("Cache-Control")).toBe("public, max-age=300, must-revalidate");
    expect(response.headers.get("ETag")).toBe(ETAG);
    expect(response.headers.get("Vary")).toBe(VARY_LIVE);
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(response.headers.get("Cross-Origin-Resource-Policy")).toBe("same-origin");
    expect(response.headers.get("X-Robots-Tag")).toBe("noindex");
    expect(response.headers.has("Access-Control-Allow-Origin")).toBe(false);
    expect(await response.text()).toBe("{}");
  });

  it("answers a price file for one year, immutable", async () => {
    const response = await serveLive(req(PRICES), envWith(), null);
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("public, max-age=31536000, immutable");
    expect(await response.json()).toEqual({ v: 1, rows: [] });
  });

  it("gives the same headers the global policy of public/_headers gives the other JSON files", () => {
    const text = readFileSync(new URL("../../public/_headers", import.meta.url), "utf8");
    const block = text.split("\n").slice(text.split("\n").findIndex((l) => l === "/*") + 1);
    const headers = new Map<string, string>();
    for (const line of block) {
      if (line.trim() === "") break;
      const colon = line.indexOf(":");
      headers.set(line.slice(0, colon).trim(), line.slice(colon + 1).trim());
    }
    for (const [name, value] of Object.entries(LIVE_SECURITY_HEADERS)) {
      if (name === "Cross-Origin-Resource-Policy" || name === "X-Robots-Tag") continue;
      expect(headers.get(name), name).toBe(value);
    }
  });

  it("answers HEAD with the headers and no body, without reading the body from the bucket", async () => {
    const { store, calls } = bucket();
    const response = await serveLive(req(INDEX, { method: "HEAD" }), envWith({ PRICES: store }), null);
    expect(response.status).toBe(200);
    expect(response.headers.get("ETag")).toBe(ETAG);
    expect(await response.text()).toBe("");
    expect(calls.head).toBe(1);
    expect(calls.get).toBe(0);
  });

  it("answers 304 when the validator matches, and keeps the headers", async () => {
    const response = await serveLive(req(INDEX, { headers: { "If-None-Match": ETAG } }), envWith(), null);
    expect(response.status).toBe(304);
    expect(response.headers.get("ETag")).toBe(ETAG);
    expect(response.headers.get("Cache-Control")).toBe("public, max-age=300, must-revalidate");
    expect(response.headers.has("Content-Type")).toBe(false);
    expect(await response.text()).toBe("");
  });

  it("answers 200 when the validator is another one, and 304 for a tag in a list", async () => {
    expect((await serveLive(req(INDEX, { headers: { "If-None-Match": '"old"' } }), envWith(), null)).status).toBe(200);
    expect((await serveLive(req(INDEX, { headers: { "If-None-Match": `"old", ${ETAG}` } }), envWith(), null)).status).toBe(304);
    expect((await serveLive(req(INDEX, { headers: { "If-None-Match": "*" } }), envWith(), null)).status).toBe(304);
  });

  it("answers a missing object with 404, never cached, and logs it without the client", async () => {
    const cache = edge();
    const response = await serveLive(req(PRICES), envWith({ PRICES: bucket({}).store }), cache);
    expect(response.status).toBe(404);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(cache.entries.size).toBe(0);
    expect(warnings).toHaveBeenCalledTimes(1);
    expect(String(warnings.mock.calls[0]?.[0])).not.toMatch(/CF-Connecting-IP|203\.0\.113/);
  });
});

describe("the edge cache", () => {
  it("reads the bucket once, then answers from the cache", async () => {
    const cache = edge();
    const { store, calls } = bucket();
    const env = envWith({ PRICES: store });
    const first = await serveLive(req(INDEX), env, cache);
    expect(await first.text()).toBe("{}");
    const second = await serveLive(req(INDEX), env, cache);
    expect(second.status).toBe(200);
    expect(second.headers.get("Cache-Control")).toBe("public, max-age=300, must-revalidate");
    expect(await second.text()).toBe("{}");
    expect(calls.get).toBe(1);
  });

  it("answers a cached index with 304 when the browser sends its validator", async () => {
    const cache = edge();
    const env = envWith();
    await serveLive(req(INDEX), env, cache);
    const response = await serveLive(req(INDEX, { headers: { "If-None-Match": ETAG } }), env, cache);
    expect(response.status).toBe(304);
    expect(response.headers.get("ETag")).toBe(ETAG);
  });

  it("answers a cached HEAD without a body and without reading the bucket", async () => {
    const cache = edge();
    const { store, calls } = bucket();
    const env = envWith({ PRICES: store });
    await serveLive(req(INDEX), env, cache);
    const response = await serveLive(req(INDEX, { method: "HEAD" }), env, cache);
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("");
    expect(calls.get).toBe(1);
    expect(calls.head).toBe(0);
  });

  it("writes the answer through waitUntil when the runtime gives a context", async () => {
    const cache = edge();
    const pending: Promise<unknown>[] = [];
    const response = await serveLive(req(PRICES), envWith(), cache, { waitUntil: (p) => pending.push(p) });
    expect(response.status).toBe(200);
    expect(pending).toHaveLength(1);
    await Promise.all(pending);
    expect(cache.entries.has(`${SITE}${PRICES}`)).toBe(true);
  });

  it("serves without the cache when the runtime has none", async () => {
    const response = await serveLive(req(INDEX), envWith(), null);
    expect(response.status).toBe(200);
  });
});

describe("rate limit", () => {
  it("answers 429 with Retry-After when the client is over its limit, and reads nothing", async () => {
    const { store, calls } = bucket();
    const response = await serveLive(
      req(INDEX, { headers: { "CF-Connecting-IP": "198.51.100.7" } }),
      envWith({ PRICES: store, LIVE_RATE_LIMIT: limiter(false) }),
      edge(),
    );
    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("60");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(calls.get + calls.head).toBe(0);
  });

  it("keys the limit by the client address without logging it", async () => {
    const limit = limiter();
    await serveLive(req(INDEX, { headers: { "CF-Connecting-IP": "198.51.100.7" } }), envWith({ LIVE_RATE_LIMIT: limit }), null);
    expect(limit.calls).toEqual(["198.51.100.7"]);
    expect(JSON.stringify([errors.mock.calls, warnings.mock.calls])).not.toContain("198.51.100.7");
  });

  it("is checked for an answer from the cache too", async () => {
    const cache = edge();
    await serveLive(req(INDEX), envWith(), cache);
    const limit = limiter(false);
    const response = await serveLive(req(INDEX), envWith({ LIVE_RATE_LIMIT: limit }), cache);
    expect(response.status).toBe(429);
  });

  it("answers 503 when the limiter fails, and logs it", async () => {
    const broken: RateLimit = {
      limit: async () => {
        throw new Error("limiter down");
      },
    };
    const response = await serveLive(req(INDEX), envWith({ LIVE_RATE_LIMIT: broken }), null);
    expect(response.status).toBe(503);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(errors).toHaveBeenCalledTimes(1);
  });
});

describe("missing bindings and bucket errors", () => {
  it("answers 503 with a structured log when the bucket binding is missing", async () => {
    const response = await serveLive(req(INDEX), { LIVE_RATE_LIMIT: limiter() }, edge());
    expect(response.status).toBe(503);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.text()).toBe("");
    const line = JSON.parse(String(errors.mock.calls[0]?.[0]));
    expect(line).toMatchObject({ level: "error", event: "live.binding_missing", binding: "PRICES" });
  });

  it("answers 503 when the rate limit binding is missing", async () => {
    const response = await serveLive(req(INDEX), { PRICES: bucket().store }, edge());
    expect(response.status).toBe(503);
    expect(JSON.parse(String(errors.mock.calls[0]?.[0])).binding).toBe("LIVE_RATE_LIMIT");
  });

  it("answers 503 and logs when the bucket fails, and caches nothing", async () => {
    const cache = edge();
    const failing: Bucket = {
      get: async () => {
        throw new Error("R2 unavailable");
      },
      head: async () => {
        throw new Error("R2 unavailable");
      },
    };
    const response = await serveLive(req(INDEX), envWith({ PRICES: failing }), cache);
    expect(response.status).toBe(503);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(cache.entries.size).toBe(0);
    const line = JSON.parse(String(errors.mock.calls[0]?.[0]));
    expect(line).toMatchObject({ level: "error", event: "live.bucket_failed", object: "index.json" });
    expect(Object.keys(line).sort()).toEqual(["component", "event", "level", "message", "object"]);
  });
});

describe("routing and the entry", () => {
  it("routes every address under /live/ to the Worker, after the www redirect", () => {
    expect(routeFor(req(INDEX))).toEqual({ kind: "live" });
    expect(routeFor(req("/live/anything/else"))).toEqual({ kind: "live" });
    expect(routeFor(new Request("https://www.agioah.com/live/index.json"))).toMatchObject({
      kind: "redirect",
      status: 301,
      location: `${SITE}/live/index.json`,
    });
  });

  it("answers /live/ through the entry, with the edge cache of the runtime", async () => {
    const cache = edge();
    vi.stubGlobal("caches", { default: cache });
    try {
      const { store } = bucket();
      const response = await worker.fetch(req(INDEX), { ASSETS: { fetch: async () => new Response("never") }, PRICES: store, LIVE_RATE_LIMIT: limiter() });
      expect(response.status).toBe(200);
      expect(cache.entries.size).toBe(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("does not reach the assets for /live/", async () => {
    let assetCalls = 0;
    const assets = {
      fetch: async () => {
        assetCalls += 1;
        return new Response("x");
      },
    };
    const unknown = await worker.fetch(req("/live/nope.json"), { ASSETS: assets });
    expect(unknown.status).toBe(404);
    const foreign = await worker.fetch(new Request(`${SITE}/live/nope.json`), { ASSETS: assets });
    expect(foreign.status).toBe(403);
    expect(assetCalls).toBe(0);
  });
});

describe("matchesEtag", () => {
  it("compares the tags of If-None-Match", () => {
    expect(matchesEtag(null, '"a"')).toBe(false);
    expect(matchesEtag('"a"', '"a"')).toBe(true);
    expect(matchesEtag('W/"a"', '"a"')).toBe(true);
    expect(matchesEtag('"b", "a"', '"a"')).toBe(true);
    expect(matchesEtag('"ab"', '"a"')).toBe(false);
  });
});
