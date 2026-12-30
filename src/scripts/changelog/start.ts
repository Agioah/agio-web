// The script of the changelog page (/changelog). Without it the page still reads and both pictures of a change show one above
// the other; a card whose picture does not load hides itself; with it: the before/after divider moves (keyboard, mouse and touch), a picture opens large in a dialog, each version
// has a link that can be copied, the version index marks the version in view, and the language list works (language.ts).
// The script never sets a style attribute: the divider's place is a custom property set through CSSOM (compare.ts).
import { copy } from "@/scripts/lib/dom";
import { saveChoice } from "@/scripts/app/choice";
import { changelogTarget } from "./language";
import { clampSplit, splitFromPointer, splitOf } from "./compare";
import { defaultActiveId, nextActiveId } from "./index-state";

const LIST = "#lang";

/** The language list shows English (the page's language); a choice of another language moves the visitor (language.ts). */
function languageList(): void {
  const list = document.querySelector<HTMLSelectElement>(LIST);
  if (!list) return;
  list.value = "en";
  list.addEventListener("change", () => {
    const choice = saveChoice(list.value);
    const to = changelogTarget(choice, navigator.languages ?? [navigator.language]);
    if (to !== null) location.assign(to);
  });
}

/** Moves the divider of one changed card to a place (the slider and the pointer both come here). */
function setSplit(card: HTMLElement, input: HTMLInputElement, value: number): void {
  const place = clampSplit(value);
  card.style.setProperty("--split", splitOf(place));
  input.value = String(place);
}

/** Each changed card: the divider follows its range input and a drag over the picture. Without this script the pictures stack. */
function compareSliders(): void {
  for (const card of document.querySelectorAll<HTMLElement>("[data-ba]")) {
    const frame = card.querySelector<HTMLElement>("[data-ba-frame]");
    const control = card.querySelector<HTMLElement>("[data-ba-control]");
    const input = card.querySelector<HTMLInputElement>("[data-split]");
    if (!frame || !control || !input) continue;
    card.classList.add("is-live");
    control.hidden = false;
    input.addEventListener("input", () => setSplit(card, input, Number(input.value)));

    // A drag over the picture moves the divider, not the picture: the browser must not start its own image drag.
    frame.addEventListener("dragstart", (event) => event.preventDefault());
    let dragging = false;
    const moveTo = (clientX: number): void =>
      setSplit(card, input, splitFromPointer(clientX, frame.getBoundingClientRect()));
    frame.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 && event.pointerType === "mouse") return;
      dragging = true;
      frame.setPointerCapture(event.pointerId);
      moveTo(event.clientX);
    });
    frame.addEventListener("pointermove", (event) => {
      if (dragging) moveTo(event.clientX);
    });
    const stop = (): void => {
      dragging = false;
    };
    frame.addEventListener("pointerup", stop);
    frame.addEventListener("pointercancel", stop);
  }
}

/** The dialog that shows a picture large: Esc and its close button close it, and the focus goes back to the button that opened it. */
function zoom(): void {
  const dialog = document.querySelector<HTMLDialogElement>("#zoom");
  const image = document.querySelector<HTMLImageElement>("#zoom-img");
  const title = document.querySelector<HTMLElement>("#zoom-title");
  const tools = document.querySelector<HTMLElement>("#zoom-tools");
  if (!dialog || !image || !title || !tools) return;
  const sides = [...tools.querySelectorAll<HTMLButtonElement>("[data-zoom-side]")];
  // The enlarge buttons are shown only here, where the dialog can open.
  for (const button of document.querySelectorAll<HTMLButtonElement>("[data-zoom]")) button.hidden = false;
  let opener: HTMLElement | null = null;
  let pictures = new Map<string, HTMLImageElement>();

  const show = (side: string): void => {
    const picture = pictures.get(side);
    if (!picture) return;
    image.src = picture.currentSrc || picture.src;
    image.alt = picture.alt;
    image.width = picture.width;
    image.height = picture.height;
    for (const button of sides) button.setAttribute("aria-pressed", String(button.dataset.zoomSide === side));
  };

  document.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const open = target?.closest<HTMLButtonElement>("[data-zoom]");
    if (open) {
      const card = open.closest<HTMLElement>("[data-card]");
      if (!card) return;
      opener = open;
      pictures = new Map(
        [...card.querySelectorAll<HTMLImageElement>("img[data-side]")].map((img) => [img.dataset.side ?? "", img]),
      );
      title.textContent = card.dataset.title ?? "";
      const changed = pictures.has("before");
      tools.hidden = !changed;
      show(changed ? "after" : "new");
      dialog.showModal();
      return;
    }
    const side = target?.closest<HTMLButtonElement>("[data-zoom-side]");
    if (side?.dataset.zoomSide) show(side.dataset.zoomSide);
    // A click on the dialog's own box (not its content) is a click on its backdrop: it closes.
    if (target === dialog) dialog.close();
  });
  dialog.addEventListener("close", () => {
    opener?.focus({ preventScroll: true });
    opener = null;
  });
}

