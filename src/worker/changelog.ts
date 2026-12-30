// The changelog page and its pictures, served by the Worker. The content is read from the addon's branch (config/changelog.ts):
//   - the page (/changelog) is the built page with its content element filled from the branch: the visitor gets complete HTML
//     on the first request, and the same HTML the build writes from the snapshot (scripts/changelog/render.ts);
//   - a picture (/changelog/media/<version>/<file>.webp) is proxied from the branch, with the checks of its address and its bytes.
// The content is kept in the cache: fresh for five minutes; after that the stored copy is served at once and refreshed in the
// background (waitUntil). A visitor waits for GitHub only on the very first request, and at most the first wait. When the branch
// is missing, slow, not answering, or its data is invalid, the last good copy is served, else the snapshot built into the page
// (the page is then sent as built). Nothing of the visitor is sent to GitHub: the request has a fixed User-Agent and no cookie.
// The decisions and the fetches are in this file, with the runtime passed in (fetch, cache, clock), so the tests run without one.
import { CHANGELOG_LIMITS as L, CHANGELOG_PATH, CHANGELOG_SOURCE, CHANGELOG_TIMING, MEDIA_PATH } from "../config/changelog";
import { buildEntries, type Bundle } from "../scripts/changelog/entries";
import { parseChangelog } from "../scripts/changelog/parse";
import { validatePictureFile, isMediaVersion, type Pictures } from "../scripts/changelog/pictures";
import { fillChangelog, renderChangelog } from "../scripts/changelog/render";
import { comingUpOf, releasesOf, textProblems, type ComingUp } from "../scripts/changelog/validate";
import type { EdgeCache } from "./live-serve";

/** What the Worker needs from its runtime: a fetch, the cache of the zone (or null), and a clock. */
export interface Source {
  base: string;
  host: string;
  fetch: (url: string, init: RequestInit) => Promise<Response>;
  cache: EdgeCache | null;
  now: () => number;
  /** The stored copy when there is no cache: one isolate's memory. */
  memory: Stored | null;
  /** The refresh in progress, so concurrent requests share one download. */
  pending: Promise<Bundle | null> | null;
}

/** The stored copy: when the branch was last checked, and what it held (null: the snapshot, nothing usable on the branch). */
export interface Stored {
  checkedAt: number;
  bundle: Bundle | null;
}

const USER_AGENT = "agio-web-changelog";
const TIMED_OUT = Symbol("timed out");
const MAX_JSON_BYTES = 256 * 1024;
const MAX_RELEASES_BYTES = 64 * 1024;
const MAX_COMING_UP_BYTES = 16 * 1024;
const REV = /^[A-Za-z0-9._-]+$/;
const MEDIA_FILE = /^(\d+\.\d+\.\d+)\/([a-z0-9-]+\.webp)$/;

type Level = "info" | "warn" | "error";

/** One structured log line. It never carries an address of a visitor, a header or a body. */
function log(level: Level, event: string, fields: Record<string, string | number | boolean> = {}): void {
  const line = JSON.stringify({ level, event, component: "changelog", ...fields });
  if (level === "error") console.error(line);
  else console.warn(line);
}

/** The base address for this run: the branch, or a local address when the environment names one (local runs only). */
export function baseFor(local: string | undefined): { base: string; host: string } {
  if (local) {
    try {
      const url = new URL(local);
      if (url.protocol === "http:" && (url.hostname === "127.0.0.1" || url.hostname === "localhost"))
        return { base: local.replace(/\/$/, ""), host: url.host };
    } catch {
      // A value that is not an address is ignored: the branch is read.
    }
  }
  return { base: CHANGELOG_SOURCE.base, host: CHANGELOG_SOURCE.host };
}

/** A source for this runtime. The Worker keeps one per isolate, so the refreshes are shared. */
export function createSource(options: {
  base: string;
  host: string;
  fetch: (url: string, init: RequestInit) => Promise<Response>;
  cache: EdgeCache | null;
  now: () => number;
}): Source {
  return { ...options, memory: null, pending: null };
}

type Part = { state: "ok"; body: string } | { state: "absent" } | { state: "failed"; reason: string };

/** A download of one file of the branch: its body, "absent" for a 404, or the reason it failed. Redirects are not followed. */
async function download(src: Source, url: string, timeoutMs: number, maxBytes: number): Promise<Part> {
  try {
    const response = await src.fetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "text/plain, application/json" },
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (response.status === 404) return { state: "absent" };
    if (response.status !== 200) return { state: "failed", reason: `status ${response.status}` };
    const declared = Number(response.headers.get("content-length") ?? 0);
    if (declared > maxBytes) return { state: "failed", reason: "too large" };
    const body = await response.text();
    if (new TextEncoder().encode(body).length > maxBytes) return { state: "failed", reason: "too large" };
    return { state: "ok", body };
  } catch (error) {
    return { state: "failed", reason: error instanceof Error ? error.name : "error" };
  }
}

