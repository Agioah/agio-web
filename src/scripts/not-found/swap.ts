// The English 404 page for a visitor who wants Spanish (see language.ts): its header, main and footer are replaced by the
// Spanish 404 page's (/es/404, same origin, not a Worker run), and its title, description and html lang follow. The address
// bar keeps the address the visitor typed, and the status stays 404. While the Spanish page loads, the English one is hidden
// (class nf-wait, see not-found.css), so it does not flash. Without a Spanish page, or on any failure, the English page stays.
import { wantsSpanish } from "./language";

/** The Spanish 404 page: the nearest one up the path for every address under /es (Cloudflare not_found_handling). */
export const SPANISH_NOT_FOUND = "/es/404";
/** How long the English page stays hidden before it is shown again. */
const WAIT_MS = 4000;
const WAITING = "nf-wait";
const PARTS = ["header", "main", "footer"] as const;

/** Shows the Spanish 404 page in place of the English one when the visitor wants Spanish. Returns true when it did. */
export async function showSpanishNotFound(): Promise<boolean> {
  if (!wantsSpanish(document.cookie, navigator.language)) return false;
  const root = document.documentElement;
  root.classList.add(WAITING);
  try {
    const response = await fetch(SPANISH_NOT_FOUND, {
      signal: AbortSignal.timeout(WAIT_MS),
    });
    const incoming = new DOMParser().parseFromString(
      await response.text(),
      "text/html",
    );
    if (incoming.documentElement.lang !== "es")
      throw new Error("the page at /es/404 is not in Spanish");
    const pairs = PARTS.map((part) => ({
      now: document.querySelector(part),
      next: incoming.querySelector(part),
    }));
    if (pairs.some(({ now, next }) => !now || !next))
      throw new Error("a part of the page is missing");
    for (const { now, next } of pairs)
      now?.replaceWith(document.importNode(next as Element, true));
    document.title = incoming.title;
    document
      .querySelector('meta[name="description"]')
      ?.setAttribute(
        "content",
        incoming
          .querySelector('meta[name="description"]')
          ?.getAttribute("content") ?? "",
      );
    root.lang = "es";
    return true;
  } catch (error) {
    console.warn("agio: Spanish 404 page not shown, the English one stays", {
      name: error instanceof Error ? error.name : undefined,
    });
    return false;
  } finally {
    root.classList.remove(WAITING);
  }
}
