// The change of language without a reload. The address changes first (so the language of the page reads the new one), then
// the page's header, main and footer and its head are those the server gives for the new address. The values the visitor
// typed in the page's fields are kept, the caller paints the page's own parts again, and the footer's list keeps the focus
// and its place on the screen. A failure loads the address the usual way, and the last of two changes that overlap wins.
// Exports: switchLanguage(to, repaint), withoutHash(to), keepScroll(before, after).
import { LANGUAGE, langOf } from "@/config/paths";
import { $ } from "@/scripts/lib/dom";
import { partsOf, swapParts } from "@/scripts/lib/page-parts";
import { loadTexts } from "@/texts/load";
import { syncLanguageList } from "./language";

/** How long the page may take to come from the server before the address is loaded the usual way. */
const TIMEOUT_MS = 6000;
const LIST = "#lang";
// The head tags that follow the page's language and address.
const HEAD_TAGS = [
  'meta[name="description"]',
  'meta[property^="og:"]',
  'link[rel="canonical"]',
  'link[rel="alternate"][hreflang]',
  'script[type="application/ld+json"]',
].join(", ");
const FIELDS = "input[id], textarea[id], select[id]";

/** The address without its hash: the part that is fetched from the server. */
export const withoutHash = (to: string): string => to.split("#")[0] ?? to;

/** The scroll that keeps an element on the same place on the screen, from its top before the change to its top after. */
export const keepScroll = (before: number, after: number): ScrollToOptions => ({
  top: after - before,
  behavior: "instant",
});

type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
// A value as the visitor left it: a checkbox or a radio by its checked state, any other field by its value.
type Kept = { checked: boolean } | { value: string };

/** The values of the fields of the main, by id. The language list, hidden fields and files are not kept. */
function keptFields(main: Element): Map<string, Kept> {
  const kept = new Map<string, Kept>();
  for (const el of main.querySelectorAll<Field>(FIELDS)) {
    if (el.id === "lang") continue;
    if (el instanceof HTMLInputElement) {
      if (el.type === "hidden" || el.type === "file") continue;
      kept.set(
        el.id,
        el.type === "checkbox" || el.type === "radio"
          ? { checked: el.checked }
          : { value: el.value },
      );
    } else {
      kept.set(el.id, { value: el.value });
    }
  }
  return kept;
}

/** Puts the kept values back into the fields of the main that has the same ids. */
function restoreFields(main: Element, kept: ReadonlyMap<string, Kept>): void {
  for (const el of main.querySelectorAll<Field>(FIELDS)) {
    const value = kept.get(el.id);
    if (!value) continue;
    if ("checked" in value) {
      if (el instanceof HTMLInputElement) el.checked = value.checked;
    } else {
      el.value = value.value;
    }
  }
}

/** Copies the title, the html lang and the head tags that follow the language (description, og, canonical, hreflang, JSON-LD). */
function copyHead(incoming: Document): void {
  document.title = incoming.title;
  document.documentElement.lang = incoming.documentElement.lang;
  for (const tag of document.head.querySelectorAll(HEAD_TAGS)) tag.remove();
  for (const tag of incoming.head.querySelectorAll(HEAD_TAGS))
    document.head.append(document.importNode(tag, true));
}

// The number of the latest change. An older change that is still loading does nothing when it ends.
let latest = 0;

/**
 * Shows the address `to` (a path with its query and hash, in the language of that address) without a reload: the address
 * changes, the page's parts and head come from the server, then `repaint` draws the page's own parts. Any failure loads `to`.
 */
export async function switchLanguage(to: string, repaint: () => void): Promise<void> {
  const run = ++latest;
  const isLatest = (): boolean => run === latest;
  let top = 0;
  try {
    const list = $<HTMLSelectElement>(LIST);
    top = list?.getBoundingClientRect().top ?? 0;
    if (list) list.disabled = true;

    const lang = langOf(to);
    const [response, loaded] = await Promise.all([
      fetch(withoutHash(to), { signal: AbortSignal.timeout(TIMEOUT_MS) }),
      loadTexts(lang),
    ]);
    if (!response.ok) throw new Error(`the page answered ${response.status}`);
    const incoming = new DOMParser().parseFromString(
      await response.text(),
      "text/html",
    );
    if (!loaded) throw new Error("the texts did not load");
    if (incoming.documentElement.lang !== LANGUAGE[lang].tag)
      throw new Error(`the page is not in ${LANGUAGE[lang].tag}`);
    const parts = partsOf(incoming);
    if (!isLatest()) return;

    // The address first: the language of the page is read from it by every redraw.
    history.replaceState(history.state, "", to);
    const oldMain = document.querySelector("main");
    const kept = oldMain ? keptFields(oldMain) : new Map<string, Kept>();
    swapParts(parts);
    const newMain = document.querySelector("main");
    if (newMain) restoreFields(newMain, kept);
    copyHead(incoming);
    repaint();
    syncLanguageList();
    const after = $<HTMLSelectElement>(LIST);
    after?.focus({ preventScroll: true });
    window.scrollBy(keepScroll(top, after?.getBoundingClientRect().top ?? top));
  } catch (error) {
    if (!isLatest()) return;
    console.warn("agio: language not switched in place, the page is loaded", {
      name: error instanceof Error ? error.name : undefined,
    });
    location.assign(to);
  } finally {
    if (isLatest()) {
      const list = $<HTMLSelectElement>(LIST);
      if (list) list.disabled = false;
    }
  }
}