/** The JSON of a downloaded file, or null when it is not JSON. */
function jsonOf(body: string): unknown {
  try {
    return JSON.parse(body) as unknown;
  } catch {
    return null;
  }
}

/**
 * One refresh of the content. Each part falls back on its own: the last good copy, then (for the text and the dates) the
 * snapshot, which is the page as built, so the result is null. A version whose file is invalid loses its pictures only.
 */
export async function refresh(src: Source, last: Bundle | null): Promise<Bundle | null> {
  const started = src.now();
  const [textPart, releasePart, comingUpPart] = await Promise.all([
    download(src, `${src.base}/CHANGELOG.md`, CHANGELOG_TIMING.fetchMs, L.textBytes),
    download(src, `${src.base}/releases.json`, CHANGELOG_TIMING.fetchMs, MAX_RELEASES_BYTES),
    download(src, `${src.base}/coming-up.json`, CHANGELOG_TIMING.fetchMs, MAX_COMING_UP_BYTES),
  ]);

  let text: string | null = null;
  if (textPart.state === "ok") {
    const problems = textProblems(textPart.body);
    if (problems.length === 0) text = textPart.body;
    else log("warn", "changelog.text_refused", { problems: problems.length, first: problems[0] ?? "" });
  } else {
    log("warn", "changelog.text_unavailable", { state: textPart.state, reason: textPart.state === "failed" ? textPart.reason : "" });
  }
  if (text === null) {
    if (last) text = last.text;
    else {
      log("warn", "changelog.snapshot_used", { part: "text" });
      return null;
    }
  }

  let releases: Record<string, string> | null = null;
  if (releasePart.state === "ok") {
    const parsed = releasesOf(jsonOf(releasePart.body));
    if (parsed.problems.length) log("warn", "changelog.releases_refused", { problems: parsed.problems.length });
    // A file that is not usable at all keeps the last dates; entries that are wrong alone are left out.
    if (parsed.problems.length === 0 || Object.keys(parsed.dates).length > 0) releases = parsed.dates;
  } else {
    log("warn", "changelog.releases_unavailable", { state: releasePart.state });
  }
  if (releases === null) {
    if (last) releases = last.releases;
    else {
      log("warn", "changelog.snapshot_used", { part: "releases" });
      return null;
    }
  }

  let comingUp: ComingUp | null = null;
  if (comingUpPart.state === "ok") {
    const parsed = comingUpOf(jsonOf(comingUpPart.body));
    if (parsed.problems.length > 0) {
      log("warn", "changelog.coming_up_refused", { problems: parsed.problems.length, first: parsed.problems[0] ?? "" });
    } else if (parsed.comingUp && parsed.comingUp.items.length > 0) {
      comingUp = parsed.comingUp;
    }
  } else if (comingUpPart.state === "failed") {
    log("warn", "changelog.coming_up_unavailable", { state: comingUpPart.state, reason: comingUpPart.reason });
  }

  const versions = parseChangelog(text).versions.map((v) => v.version).filter(isMediaVersion);
  const pictures: Record<string, Pictures> = {};
  await Promise.all(
    versions.map(async (version) => {
      const part = await download(src, `${src.base}/${version}.json`, CHANGELOG_TIMING.fetchMs, MAX_JSON_BYTES);
      if (part.state === "absent") return;
      if (part.state === "failed") {
        log("warn", "changelog.cards_unavailable", { version, reason: part.reason });
        if (last && Object.hasOwn(last.pictures, version)) pictures[version] = last.pictures[version] as Pictures;
        return;
      }
      const data = jsonOf(part.body);
      const problems = validatePictureFile(data, version);
      if (problems.length) {
        log("warn", "changelog.cards_refused", { version, problems: problems.length, first: problems[0] ?? "" });
        return;
      }
      pictures[version] = data as Pictures;
    }),
  );
  log("info", "changelog.refreshed", { versions: versions.length, ms: src.now() - started });
  return { text, releases, pictures, comingUp };
}

/** Reads the stored copy: from the cache of the zone, or from the isolate's memory when there is no cache. */
async function readStored(src: Source, key: Request): Promise<Stored | null> {
  if (!src.cache) return src.memory;
  try {
    const hit = await src.cache.match(key);
    if (!hit) return null;
    const stored = (await hit.json()) as unknown;
    return isStored(stored) ? stored : null;
  } catch (error) {
    log("warn", "changelog.store_read_failed", { name: error instanceof Error ? error.name : "error" });
    return null;
  }
}

