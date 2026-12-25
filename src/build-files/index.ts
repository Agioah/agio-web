// The Worker `agio-site-files`: gives a build on GitHub the price files and the icon sheets that are already online.
// Cloudflare's bot protection refuses GitHub's servers on agioah.com and vault.agioah.com, so the build cannot download
// them there. This Worker asks those two Workers through service bindings, which do not pass that filter. It only reads,
// only the paths of access.ts, and only for a request with the key.
import { isAllowed, sourceOf } from "./access";

interface Service {
  fetch(request: Request): Promise<Response>;
}

interface Env {
  SITE: Service;
  VAULT: Service;
  BUILD_FILES_KEY?: string;
}

const ORIGIN = { site: "https://agioah.com", vault: "https://vault.agioah.com" } as const;

const refuse = (status: number): Response => new Response(null, { status, headers: { "Cache-Control": "no-store" } });

const worker = {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (!(await isAllowed(request.headers.get("Authorization"), env.BUILD_FILES_KEY))) return refuse(401);
    if (request.method !== "GET") return refuse(405);
    const { pathname } = new URL(request.url);
    const source = sourceOf(pathname);
    if (!source) return refuse(404);
    // The address of the caller goes along, for the rate limit of the icon sheets. The key does not.
    const headers = { "CF-Connecting-IP": request.headers.get("CF-Connecting-IP") ?? "" };
    const service = source === "site" ? env.SITE : env.VAULT;
    const response = await service.fetch(new Request(ORIGIN[source] + pathname, { headers }));
    return new Response(response.body, {
      status: response.status,
      headers: {
        "Content-Type": response.headers.get("Content-Type") ?? "application/octet-stream",
        "Cache-Control": "no-store",
      },
    });
  },
};

export default worker;