/** The link of a version that can be copied: the button is shown only here, where the clipboard can be used. */
function copyLinks(): void {
  for (const button of document.querySelectorAll<HTMLButtonElement>("[data-copy-link]")) {
    button.hidden = false;
    button.addEventListener("click", () => {
      const id = button.dataset.copyLink ?? "";
      void copy(new URL(`#${id}`, location.href).href, "Link copied");
    });
  }
}

/** The index chip of the version in view is marked; Latest is marked by default, Upcoming only by hash or click. */
function indexHighlight(): void {
  const chips = new Map(
    [...document.querySelectorAll<HTMLAnchorElement>("[data-index] a")].map((a) => [a.hash.slice(1), a]),
  );
  if (chips.size === 0) return;
  const upcomingIds = [...document.querySelectorAll<HTMLElement>(".cl-ver[data-upcoming]")].map((s) => s.id);
  const publishedSections = [...document.querySelectorAll<HTMLElement>(".cl-ver[data-version]")];
  const publishedIds = publishedSections.map((s) => s.id);

  let current: string | null = null;
  let pinnedUpcoming = false;
  const setCurrent = (id: string | null): void => {
    current = id;
    pinnedUpcoming = id !== null && upcomingIds.includes(id);
    for (const [chipId, chip] of chips) {
      if (chipId === id) chip.setAttribute("aria-current", "true");
      else chip.removeAttribute("aria-current");
    }
  };

  setCurrent(defaultActiveId(location.hash, upcomingIds, publishedIds));
  for (const [id, chip] of chips) chip.addEventListener("click", () => setCurrent(id));
  window.addEventListener("hashchange", () => {
    const next = defaultActiveId(location.hash, upcomingIds, publishedIds);
    if (next !== null) setCurrent(next);
  });
  const unpin = (): void => {
    pinnedUpcoming = false;
  };
  window.addEventListener("wheel", unpin, { passive: true });
  window.addEventListener("touchmove", unpin, { passive: true });
  window.addEventListener("keydown", (event) => {
    if (["ArrowDown", "ArrowUp", "PageDown", "PageUp", "Home", "End", " "].includes(event.key)) unpin();
  });

  if (typeof IntersectionObserver === "undefined") return;
  const observer = new IntersectionObserver(
    (entries) => {
      const intersecting = entries.filter((entry) => entry.isIntersecting).map((entry) => entry.target.id);
      const next = nextActiveId(current, intersecting, pinnedUpcoming, upcomingIds);
      if (next !== current) setCurrent(next);
    },
    { rootMargin: "-20% 0px -70% 0px" },
  );
  for (const section of publishedSections) observer.observe(section);
}

/** The header's height is a custom property, so the version index sticks just under the header on every width. */
function stickyTop(): void {
  const header = document.querySelector<HTMLElement>("header.top");
  if (!header || typeof ResizeObserver === "undefined") return;
  const root = document.documentElement;
  const measure = (): void => root.style.setProperty("--sticky-top", `${header.offsetHeight}px`);
  new ResizeObserver(measure).observe(header);
  measure();
}

/** A card whose picture does not load hides itself: the page never shows a broken picture. The check covers a picture that failed before the script ran. */
function hideBrokenCards(): void {
  for (const img of document.querySelectorAll<HTMLImageElement>("img[data-media]")) {
    const card = img.closest<HTMLElement>("[data-card]");
    if (!card) continue;
    const hide = (): void => {
      card.hidden = true;
      // A version whose cards are all hidden shows no heading for them either.
      const shots = card.closest<HTMLElement>(".cl-shots");
      if (shots && shots.querySelectorAll("[data-card]:not([hidden])").length === 0) shots.hidden = true;
    };
    if (img.complete && img.naturalWidth === 0) hide();
    else img.addEventListener("error", hide, { once: true });
  }
}

/** The page's features. Each one is independent of the others; the page works without any of them. */
export function start(): void {
  languageList();
  compareSliders();
  zoom();
  copyLinks();
  indexHighlight();
  stickyTop();
  hideBrokenCards();
}