function isStored(value: unknown): value is Stored {
  if (typeof value !== "object" || value === null) return false;
  const s = value as Partial<Stored>;
  if (typeof s.checkedAt !== "number" || !Number.isFinite(s.checkedAt)) return false;
  if (s.bundle === null) return true;
  const b = s.bundle as Partial<Bundle> | undefined;
  return (
    typeof b === "object" &&
    b !== null &&
    typeof b.text === "string" &&
    typeof b.releases === "object" &&
    b.releases !== null &&
    typeof b.pictures === "object" &&
    b.pictures !== null &&
    (b.comingUp === undefined ||
      b.comingUp === null ||
      (typeof b.comingUp === "object" && !Array.isArray(b.comingUp)))
  );
}

/** Stores the copy: in the cache of the zone for a week (its freshness is checkedAt), and in the isolate's memory. */
async function writeStored(src: Source, key: Request, stored: Stored): Promise<void> {
  src.memory = stored;
  if (!src.cache) return;
  try {
    await src.cache.put(
      key,
      new Response(JSON.stringify(stored), {
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": `max-age=${CHANGELOG_TIMING.storeSeconds}`,
        },
      }),
    );
  } catch (error) {
    log("warn", "changelog.store_write_failed", { name: error instanceof Error ? error.name : "error" });
  }
}

/** The key of the stored copy: an address of this zone that no route serves. */
const storeKey = (origin: string): Request => new Request(`${origin}/changelog-store/content-v1`);

/** One refresh, stored when it ends. It never rejects: a failure keeps the last good copy. */
async function background(src: Source, key: Request, last: Bundle | null): Promise<Bundle | null> {
  let bundle: Bundle | null = last;
  try {
    bundle = await refresh(src, last);
  } catch (error) {
    log("error", "changelog.refresh_failed", { name: error instanceof Error ? error.name : "error" });
  }
  await writeStored(src, key, { checkedAt: src.now(), bundle });
  return bundle;
}

/** A promise that resolves to TIMED_OUT after `ms`. */
function timeout(ms: number): { promise: Promise<typeof TIMED_OUT>; cancel: () => void } {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const promise = new Promise<typeof TIMED_OUT>((resolve) => {
    timer = setTimeout(() => resolve(TIMED_OUT), ms);
  });
  return { promise, cancel: () => clearTimeout(timer) };
}

/**
 * The content to show now. A stored copy is used at once: fresh as it is, or stale while a refresh runs in the background.
 * Without a stored copy the first request waits for the branch for at most `firstWaitMs`; after that the snapshot is shown,
 * and the download goes on in the background. Null means the snapshot (the page as built).
 */
export async function loadBundle(
  src: Source,
  origin: string,
  waitUntil: (promise: Promise<unknown>) => void,
  firstWaitMs: number = CHANGELOG_TIMING.firstWaitMs,
): Promise<Bundle | null> {
  const key = storeKey(origin);
  const stored = await readStored(src, key);
  if (stored && src.now() - stored.checkedAt < CHANGELOG_TIMING.freshMs) {
    log("info", "changelog.content", { source: "fresh" });
    return stored.bundle;
  }
  if (stored) {
    log("info", "changelog.content", { source: "stale" });
    waitUntil(refreshOnce(src, key, stored.bundle));
    return stored.bundle;
  }
  const pending = refreshOnce(src, key, null);
  waitUntil(pending);
  const wait = timeout(firstWaitMs);
  const winner = await Promise.race([pending, wait.promise]);
  wait.cancel();
  if (winner === TIMED_OUT) {
    log("warn", "changelog.content", { source: "snapshot_while_waiting" });
    return null;
  }
  log("info", "changelog.content", { source: "first" });
  return winner;
}

/** A refresh, shared by the requests that arrive while it runs. */
function refreshOnce(src: Source, key: Request, last: Bundle | null): Promise<Bundle | null> {
  if (!src.pending) {
    src.pending = background(src, key, last).finally(() => {
      src.pending = null;
    });
  }
  return src.pending;
}

/** The shell's status and headers with a body of its own (the length is set by the runtime, the shell's is out of date). */
function withBody(shell: Response, body: string | null): Response {
  const headers = new Headers(shell.headers);
  headers.delete("Content-Length");
  return new Response(body, { status: shell.status, headers });
}

