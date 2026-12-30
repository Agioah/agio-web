import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { CHANGELOG_SOURCE, CHANGELOG_LIMITS } from "../config/changelog";
import type { EdgeCache } from "./live-serve";
import {
  baseFor,
  createSource,
  isWebp,
  loadBundle,
  mediaOf,
  servePage,
  servePicture,
  type Source,
} from "./changelog";

const BASE = "https://raw.test/changelog";
const ORIGIN = "https://agioah.com";
const STORE = `${ORIGIN}/changelog-store/content-v1`;
const SHELL =
  '<!doctype html><html lang="en"><body><main><changelog-root></changelog-root></main></body></html>';
const WEBP = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 1, 2, 3, 4]);
const TEXT = "# Changelog\n\n## 0.18.1\n\n### Interface\n\n- Shows the new window.\n\n## 0.18.0\n\n- Earlier change.\n";
const RELEASES = JSON.stringify({ "0.18.1": "2026-12-27", "0.18.0": "2026-12-27" });
const COMING_UP = JSON.stringify({
  schema: 1,
  items: [
    { version: "0.19.0", area: "Auction House", text: "A clear message when the game is busy." },
    { version: "0.19.0", area: "Prices", text: "Read prices of other auction addons." },
  ],
});
const card = (version: string, previous: string | null = "0.18.0") =>
  JSON.stringify({
    version,
    previous,
    changes: [
      {
        id: "window",
        title: "Window",
        area: "Interface",
        text: "The window is new.",
        status: "changed",
        before: { src: "window-before.webp", width: 800, height: 600 },
        after: { src: "window-after.webp", width: 800, height: 600 },
      },
    ],
  });

type Reply =
  | string
  | { status: number; body?: string | Uint8Array; headers?: Record<string, string> }
  | "hang"
  | "error";

/** A fake GitHub: each file of the branch answers with its reply; a missing file answers 404. */
function remote(files: Record<string, Reply>) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetch = async (url: string, init: RequestInit): Promise<Response> => {
    calls.push({ url, init });
    const reply: Reply = files[url.slice(BASE.length + 1)] ?? { status: 404 };
    if (reply === "hang") return new Promise<Response>(() => undefined);
    if (reply === "error") throw new TypeError("fetch failed");
    if (typeof reply === "string") return new Response(reply, { status: 200 });
    const body = reply.body instanceof Uint8Array ? new Uint8Array(reply.body) : (reply.body ?? null);
    return new Response(body, { status: reply.status, headers: reply.headers });
  };
  return { fetch, calls };
}

/** A fake Cache API: it keeps the bodies as they were put. */
function memoryCache() {
  const entries = new Map<string, { body: ArrayBuffer; headers: Headers }>();
  const cache: EdgeCache & { entries: typeof entries } = {
    entries,
    async match(request) {
      const hit = entries.get(request.url);
      return hit ? new Response(hit.body, { headers: hit.headers }) : undefined;
    },
    async put(request, response) {
      entries.set(request.url, { body: await response.arrayBuffer(), headers: response.headers });
    },
  };
  return cache;
}

/** A jobs list for waitUntil: the tests wait for the background work they started. */
function jobs() {
  const list: Promise<unknown>[] = [];
  return { list, waitUntil: (promise: Promise<unknown>) => void list.push(promise), done: () => Promise.all(list) };
}

const assets = async () =>
  new Response(SHELL, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": "default-src 'self'",
      "Content-Length": String(SHELL.length),
    },
  });

let clock = 1_000_000;

function makeSource(files: Record<string, Reply>, cache: EdgeCache | null = memoryCache()) {
  const remoteBranch = remote(files);
  const src: Source = createSource({
    base: BASE,
    host: "raw.test",
    fetch: remoteBranch.fetch,
    cache,
    now: () => clock,
  });
  return { src, cache, calls: remoteBranch.calls, files };
}

const pageRequest = (method = "GET") => new Request(`${ORIGIN}/changelog`, { method });

