// The sign-in panel of the header, on every page: a native popover under the header's button, with the two providers and a
// link to the account page. The popover does the rest: Escape and a click outside close it, and a click on the button
// toggles it. The listeners sit on the document, so the header can be replaced by a change of language and keep working.
// Where popovers are not supported, the header shows only the link to the account page (CSS, see 02-header.css).
// Exports: start().

import { keepLanguage } from "@/scripts/app/language";
import { panelPlace } from "./place";

const PANEL = "accPanel";
const invokerOf = (): HTMLElement | null =>
  document.querySelector<HTMLElement>(`[popovertarget="${PANEL}"]`);

// Whether the focus is inside the panel when it starts to close: then the focus goes back to the button.
let focusWasInside = false;

function onBeforeToggle(e: Event): void {
  const panel = e.target;
  if (!(panel instanceof HTMLElement) || panel.id !== PANEL || !("newState" in e)) return;
  if (e.newState === "open") {
    const button = invokerOf();
    if (button) {
      const { top, right } = panelPlace(button.getBoundingClientRect(), document.documentElement.clientWidth);
      panel.style.top = `${top}px`;
      panel.style.right = `${right}px`;
    }
    return;
  }
  focusWasInside = panel.contains(document.activeElement);
}

function onToggle(e: Event): void {
  const panel = e.target;
  if (!(panel instanceof HTMLElement) || panel.id !== PANEL || !("newState" in e)) return;
  const invoker = invokerOf();
  invoker?.setAttribute("aria-expanded", String(e.newState === "open"));
  if (e.newState === "open") {
    panel.querySelector<HTMLElement>("a")?.focus({ preventScroll: true });
  } else if (focusWasInside) {
    focusWasInside = false;
    invoker?.focus({ preventScroll: true });
  }
}

function onClick(e: Event): void {
  if (e.target instanceof Element && e.target.closest(`#${PANEL} [data-sign-in]`)) keepLanguage();
}

/** Starts the panel's listeners. Called once per page; the header that a language change draws later needs no set-up. */
export function start(): void {
  document.addEventListener("click", onClick);
  // These events do not bubble, so they are caught on the way down.
  document.addEventListener("beforetoggle", onBeforeToggle, true);
  document.addEventListener("toggle", onToggle, true);
}
