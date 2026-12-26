// The English 404 page for a visitor who wants another language (see language.ts): its header, main and footer are replaced by
// the ones of that language's 404 page (/de/404, same origin, not a Worker run), and its title, description and html lang follow. The address
// bar keeps the address the visitor typed, and the status stays 404. While that page loads, the English one is hidden
// (class nf-wait, see not-found.css), so it does not flash. Without that page, or on any failure, the English page stays.
import { LANGUAGE } from "@/config/paths";
import { partsOf, swapParts } from "@/scripts/lib/page-parts";
import { wantedOnNotFound } from "./language";

/** How long the English page stays hidden before it is shown again. */
const WAIT_MS = 4000;
const WAITING = "nf-wait";

/** Shows the 404 page of the visitor's language in place of the English one. Returns true when it did. */
export async function showWantedNotFound(): Promise<boolean> {
  const lang = wantedOnNotFound(document.cookie, navigator.language);
  if (lang === "en") return false;
  const { tag } = LANGUAGE[lang];
  const root = document.documentElement;
  root.classList.add(WAITING);
  try {
    const response = await fetch(`/${lang}/404`, {
      signal: AbortSignal.timeout(WAIT_MS),
    });
    const incoming = new DOMParser().parseFromString(
      await response.text(),
      "text/html",
    );
    if (incoming.documentElement.lang !== tag)
      throw new Error(`the page at /${lang}/404 is not in ${tag}`);
    swapParts(partsOf(incoming));
    document.title = incoming.title;
    document
      .querySelector('meta[name="description"]')
      ?.setAttribute(
        "content",
        incoming
          .querySelector('meta[name="description"]')
          ?.getAttribute("content") ?? "",
      );
    root.lang = tag;
    return true;
  } catch (error) {
    console.warn("agio: translated 404 page not shown, the English one stays", {
      name: error instanceof Error ? error.name : undefined,
    });
    return false;
  } finally {
    root.classList.remove(WAITING);
  }
}