beforeEach(() => {
  clock = 1_000_000;
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("the base address", () => {
  it("is the branch unless a local address is given", () => {
    expect(baseFor(undefined)).toEqual({ base: CHANGELOG_SOURCE.base, host: CHANGELOG_SOURCE.host });
    expect(baseFor("https://evil.example")).toEqual({ base: CHANGELOG_SOURCE.base, host: CHANGELOG_SOURCE.host });
    expect(baseFor("http://10.0.0.1:4555")).toEqual({ base: CHANGELOG_SOURCE.base, host: CHANGELOG_SOURCE.host });
  });

  it("accepts a local address for local runs, without its trailing slash", () => {
    expect(baseFor("http://127.0.0.1:4555/")).toEqual({ base: "http://127.0.0.1:4555", host: "127.0.0.1:4555" });
    expect(baseFor("http://localhost:9/changelog")).toEqual({ base: "http://localhost:9/changelog", host: "localhost:9" });
  });
});

describe("the content from the branch", () => {
  const files = (extra: Record<string, Reply> = {}): Record<string, Reply> => ({
    "CHANGELOG.md": TEXT,
    "releases.json": RELEASES,
    "0.18.1.json": card("0.18.1"),
    ...extra,
  });

  it("serves a first request filled in from the branch, with the pictures on the media folder", async () => {
    const { src } = makeSource(files());
    const j = jobs();
    const response = await servePage(pageRequest(), src, assets, j.waitUntil);
    expect(response.status).toBe(200);
    const html = await response.text();
    expect(html).toContain('id="v0-18-1"');
    expect(html).toContain("Shows the new window.");
    expect(html).toContain('src="/changelog/media/0.18.1/window-after.webp"');
    expect(html).not.toContain("<changelog-root></changelog-root>");
    expect(response.headers.get("Content-Length")).toBeNull();
    expect(response.headers.get("Content-Security-Policy")).toBe("default-src 'self'");
    await j.done();
  });

  it("serves a fresh copy without downloading again", async () => {
    const { src, calls } = makeSource(files());
    const j = jobs();
    await servePage(pageRequest(), src, assets, j.waitUntil);
    await j.done();
    const downloads = calls.length;
    clock += 60_000;
    const second = jobs();
    const response = await servePage(pageRequest(), src, assets, second.waitUntil);
    expect(response.status).toBe(200);
    expect(calls.length).toBe(downloads);
    expect(second.list).toHaveLength(0);
  });

  it("serves a stale copy at once and refreshes it in the background", async () => {
    const remoteFiles = files();
    const { src, cache } = makeSource(remoteFiles);
    const first = jobs();
    await servePage(pageRequest(), src, assets, first.waitUntil);
    await first.done();

    remoteFiles["releases.json"] = JSON.stringify({ "0.18.1": "2026-12-28", "0.18.0": "2026-12-28" });
    clock += 6 * 60_000;
    const stale = jobs();
    const old = await servePage(pageRequest(), src, assets, stale.waitUntil);
    expect(await old.text()).toContain("December 27, 2026");
    expect(stale.list).toHaveLength(1);
    await stale.done();

    const stored = JSON.parse(await (await cache!.match(new Request(STORE)))!.text()) as { checkedAt: number; bundle: { releases: Record<string, string> } };
    expect(stored.checkedAt).toBe(clock);
    expect(stored.bundle.releases["0.18.1"]).toBe("2026-12-28");

    const next = jobs();
    const fresh = await servePage(pageRequest(), src, assets, next.waitUntil);
    expect(await fresh.text()).toContain("December 28, 2026");
  });

  it("waits for GitHub at most the first wait, then gives no content (the snapshot) while the download goes on", async () => {
    const { src } = makeSource({ "CHANGELOG.md": "hang" });
    const j = jobs();
    const bundle = await loadBundle(src, ORIGIN, j.waitUntil, 10);
    expect(bundle).toBeNull();
    expect(j.list).toHaveLength(1);
  });

  it("shows the snapshot when the branch has no text and no copy was stored", async () => {
    const { src } = makeSource({});
    const j = jobs();
    const response = await servePage(pageRequest(), src, assets, j.waitUntil);
    expect(await response.text()).toBe(SHELL);
    await j.done();
  });

  it("keeps the last good copy when a download fails later", async () => {
    const remoteFiles = files();
    const { src, cache } = makeSource(remoteFiles);
    const first = jobs();
    await servePage(pageRequest(), src, assets, first.waitUntil);
    await first.done();

    remoteFiles["CHANGELOG.md"] = { status: 500 };
    remoteFiles["releases.json"] = "error";
    clock += 6 * 60_000;
    const j = jobs();
    await servePage(pageRequest(), src, assets, j.waitUntil);
    await j.done();
    const stored = JSON.parse(await (await cache!.match(new Request(STORE)))!.text()) as { bundle: { text: string; releases: Record<string, string> } };
    expect(stored.bundle.text).toBe(TEXT);
    expect(stored.bundle.releases["0.18.1"]).toBe("2026-12-27");
  });

  it("keeps the last dates when releases.json is not usable at all", async () => {
    const remoteFiles = files();
    const { src, cache } = makeSource(remoteFiles);
    const first = jobs();
    await servePage(pageRequest(), src, assets, first.waitUntil);
    await first.done();

    remoteFiles["releases.json"] = "[1, 2, 3]";
    clock += 6 * 60_000;
    const j = jobs();
    await servePage(pageRequest(), src, assets, j.waitUntil);
    await j.done();
    const stored = JSON.parse(await (await cache!.match(new Request(STORE)))!.text()) as { bundle: { releases: Record<string, string> } };
    expect(stored.bundle.releases).toEqual({ "0.18.1": "2026-12-27", "0.18.0": "2026-12-27" });
  });

  it("refuses a text over the size limit and keeps the snapshot", async () => {
    const { src } = makeSource({ "CHANGELOG.md": TEXT + "x".repeat(CHANGELOG_LIMITS.textBytes), "releases.json": RELEASES });
    const j = jobs();
    expect(await loadBundle(src, ORIGIN, j.waitUntil)).toBeNull();
    await j.done();
  });

  it("drops only the pictures of a version whose file is invalid", async () => {
    const twoVersions = `${TEXT}`;
    const { src } = makeSource(
      files({
        "CHANGELOG.md": twoVersions,
        "0.18.1.json": card("0.9.9"),
        "0.18.0.json": card("0.18.0", null),
      }),
    );
    const j = jobs();
    const bundle = await loadBundle(src, ORIGIN, j.waitUntil);
    expect(bundle?.text).toBe(twoVersions);
    expect(bundle?.pictures["0.18.1"]).toBeUndefined();
    expect(bundle?.pictures["0.18.0"]?.version).toBe("0.18.0");
    await j.done();
  });

  it("gives a version without a card file no pictures, and a card file that is not JSON none either", async () => {
    const { src } = makeSource(files({ "0.18.1.json": "<html>not json</html>" }));
    const j = jobs();
    const bundle = await loadBundle(src, ORIGIN, j.waitUntil);
    expect(bundle?.pictures).toEqual({});
    await j.done();
  });

  it("shows hostile text as text: nothing of it becomes markup", async () => {
    const hostile = "# Changelog\n\n## 0.18.1\n\n- <script>alert(1)</script> \"quoted\" & <img src=x onerror=alert(1)>\n";
    const { src } = makeSource(files({ "CHANGELOG.md": hostile }));
    const j = jobs();
    const response = await servePage(pageRequest(), src, assets, j.waitUntil);
    const html = await response.text();
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).not.toContain("<script>alert");
    expect(html).not.toContain("<img src=x");
    await j.done();
  });

  it("sends GitHub no visitor data: only a generic User-Agent and Accept, with redirects not followed", async () => {
    const { src, calls } = makeSource(files());
    const j = jobs();
    await servePage(pageRequest(), src, assets, j.waitUntil);
    await j.done();
    expect(calls.length).toBeGreaterThan(0);
    for (const { init } of calls) {
      expect(Object.keys(init.headers as Record<string, string>).sort()).toEqual(["Accept", "User-Agent"]);
      expect(init.redirect).toBe("manual");
      expect(init.signal).toBeDefined();
    }
  });

  it("answers the page when the cache cannot store the copy", async () => {
    const broken: EdgeCache = {
      match: async () => undefined,
      put: async () => {
        throw new Error("cache full");
      },
    };
    const { src } = makeSource(files(), broken);
    const j = jobs();
    const response = await servePage(pageRequest(), src, assets, j.waitUntil);
    expect(response.status).toBe(200);
    expect(await response.text()).toContain("Shows the new window.");
    await j.done();
  });

  it("keeps the copy in memory when the runtime has no cache", async () => {
    const { src, calls } = makeSource(files(), null);
    const j = jobs();
    await servePage(pageRequest(), src, assets, j.waitUntil);
    await j.done();
    const downloads = calls.length;
    const second = jobs();
    await servePage(pageRequest(), src, assets, second.waitUntil);
    expect(calls.length).toBe(downloads);
  });

  it("ignores a stored copy that is not valid and downloads again", async () => {
    const { src, cache, calls } = makeSource(files());
    await cache!.put(new Request(STORE), new Response("{not json"));
    const j = jobs();
    await loadBundle(src, ORIGIN, j.waitUntil);
    await j.done();
    expect(calls.length).toBeGreaterThan(0);
  });

  it("answers a HEAD request of the page with no body", async () => {
    const { src } = makeSource(files());
    const j = jobs();
    const response = await servePage(pageRequest("HEAD"), src, assets, j.waitUntil);
    expect(response.status).toBe(200);
    expect(response.body).toBeNull();
    await j.done();
  });

  it("renders coming-up.json as an open Upcoming box and index entry above the versions, also from cache", async () => {
    const { src, calls } = makeSource(files({ "coming-up.json": COMING_UP }));
    const first = jobs();
    const response = await servePage(pageRequest(), src, assets, first.waitUntil);
    const html = await response.text();
    expect(html).toContain('id="upcoming-0-19-0"');
    expect(html).toContain("Coming up in 0.19.0");
    expect(html).toContain("Subject to change");
    expect(html).toContain("A clear message when the game is busy.");
    expect(html).toContain('<li><a href="#upcoming-0-19-0"><span>0.19.0</span> <span class="cl-upcoming">Upcoming</span></a></li>');
    expect(html).not.toContain("<details");
    expect(html.indexOf('id="upcoming-0-19-0"')).toBeLessThan(html.indexOf('id="v0-18-1"'));
    await first.done();

    const downloads = calls.length;
    clock += 60_000;
    const cached = jobs();
    const second = await servePage(pageRequest(), src, assets, cached.waitUntil);
    const cachedHtml = await second.text();
    expect(calls.length).toBe(downloads);
    expect(cachedHtml).toContain('id="upcoming-0-19-0"');
    expect(cachedHtml).toContain("Coming up in 0.19.0");
  });

  it("hides the Coming up section when coming-up.json is missing, leaving the rest unchanged", async () => {
    const { src } = makeSource(files());
    const j = jobs();
    const response = await servePage(pageRequest(), src, assets, j.waitUntil);
    const html = await response.text();
    expect(html).not.toContain("Coming up");
    expect(html).toContain('id="v0-18-1"');
    await j.done();
  });

  it("hides the Coming up section and logs when coming-up.json has a bad shape or too many/long items", async () => {
    const badCases = [
      "<html>not json</html>",
      JSON.stringify({ schema: 2, items: [] }),
      JSON.stringify({
        schema: 1,
        items: Array.from({ length: CHANGELOG_LIMITS.comingUpItems + 1 }, () => ({
          version: "0.19.0",
          area: "Auction House",
          text: "Item.",
        })),
      }),
      JSON.stringify({
        schema: 1,
        items: [
          { version: "0.19.0", area: "Good", text: "Good." },
          { version: "0.19.0", area: "a".repeat(CHANGELOG_LIMITS.comingUpArea + 1), text: "Too long." },
        ],
      }),
    ];
    for (const bad of badCases) {
      const { src } = makeSource(files({ "coming-up.json": bad }));
      const j = jobs();
      const response = await servePage(pageRequest(), src, assets, j.waitUntil);
      const html = await response.text();
      expect(html).not.toContain("Coming up");
      expect(html).toContain('id="v0-18-1"');
      await j.done();
    }
    expect(console.warn).toHaveBeenCalled();
  });

  it("shows markup inside coming-up.json as escaped text", async () => {
    const hostile = JSON.stringify({
      schema: 1,
      items: [{ version: "0.19.0", area: "<b>AH</b>", text: "<script>alert(1)</script> item" }],
    });
    const { src } = makeSource(files({ "coming-up.json": hostile }));
    const j = jobs();
    const response = await servePage(pageRequest(), src, assets, j.waitUntil);
    const html = await response.text();
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt; item");
    expect(html).toContain("&lt;b&gt;AH&lt;/b&gt;");
    expect(html).not.toContain("<script>alert");
    await j.done();
  });
});

describe("the pictures", () => {
  const picture = async (path: string, init: RequestInit = {}, files: Record<string, Reply> = {}) => {
    const remoteBranch = remote({
      "0.18.1/window-after.webp": { status: 200, body: WEBP, headers: { "Content-Type": "image/png" } },
      ...files,
    });
    const cache = memoryCache();
    const src = createSource({ base: BASE, host: "raw.test", fetch: remoteBranch.fetch, cache, now: () => clock });
    const j = jobs();
    const response = await servePicture(new Request(`${ORIGIN}${path}`, init), src, j.waitUntil);
    return { response, calls: remoteBranch.calls, cache, j };
  };

  it("serves a picture as WebP with our headers, cached for a year when its address has a revision", async () => {
    const { response, calls, j } = await picture("/changelog/media/0.18.1/window-after.webp?v=r1");
    await j.done();
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("image/webp");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(response.headers.get("Content-Security-Policy")).toBe("default-src 'none'; sandbox");
    expect(response.headers.get("Cache-Control")).toBe("public, max-age=31536000, immutable");
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(WEBP);
    expect(calls[0]?.url).toBe(`${BASE}/0.18.1/window-after.webp`);
    expect(calls[0]?.init.redirect).toBe("manual");
  });

  it("caches a picture without a revision for five minutes only", async () => {
    const { response, j } = await picture("/changelog/media/0.18.1/window-after.webp");
    await j.done();
    expect(response.headers.get("Cache-Control")).toBe("public, max-age=300, must-revalidate");
  });

  it("serves the second request from the cache", async () => {
    const remoteBranch = remote({ "0.18.1/window-after.webp": { status: 200, body: WEBP } });
    const cache = memoryCache();
    const src = createSource({ base: BASE, host: "raw.test", fetch: remoteBranch.fetch, cache, now: () => clock });
    const first = jobs();
    await servePicture(new Request(`${ORIGIN}/changelog/media/0.18.1/window-after.webp?v=r1`), src, first.waitUntil);
    await first.done();
    const second = jobs();
    const response = await servePicture(new Request(`${ORIGIN}/changelog/media/0.18.1/window-after.webp?v=r1`), src, second.waitUntil);
    expect(response.status).toBe(200);
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(WEBP);
    expect(remoteBranch.calls).toHaveLength(1);
  });

  it("answers HEAD with the headers and no body", async () => {
    const { response, j } = await picture("/changelog/media/0.18.1/window-after.webp", { method: "HEAD" });
    await j.done();
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("image/webp");
    expect(response.body).toBeNull();
  });

  it("answers other methods with 405 and never fetches", async () => {
    const { response, calls } = await picture("/changelog/media/0.18.1/window-after.webp", { method: "POST" });
    expect(response.status).toBe(405);
    expect(response.headers.get("Allow")).toBe("GET, HEAD");
    expect(calls).toHaveLength(0);
  });

  it.each([
    "/changelog/media/0.18.1/..%2Fsecret.webp",
    "/changelog/media/0.18.1/%2e%2e%2fsecret.webp",
    "/changelog/media/0.18.1/Window.webp",
    "/changelog/media/0.18.1/window.png",
    "/changelog/media/0.18.1/a/b.webp",
    "/changelog/media/0.18.1/window.webp/",
    "/changelog/media/latest/window.webp",
    "/changelog/media/0.18.1/",
  ])("answers 404 without fetching for %s", async (path) => {
    const { response, calls } = await picture(path);
    expect(response.status).toBe(404);
    expect(calls).toHaveLength(0);
  });

  it("refuses a revision with unsafe characters", async () => {
    const long = "a".repeat(CHANGELOG_LIMITS.rev + 1);
    for (const v of ["../x", "a b", long]) {
      const { response, calls } = await picture(`/changelog/media/0.18.1/window-after.webp?v=${encodeURIComponent(v)}`);
      expect(response.status).toBe(400);
      expect(calls).toHaveLength(0);
    }
  });

  it("does not follow a redirect to another host", async () => {
    const { response, calls } = await picture("/changelog/media/0.18.1/window-after.webp", {}, {
      "0.18.1/window-after.webp": { status: 302, headers: { Location: "https://evil.example/x.webp" } },
    });
    expect(response.status).toBe(502);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.init.redirect).toBe("manual");
  });

  it("answers 404 with no store for a picture that the branch does not have, and does not cache it", async () => {
    const { response, cache, j } = await picture("/changelog/media/0.18.2/window-after.webp", {}, {});
    await j.done();
    expect(response.status).toBe(404);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(cache.entries.size).toBe(0);
  });

  it("answers 502 with no store when the branch fails, and does not cache it", async () => {
    const { response, cache, j } = await picture("/changelog/media/0.18.1/window-after.webp", {}, {
      "0.18.1/window-after.webp": "error",
    });
    await j.done();
    expect(response.status).toBe(502);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(cache.entries.size).toBe(0);
  });

  it("refuses bytes that are not WebP", async () => {
    const { response } = await picture("/changelog/media/0.18.1/window-after.webp", {}, {
      "0.18.1/window-after.webp": { status: 200, body: "<svg></svg>" },
    });
    expect(response.status).toBe(502);
  });

  it("refuses a picture over the size limit, declared or not", async () => {
    const big = new Uint8Array(CHANGELOG_LIMITS.pictureBytes + 1);
    big.set(WEBP.subarray(0, 12));
    const declared = await picture("/changelog/media/0.18.1/window-after.webp", {}, {
      "0.18.1/window-after.webp": { status: 200, body: big, headers: { "Content-Length": String(big.length) } },
    });
    expect(declared.response.status).toBe(502);
    const undeclared = await picture("/changelog/media/0.18.1/window-after.webp", {}, {
      "0.18.1/window-after.webp": { status: 200, body: big },
    });
    expect(undeclared.response.status).toBe(502);
  });

  it("names the address of its picture by version and file only", () => {
    expect(mediaOf("/changelog/media/0.18.1/window-after.webp")).toEqual({ version: "0.18.1", file: "window-after.webp" });
    expect(mediaOf("/changelog/media/0.18.1/../window.webp")).toBeNull();
    expect(mediaOf("/changelog/other/0.18.1/window.webp")).toBeNull();
  });

  it("recognises WebP bytes by their RIFF container and form type", () => {
    expect(isWebp(WEBP)).toBe(true);
    expect(isWebp(new TextEncoder().encode("RIFF\0\0\0\0WAVE"))).toBe(false);
    expect(isWebp(new Uint8Array(4))).toBe(false);
  });
});
