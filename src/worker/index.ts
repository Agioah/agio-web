// The Worker in front of the static assets of agioah.com. It runs only for the page addresses, for /live/ and for the changelog
// (run_worker_first in wrangler.jsonc): every script, stylesheet, font, icon and /data/ price file is served by the assets without it.
// The decisions are in routing.ts. A Worker module may export only its handler, so this file exports nothing else.
import { routeFor, VARY } from "./routing";
import { serveLive, type EdgeCache, type LiveEnv } from "./live-serve";
import { baseFor, createSource, servePage, servePicture, type Source } from "./changelog";

interface Env extends LiveEnv {
  ASSETS: { fetch(request: Request): Promise<Response> };
  /** Local runs only: a http://127.0.0.1 or http://localhost address in place of the addon's branch (changelog.ts ignores others). */
  CHANGELOG_LOCAL_BASE?: string;
}

interface Context {
  waitUntil(promise: Promise<unknown>): void;
}

/** The edge cache of this zone (caches.default), or null where the runtime has none. */
function edgeCache(): EdgeCache | null {
  return (globalThis as unknown as { caches?: { default?: EdgeCache } }).caches?.default ?? null;
}

/** The changelog sources of this isolate, one per base address, so concurrent requests share one download. */
const sources = new Map<string, Source>();

function changelogSource(env: Env): Source {
  const { base, host } = baseFor(env.CHANGELOG_LOCAL_BASE);
  const known = sources.get(base);
  if (known) return known;
  const source = createSource({
    base,
    host,
    fetch: (url, init) => fetch(url, init),
    cache: edgeCache(),
    now: () => Date.now(),
  });
  sources.set(base, source);
  return source;
}

/** The asset response with Vary added: its status, headers and body stay as the assets gave them. */
function withVary(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.append("Vary", VARY);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

const worker = {
  async fetch(request: Request, env: Env, ctx?: Context): Promise<Response> {
    const route = routeFor(request);
    if (route.kind === "live") return serveLive(request, env, edgeCache(), ctx);
    if (route.kind === "changelog")
      return servePage(
        request,
        changelogSource(env),
        (assetRequest) => env.ASSETS.fetch(assetRequest),
        (promise) => ctx?.waitUntil(promise),
      );
    if (route.kind === "media") return servePicture(request, changelogSource(env), (promise) => ctx?.waitUntil(promise));
    if (route.kind === "redirect") {
      return new Response(null, {
        status: route.status,
        headers: { Location: route.location, ...route.headers },
      });
    }
    const response = await env.ASSETS.fetch(request);
    return route.vary ? withVary(response) : response;
  },
};

export default worker;
