// The Worker in front of the static assets of agioah.com. It runs only for the page addresses and for /live/ (run_worker_first in
// wrangler.jsonc): every script, stylesheet, font, icon and /data/ price file is served by the assets without it.
// The decisions are in routing.ts. A Worker module may export only its handler, so this file exports nothing else.
import { routeFor, VARY } from "./routing";
import { serveLive, type EdgeCache, type LiveEnv } from "./live-serve";

interface Env extends LiveEnv {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

/** The edge cache of this zone (caches.default), or null where the runtime has none. */
function edgeCache(): EdgeCache | null {
  return (globalThis as unknown as { caches?: { default?: EdgeCache } }).caches?.default ?? null;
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
  async fetch(
    request: Request,
    env: Env,
    ctx?: { waitUntil(promise: Promise<unknown>): void },
  ): Promise<Response> {
    const route = routeFor(request);
    if (route.kind === "live") return serveLive(request, env, edgeCache(), ctx);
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
