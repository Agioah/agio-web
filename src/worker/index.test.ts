import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import worker from "./index";
import {
  CHANGELOG_ROUTES,
  ENGLISH_PAGES,
  LEGACY_REDIRECTS,
  languageFromAcceptLanguage,
  languageFromCookie,
  routeFor,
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
    const route = routeFor(req("/lists?x=1&y=2", {}, "www.agioah.com"));
    expect(route).toEqual({
      kind: "redirect",
      status: 301,
      location: `${SITE}/lists?x=1&y=2`,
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

  it("moves a Spanish address too, and POST as well", () => {
    expect(routeFor(req("/es/report", {}, "www.agioah.com"))).toMatchObject({
      status: 301,
      location: `${SITE}/es/report`,
    });
    expect(
      routeFor(req("/", { method: "POST" }, "www.agioah.com")),
    ).toMatchObject({ status: 301, location: `${SITE}/` });
  });
});

describe("legacy redirects", () => {
  it.each(Object.entries(LEGACY_REDIRECTS))(
    "permanently redirects %s to %s while preserving query string",
    async (legacy, canonical) => {
      const route = routeFor(req(`${legacy}?foo=1&bar=2`));
      expect(route).toEqual({
        kind: "redirect",
        status: 301,
        location: `${canonical}?foo=1&bar=2`,
        headers: {},
      });
      const { env, seen } = fakeAssets(() => new Response("never"));
      const response = await worker.fetch(req(`${legacy}?foo=1`), env);
      expect(response.status).toBe(301);
      expect(response.headers.get("Location")).toBe(`${canonical}?foo=1`);
      expect(seen).toHaveLength(0);
    },
  );
});

describe("language from the cookie", () => {
  it("reads es and en", () => {
    expect(languageFromCookie("agio_lang=es")).toBe("es");
    expect(languageFromCookie("agio_lang=en")).toBe("en");
  });

  it("finds the cookie among others", () => {
    expect(languageFromCookie("theme=dark; agio_lang=en; x=1")).toBe("en");
  });

  it("reads a translated language", () => {
    expect(languageFromCookie("agio_lang=de")).toBe("de");
    expect(languageFromCookie("x=1; agio_lang=zh-tw")).toBe("zh-tw");
  });

  it("returns null for an unknown value, an absent cookie or no header", () => {
    expect(languageFromCookie("agio_lang=ja")).toBeNull();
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
    ["fr-FR,fr;q=0.9,es;q=0.5", "fr"],
    ["ko-KR,ko;q=0.9,es;q=0.5", "ko"],
    ["de", "de"],
    ["fr", "fr"],
    ["pt-PT", "pt"],
    ["pt-BR;q=0.9, en;q=0.5", "pt"],
    ["zh-TW", "zh-tw"],
    ["zh-HK", "zh-tw"],
    ["zh-Hant", "zh-tw"],
    ["zh-CN", "zh-cn"],
    ["zh", "zh-cn"],
    ["ja", "en"],
    ["ja, de;q=0.5", "en"],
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

describe("routing of the English root pages", () => {
  it("lists the English root addresses", () => {
    expect([...ENGLISH_PAGES]).toEqual([
      "/",
      "/lists",
      "/auction",
      "/skins",
      "/prices",
      "/account",
      "/privacy",
      "/report",
    ]);
  });

  it("sends each English root page to its address in the preferred language", () => {
    const toSpanish = ENGLISH_PAGES.map(
      (path) =>
        routeFor(req(path, { headers: { "Accept-Language": "es" } })),
    );
    expect(toSpanish.map((r) => (r.kind === "redirect" ? r.location : null)))
      .toEqual([
        "/es",
        "/es/listas",
        "/es/subasta",
        "/es/skins",
        "/es/precios",
        "/es/cuenta",
        "/es/privacidad",
        "/es/report",
      ]);
  });

  it("sends a translated language to its own address, with the English slugs", () => {
    expect(
      routeFor(req("/", { headers: { "Accept-Language": "fr" } })),
    ).toMatchObject({ kind: "redirect", status: 302, location: "/fr" });
    expect(
      routeFor(req("/lists", { headers: { "Accept-Language": "de" } })),
    ).toMatchObject({ kind: "redirect", location: "/de/lists" });
    expect(
      routeFor(req("/prices", { headers: { "Accept-Language": "pt-PT" } })),
    ).toMatchObject({ kind: "redirect", location: "/pt/prices" });
    expect(
      routeFor(req("/", { headers: { "Accept-Language": "zh-HK" } })),
    ).toMatchObject({ kind: "redirect", location: "/zh-tw" });
    expect(
      routeFor(req("/", { headers: { "Accept-Language": "zh" } })),
    ).toMatchObject({ kind: "redirect", location: "/zh-cn" });
  });

  it("sends a German cookie to the German address", () => {
    expect(
      routeFor(req("/lists", { headers: { Cookie: "agio_lang=de" } })),
    ).toMatchObject({ kind: "redirect", location: "/de/lists" });
  });

  it("sends a Japanese preference to English, so no redirect", () => {
    expect(
      routeFor(req("/lists", { headers: { "Accept-Language": "ja" } })),
    ).toEqual({ kind: "asset", vary: true });
  });

  it("sends a Spanish Accept-Language to the Spanish address", () => {
    expect(
      routeFor(req("/", { headers: { "Accept-Language": "es-MX" } })),
    ).toEqual({
      kind: "redirect",
      status: 302,
      location: "/es",
      headers: { "Cache-Control": "no-store", Vary: "Accept-Language, Cookie" },
    });
  });

  it("keeps the query on the language redirect", () => {
    expect(
      routeFor(
        req("/lists?sort=price&x=1", {
          headers: { "Accept-Language": "es" },
        }),
      ),
    ).toMatchObject({
      kind: "redirect",
      location: "/es/listas?sort=price&x=1",
    });
  });

  it("does not redirect an English preference", () => {
    expect(
      routeFor(req("/auction", { headers: { "Accept-Language": "en-US" } })),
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
          headers: { Cookie: "agio_lang=en", "Accept-Language": "es-ES" },
        }),
      ),
    ).toEqual({ kind: "asset", vary: true });
    expect(
      routeFor(
        req("/", {
          headers: { Cookie: "agio_lang=es", "Accept-Language": "en-US" },
        }),
      ),
    ).toMatchObject({ kind: "redirect", location: "/es" });
  });

  it("falls back to the header when the cookie value is unknown", () => {
    expect(
      routeFor(
        req("/", {
          headers: { Cookie: "agio_lang=ja", "Accept-Language": "es" },
        }),
      ),
    ).toMatchObject({ kind: "redirect", location: "/es" });
    expect(
      routeFor(
        req("/", {
          headers: { Cookie: "agio_lang=ja", "Accept-Language": "en" },
        }),
      ),
    ).toEqual({ kind: "asset", vary: true });
  });

  it("redirects a cookie es on a page with no header", () => {
    expect(
      routeFor(req("/report", { headers: { Cookie: "agio_lang=es" } })),
    ).toMatchObject({ kind: "redirect", location: "/es/report" });
  });

  it("redirects HEAD as it redirects GET", () => {
    expect(
      routeFor(
        req("/", { method: "HEAD", headers: { "Accept-Language": "es" } }),
      ),
    ).toMatchObject({ kind: "redirect", status: 302 });
  });

  it("never redirects a POST", () => {
    expect(
      routeFor(
        req("/", { method: "POST", headers: { "Accept-Language": "es" } }),
      ),
    ).toEqual({ kind: "asset", vary: true });
  });

  it("never redirects a Spanish address, whatever the preference", () => {
    for (const path of [
      "/es",
      "/es/listas",
      "/es/subasta",
      "/es/skins",
      "/es/precios",
      "/es/cuenta",
      "/es/privacidad",
      "/es/report",
    ]) {
      expect(
        routeFor(
          req(path, {
            headers: { Cookie: "agio_lang=en", "Accept-Language": "en" },
          }),
        ),
      ).toEqual({ kind: "asset", vary: false });
    }
  });

  it("leaves every other address to the assets, without Vary", () => {
    expect(
      routeFor(
        req("/fonts/inter.woff2", { headers: { "Accept-Language": "es" } }),
      ),
    ).toEqual({ kind: "asset", vary: false });
  });
});

describe("fetch", () => {
  it("adds Vary to an English root page and keeps the asset's status, headers and body", async () => {
    const { env, seen } = fakeAssets(
      () =>
        new Response("<!doctype html><p>hello</p>", {
          status: 200,
          headers: {
            "Content-Type": "text/html; charset=utf-8",
            "Cache-Control": "public, max-age=0, must-revalidate, no-transform",
            "Content-Security-Policy": "default-src 'self'",
          },
        }),
    );
    const response = await worker.fetch(req("/lists"), env);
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
    expect(await response.text()).toBe("<!doctype html><p>hello</p>");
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

  it("passes a Spanish page through without Vary", async () => {
    const { env } = fakeAssets(
      () =>
        new Response("<p>hola</p>", { headers: { "Content-Type": "text/html" } }),
    );
    const response = await worker.fetch(
      req("/es/listas", { headers: { "Accept-Language": "en" } }),
      env,
    );
    expect(response.status).toBe(200);
    expect(response.headers.has("Vary")).toBe(false);
    expect(await response.text()).toBe("<p>hola</p>");
  });

  it("answers the language redirect with no-store and Vary", async () => {
    const { env, seen } = fakeAssets(() => new Response("never"));
    const response = await worker.fetch(
      req("/auction?x=2", { headers: { "Accept-Language": "es-MX" } }),
      env,
    );
    expect(seen).toHaveLength(0);
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe("/es/subasta?x=2");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(response.headers.get("Vary")).toBe("Accept-Language, Cookie");
  });
});

describe("the changelog page", () => {
  it("is never redirected for a visitor who wants another language", () => {
    const cases: Record<string, string>[] = [
      { "Accept-Language": "es-ES" },
      { Cookie: "agio_lang=es" },
      { "Accept-Language": "de", Cookie: "agio_lang=fr" },
    ];
    for (const headers of cases) {
      expect(routeFor(req("/changelog", { headers }))).toEqual({ kind: "changelog" });
    }
  });

  it("is not an English root page, so it is never sent to a language", () => {
    expect(ENGLISH_PAGES).not.toContain("/changelog");
  });

  it("answers any other method on the page from the assets, unchanged", () => {
    expect(routeFor(req("/changelog", { method: "POST" }))).toEqual({ kind: "asset", vary: false });
  });

  it("sends the pictures of the changelog to the media handler, whatever the method", () => {
    expect(routeFor(req("/changelog/media/0.18.1/window-after.webp"))).toEqual({ kind: "media" });
    expect(routeFor(req("/changelog/media/0.18.1/window.webp", { method: "POST" }))).toEqual({ kind: "media" });
  });

  it("gives the content of the page from the branch, with the built page as the shell", async () => {
    const { env } = fakeAssets(() => new Response("<html><changelog-root></changelog-root></html>"));
    const response = await worker.fetch(req("/changelog"), env);
    expect(response.status).toBe(200);
    expect(await response.text()).toContain("<changelog-root>");
  });
});

describe("wrangler.jsonc runs the Worker for the same addresses as routing.ts", () => {
  const config = JSON.parse(
    readFileSync(new URL("../../wrangler.jsonc", import.meta.url), "utf8").replace(/^\s*\/\/.*$/gm, ""),
  ) as { assets: { run_worker_first: string[] } };
  const listed = [...config.assets.run_worker_first].sort();
  const expected = [...ENGLISH_PAGES, ...Object.keys(LEGACY_REDIRECTS), "/live/*", ...CHANGELOG_ROUTES].sort();

  it("lists exactly the English pages, the legacy redirects, /live/* and the changelog", () => {
    expect(listed).toEqual(expected);
  });
});