/** Answers /changelog: the built page, with its content from the branch when there is any. */
export async function servePage(
  request: Request,
  src: Source,
  assets: (request: Request) => Promise<Response>,
  waitUntil: (promise: Promise<unknown>) => void,
): Promise<Response> {
  const shell = await assets(new Request(new URL(CHANGELOG_PATH, request.url), { method: "GET" }));
  if (!shell.ok) return shell;
  let bundle: Bundle | null = null;
  try {
    bundle = await loadBundle(src, new URL(request.url).origin, waitUntil);
  } catch (error) {
    log("error", "changelog.load_failed", { name: error instanceof Error ? error.name : "error" });
  }
  if (!bundle) return shell;
  const text = await shell.text();
  let html: string | null = null;
  try {
    html = fillChangelog(text, renderChangelog(buildEntries(bundle), bundle.comingUp));
  } catch (error) {
    log("error", "changelog.render_failed", { name: error instanceof Error ? error.name : "error" });
  }
  if (html === null) {
    log("error", "changelog.slot_missing", {});
    return withBody(shell, text);
  }
  return withBody(shell, request.method === "HEAD" ? null : html);
}

/** The picture of a path of the media folder: its version and its file, or null for any other address. */
export function mediaOf(pathname: string): { version: string; file: string } | null {
  if (!pathname.startsWith(MEDIA_PATH)) return null;
  const match = MEDIA_FILE.exec(pathname.slice(MEDIA_PATH.length));
  return match ? { version: match[1] ?? "", file: match[2] ?? "" } : null;
}

/** Whether the bytes are a WebP file (RIFF container with the WEBP form type). */
export function isWebp(bytes: Uint8Array): boolean {
  if (bytes.length < 12) return false;
  const text = (from: number) => String.fromCharCode(...bytes.subarray(from, from + 4));
  return text(0) === "RIFF" && text(8) === "WEBP";
}

/** The headers of a picture: its type is ours, the browser is told not to sniff it, and it is cached for a year when its address has a revision. */
function pictureHeaders(rev: string | null): Record<string, string> {
  return {
    "Content-Type": "image/webp",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Cache-Control": rev ? "public, max-age=31536000, immutable" : "public, max-age=300, must-revalidate",
  };
}

/** A small answer without a body: never cached. */
const plain = (status: number, extra: Record<string, string> = {}): Response =>
  new Response(null, { status, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...extra } });

/** Answers /changelog/media/<version>/<file>.webp: checks the address and the bytes, then serves the picture from the cache or the branch. */
export async function servePicture(
  request: Request,
  src: Source,
  waitUntil: (promise: Promise<unknown>) => void,
): Promise<Response> {
  const url = new URL(request.url);
  const picture = mediaOf(url.pathname);
  if (!picture) return plain(404);
  if (request.method !== "GET" && request.method !== "HEAD") return plain(405, { Allow: "GET, HEAD" });
  const rev = url.searchParams.get("v");
  if (rev !== null && (rev.length > L.rev || !REV.test(rev))) return plain(400);

  const key = new Request(`${url.origin}${MEDIA_PATH}${picture.version}/${picture.file}${rev ? `?v=${rev}` : ""}`);
  if (src.cache) {
    const hit = await src.cache.match(key).catch(() => undefined);
    if (hit) return request.method === "HEAD" ? new Response(null, { status: 200, headers: hit.headers }) : hit;
  }

  const upstream = `${src.base}/${picture.version}/${picture.file}`;
  let bytes: ArrayBuffer;
  try {
    const response = await src.fetch(upstream, {
      headers: { "User-Agent": USER_AGENT, Accept: "image/webp" },
      redirect: "manual",
      signal: AbortSignal.timeout(CHANGELOG_TIMING.mediaMs),
    });
    if (response.status === 404) return plain(404);
    if (response.status !== 200) {
      log("warn", "changelog.media_unavailable", { status: response.status });
      return plain(502);
    }
    if (Number(response.headers.get("content-length") ?? 0) > L.pictureBytes) return plain(502);
    bytes = await response.arrayBuffer();
  } catch (error) {
    log("warn", "changelog.media_failed", { name: error instanceof Error ? error.name : "error" });
    return plain(502);
  }
  if (bytes.byteLength > L.pictureBytes) return plain(502);
  if (!isWebp(new Uint8Array(bytes))) {
    log("warn", "changelog.media_refused", { reason: "not_webp" });
    return plain(502);
  }

  const answer = new Response(request.method === "HEAD" ? null : bytes, {
    status: 200,
    headers: pictureHeaders(rev),
  });
  if (src.cache) {
    const write = src.cache.put(key, new Response(bytes, { status: 200, headers: pictureHeaders(rev) })).catch(() => {
      log("warn", "changelog.media_store_failed", {});
    });
    waitUntil(write);
  }
  return answer;
}
