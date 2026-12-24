import { describe, it, expect } from "vitest";
import worker from "./index";
import {
  englishPath,
  languageFromAcceptLanguage,
  languageFromCookie,
  routeFor,
  SPANISH_PAGES,
} from "./routing";

const SITE = "https://agioah.com";

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

function req(
  path: string,
  init: { method?: string; headers?: Record<string, string> } = {},
  host = "agioah.com",
): Request {
  return new Request(`https://${host}${path}`, init);
}

/** A fake ASSETS binding: it answers every request with the given response, and records the requests it was given. */
function fakeAssets(response: () => Response) {
  const seen: Request[] = [];
  const env: Env = {
    ASSETS: {
      fetch: async (request: Request) => {
        seen.push(request);
        return response();
      },
    },
  };
  return { env, seen };
}

describe("www redirect", () => {
  it("moves www to the apex with the same path and query, permanently", () => {
    const route = routeFor(req("/listas?x=1&y=2", {}, "www.agioah.com"));
    expect(route).toEqual({
      kind: "redirect",
      status: 301,
      location: `${SITE}/listas?x=1&y=2`,
      headers: {},
    });
  });

  it("answers through fetch with a 301 and the Location header", async () => {
    const { env, seen } = fakeAssets(() => new Response("never"));
    const response = await worker.fetch(
      req("/skins?a=b", {}, "www.agioah.com"),
      env,
    );
    expect(response.status).toBe(301);
    expect(response.headers.get("Location")).toBe(`${SITE}/skins?a=b`);
    expect(seen).toHaveLength(0);
  });

  it("moves an English address too, and POST as well", () => {
    expect(routeFor(req("/en/report", {}, "www.agioah.com"))).toMatchObject({
      status: 301,
      location: `${SITE}/en/report`,
    });
    expect(
      routeFor(req("/", { method: "POST" }, "www.agioah.com")),
    ).toMatchObject({ status: 301, location: `${SITE}/` });
  });
});

describe("language from the cookie", () => {
  it("reads es and en", () => {
    expect(languageFromCookie("agio_lang=es")).toBe("es");
    expect(languageFromCookie("agio_lang=en")).toBe("en");
  });

  it("finds the cookie among others", () => {
    expect(languageFromCookie("theme=dark; agio_lang=en; x=1")).toBe("en");
  });

  it("returns null for an unknown value, an absent cookie or no header", () => {
    expect(languageFromCookie("agio_lang=fr")).toBeNull();
    expect(languageFromCookie("agio_lang=")).toBeNull();
    expect(languageFromCookie("other=en")).toBeNull();
    expect(languageFromCookie(null)).toBeNull();
  });
});

describe("language from Accept-Language", () => {
  it.each([
    ["es", "es"],
    ["es-MX", "es"],
    ["es-ES;q=0.9, en;q=0.8", "es"],
    ["en-US", "en"],
    ["en-US,en;q=0.9,es;q=0.8", "en"],
    ["fr-FR,fr;q=0.9,es;q=0.5", "en"],
    ["de", "en"],
    ["en;q=0.4, es;q=0.8", "es"],
    ["es;q=0.2, en;q=0.9", "en"],
    ["es;q=0, en", "en"],
    ["en;q=0, es", "es"],
    ["es;q=0.5, en;q=0.5", "es"],
    ["*, en;q=0.5", "en"],
    ["es;q=1.000", "es"],
  ])("%s gives %s", (header, expected) => {
    expect(languageFromAcceptLanguage(header)).toBe(expected);
  });

  it.each([
    ["absent", null],
    ["empty", ""],
    ["only a wildcard", "*"],
    ["wildcard with q", "*;q=0.5"],
    ["only q=0", "es;q=0, en;q=0"],
    ["a malformed quality", "es;q=abc"],
    ["out of range quality", "en;q=2"],
    ["punctuation", "%%%"],
    ["separators only", ";;;,,,"],
  ])("%s wants no language", (_, header) => {
    expect(languageFromAcceptLanguage(header)).toBeNull();
  });

  it("ignores a malformed entry and keeps the valid ones", () => {
    expect(languageFromAcceptLanguage("%%%, en;q=0.7")).toBe("en");
    expect(languageFromAcceptLanguage("es;q=bad, en")).toBe("en");
  });
});

