// The page drawer. draw() paints the open view into #view and keeps the focus and the scroll of the page while it is
// drawn again; route() opens the page of the address. The steps and their order are the prototype's (site.js, draw).
import { renderAuction } from "@/scripts/auction/page";
import { hydrate } from "@/scripts/home/extras";
import { afterDrawHome, enterHome, renderHome } from "@/scripts/home/page";
import { wantLive } from "@/scripts/data/prices";
import { $ } from "@/scripts/lib/dom";
import { L, currentLang, getLangPick } from "@/scripts/lib/i18n";
import { renderLists } from "@/scripts/lists/page";
import { saveCur } from "@/scripts/lists/store";
import { afterDrawSkins, renderSkins } from "@/scripts/skins/page";
import { paintMark, setMeta } from "./meta";
import { type View, getView, pageOf, setView } from "./view";

// What each page draws.
const RENDER: Readonly<Record<View, () => string>> = {
  inicio: renderHome,
  listas: renderLists,
  subasta: renderAuction,
  skins: renderSkins,
};

// The page drawn last time: a change of page is a fresh start (the home's reel begins again).
let lastView: View | null = null;

/** Draws the open page. With `keep`, the element that has the focus keeps it, with its caret, and every [data-keep] keeps its scroll. */
export function draw(keep = false): void {
  const view = getView();
  const fresh = view !== lastView;
  lastView = view;
  const focusId = keep ? (document.activeElement?.id ?? "") : "";
  const focused = focusId ? document.activeElement : null;
  let caret: number | null = null;
  try {
    caret =
      focused instanceof HTMLInputElement ||
      focused instanceof HTMLTextAreaElement
        ? focused.selectionStart
        : null;
  } catch {
    // Number fields have no selection: there is no caret to keep.
  }
  document.documentElement.lang = currentLang();
  setMeta();
  const scrolls = [
    ...document.querySelectorAll<HTMLElement>("[data-keep]"),
  ].map((x) => [x.dataset.keep ?? "", x.scrollTop] as const);
  const langList = $<HTMLSelectElement>("#lang");
  if (langList) {
    langList.value = getLangPick();
    langList.options[0].text = L("Automático", "Automatic");
  }
  enterHome(fresh);
  if (view === "listas" || view === "subasta") wantLive();
  const main = $("#view");
  if (main) main.innerHTML = RENDER[view]();
  saveCur();
  hydrate(document);
  paintMark();
  afterDrawHome();
  if (view === "skins") afterDrawSkins();
  for (const [key, y] of scrolls) {
    const x = $<HTMLElement>(`[data-keep="${key}"]`);
    if (x) x.scrollTop = y;
  }
  const back = focusId ? document.getElementById(focusId) : null;
  if (back) {
    back.focus({ preventScroll: true });
    try {
      if (
        caret !== null &&
        (back instanceof HTMLInputElement ||
          back instanceof HTMLTextAreaElement)
      ) {
        back.setSelectionRange(caret, caret);
      }
    } catch {
      // The same as above: this element has no caret.
    }
  }
}

/** Opens the page of the address and draws it at the top. */
export function route(): void {
  setView(pageOf(location.pathname));
  draw();
  window.scrollTo(0, 0);
}
