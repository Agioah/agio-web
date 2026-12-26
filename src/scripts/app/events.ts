// The app's own global listeners: the language list of the footer, the height of the sticky header (--top), a shared
// link opened on the lists page, and the retry button of the auction and lists data. Every other key belongs to a feature.
import { retryData } from "@/scripts/data/live";
import { $ } from "@/scripts/lib/dom";
import { importFromHash } from "@/scripts/lists/page";
import { draw } from "./draw";
import { chooseLanguage } from "./language";
import { getView, pageOf } from "./view";

/** Keeps the real height of the sticky header in --top: the sample window under it sticks just below the header. */
export function setTop(): void {
  const top = $<HTMLElement>(".top");
  document.documentElement.style.setProperty(
    "--top",
    `${top?.offsetHeight ?? 0}px`,
  );
}

// A link pasted into the open lists page is read when the fragment changes, and the page is drawn again.
function onHashChange(): void {
  if (pageOf(location.pathname) !== "listas" || location.hash.length <= 1)
    return;
  importFromHash();
  draw();
}

// The language list: the choice is stored and the page opens in that language (the same page, its query and hash).
function onChange(e: Event): void {
  const t = e.target;
  if (!(t instanceof HTMLSelectElement) || t.id !== "lang") return;
  void chooseLanguage(t.value, getView(), () => {
    setTop();
    draw(true);
  });
}

// The retry button of a failed download: the failed entries are asked for again by the data module.
function onClick(e: Event): void {
  const b = e.target instanceof Element ? e.target.closest("button") : null;
  if (b?.dataset.do === "retry") retryData();
}

/** Registers the app's global listeners and sets --top. The page is drawn by route(), after the features are set up. */
export function initEvents(): void {
  setTop();
  addEventListener("resize", setTop);
  addEventListener("hashchange", onHashChange);
  document.addEventListener("change", onChange);
  document.addEventListener("click", onClick);
}