describe("routing of the Spanish pages", () => {
  it("lists the five Spanish addresses", () => {
    expect([...SPANISH_PAGES]).toEqual([
      "/",
      "/listas",
      "/subasta",
      "/skins",
      "/report",
    ]);
  });

  it("maps each page to its English address", () => {
    expect(englishPath("/")).toBe("/en");
    expect(englishPath("/listas")).toBe("/en/listas");
    expect(englishPath("/subasta")).toBe("/en/subasta");
    expect(englishPath("/skins")).toBe("/en/skins");
    expect(englishPath("/report")).toBe("/en/report");
  });

  it("sends an English Accept-Language to the English address", () => {
    expect(
      routeFor(req("/", { headers: { "Accept-Language": "en-US" } })),
    ).toEqual({
      kind: "redirect",
      status: 302,
      location: "/en",
      headers: { "Cache-Control": "no-store", Vary: "Accept-Language, Cookie" },
    });
  });

  it("keeps the query on the language redirect", () => {
    expect(
      routeFor(
        req("/listas?sort=price&x=1", {
          headers: { "Accept-Language": "fr" },
        }),
      ),
    ).toMatchObject({
      kind: "redirect",
      location: "/en/listas?sort=price&x=1",
    });
  });

  it("does not redirect a Spanish preference", () => {
    expect(
      routeFor(req("/subasta", { headers: { "Accept-Language": "es-MX" } })),
    ).toEqual({ kind: "asset", vary: true });
  });

  it("does not redirect without an Accept-Language header", () => {
    expect(routeFor(req("/skins"))).toEqual({ kind: "asset", vary: true });
  });

  it("does not redirect with only a wildcard", () => {
    expect(
      routeFor(req("/skins", { headers: { "Accept-Language": "*" } })),
    ).toEqual({ kind: "asset", vary: true });
  });

  it("does not redirect with a malformed header", () => {
    expect(
      routeFor(req("/", { headers: { "Accept-Language": "%%%;;" } })),
    ).toEqual({ kind: "asset", vary: true });
  });

  it("lets the cookie win over the header, both ways", () => {
    expect(
      routeFor(
        req("/", {
          headers: { Cookie: "agio_lang=es", "Accept-Language": "en-US" },
        }),
      ),
    ).toEqual({ kind: "asset", vary: true });
    expect(
      routeFor(
        req("/", {
          headers: { Cookie: "agio_lang=en", "Accept-Language": "es-ES" },
        }),
      ),
    ).toMatchObject({ kind: "redirect", location: "/en" });
  });

  it("falls back to the header when the cookie value is unknown", () => {
    expect(
      routeFor(
        req("/", {
          headers: { Cookie: "agio_lang=fr", "Accept-Language": "en" },
        }),
      ),
    ).toMatchObject({ kind: "redirect", location: "/en" });
    expect(
      routeFor(
        req("/", {
          headers: { Cookie: "agio_lang=fr", "Accept-Language": "es" },
        }),
      ),
    ).toEqual({ kind: "asset", vary: true });
  });

  it("redirects a cookie en on a page with no header", () => {
    expect(
      routeFor(req("/report", { headers: { Cookie: "agio_lang=en" } })),
    ).toMatchObject({ kind: "redirect", location: "/en/report" });
  });

  it("redirects HEAD as it redirects GET", () => {
    expect(
      routeFor(
        req("/", { method: "HEAD", headers: { "Accept-Language": "en" } }),
      ),
    ).toMatchObject({ kind: "redirect", status: 302 });
  });

  it("never redirects a POST", () => {
    expect(
      routeFor(
        req("/", { method: "POST", headers: { "Accept-Language": "en" } }),
      ),
    ).toEqual({ kind: "asset", vary: true });
  });

  it("never redirects an English address, whatever the preference", () => {
    for (const path of [
      "/en",
      "/en/listas",
      "/en/subasta",
      "/en/skins",
      "/en/report",
    ]) {
      expect(
        routeFor(
          req(path, {
            headers: { Cookie: "agio_lang=es", "Accept-Language": "es" },
          }),
        ),
      ).toEqual({ kind: "asset", vary: false });
    }
  });

  it("leaves every other address to the assets, without Vary", () => {
    expect(
      routeFor(
        req("/fonts/inter.woff2", { headers: { "Accept-Language": "en" } }),
      ),
    ).toEqual({ kind: "asset", vary: false });
  });
});

describe("fetch", () => {
  it("adds Vary to a Spanish page and keeps the asset's status, headers and body", async () => {
    const { env, seen } = fakeAssets(
      () =>
        new Response("<!doctype html><p>hola</p>", {
          status: 200,
          headers: {
            "Content-Type": "text/html; charset=utf-8",
            "Cache-Control": "public, max-age=0, must-revalidate, no-transform",
            "Content-Security-Policy": "default-src 'self'",
          },
        }),
    );
    const response = await worker.fetch(req("/listas"), env);
    expect(seen).toHaveLength(1);
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe(
      "text/html; charset=utf-8",
    );
    expect(response.headers.get("Cache-Control")).toBe(
      "public, max-age=0, must-revalidate, no-transform",
    );
    expect(response.headers.get("Content-Security-Policy")).toBe(
      "default-src 'self'",
    );
    expect(response.headers.get("Vary")).toBe("Accept-Language, Cookie");
    expect(await response.text()).toBe("<!doctype html><p>hola</p>");
  });

  it("appends Vary to one the asset already sent", async () => {
    const { env } = fakeAssets(
      () => new Response("x", { headers: { Vary: "Accept-Encoding" } }),
    );
    const response = await worker.fetch(req("/"), env);
    expect(response.headers.get("Vary")).toBe(
      "Accept-Encoding, Accept-Language, Cookie",
    );
  });

  it("passes a 304 through with its validators", async () => {
    const { env, seen } = fakeAssets(
      () => new Response(null, { status: 304, headers: { ETag: '"abc"' } }),
    );
    const response = await worker.fetch(
      req("/skins", { headers: { "If-None-Match": '"abc"' } }),
      env,
    );
    expect(seen[0]?.headers.get("If-None-Match")).toBe('"abc"');
    expect(response.status).toBe(304);
    expect(response.headers.get("ETag")).toBe('"abc"');
    expect(response.headers.get("Vary")).toBe("Accept-Language, Cookie");
  });

  it("passes an English page through without Vary", async () => {
    const { env } = fakeAssets(
      () =>
        new Response("<p>hi</p>", { headers: { "Content-Type": "text/html" } }),
    );
    const response = await worker.fetch(
      req("/en/listas", { headers: { "Accept-Language": "es" } }),
      env,
    );
    expect(response.status).toBe(200);
    expect(response.headers.has("Vary")).toBe(false);
    expect(await response.text()).toBe("<p>hi</p>");
  });

  it("answers the language redirect with no-store and Vary", async () => {
    const { env, seen } = fakeAssets(() => new Response("never"));
    const response = await worker.fetch(
      req("/subasta?x=2", { headers: { "Accept-Language": "en-GB" } }),
      env,
    );
    expect(seen).toHaveLength(0);
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe("/en/subasta?x=2");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(response.headers.get("Vary")).toBe("Accept-Language, Cookie");
  });
});
