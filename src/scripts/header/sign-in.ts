// The sign-in of the header, on every page: a native popover under the header's button. Signed out, the panel has the two
// providers and a note; signed in, it has a link to the account page and the sign out. The popover does the rest: Escape and
// a click outside close it, and a click on the button toggles it. The listeners sit on the document, so the header can be
// replaced by a change of language and keep working.
// "Signed in" is remembered in this browser (localStorage, key signedIn, a boolean and nothing else). The attribute
// data-signed-in on <html> follows it, and the CSS (02-header.css) shows the right label and panel part. The account page
// sets the memory each time it checks the account (account/start.ts); other tabs follow through the storage event.
// Where popovers are not supported, the header shows only the link to the account page (CSS, see 02-header.css).
// A page opened with the bare hash #signin (the account page leaves it for a signed-out visitor) opens the panel, and the
// hash is removed from the address.
// Exports: start(), markSignedIn(signedIn), readSignedIn().

import { keepLanguage } from "@/scripts/app/language";
import { store } from "@/scripts/lib/store";
import { signOut } from "@/scripts/vault/api";
import { langOf, pathOf } from "@/config/paths";
import { asksForPanel } from "./hash";
import { panelPlace } from "./place";

const PANEL = "accPanel";
const SIGNED_IN_KEY = "signedIn";
const SIGNED_IN_ATTR = "data-signed-in";

const panelOf = (): HTMLElement | null => document.getElementById(PANEL);
const invokerOf = (): HTMLElement | null =>
  document.querySelector<HTMLElement>(`[popovertarget="${PANEL}"]`);

/** Whether this browser remembers the visitor as signed in. Signed out when nothing is remembered. */
export function readSignedIn(): boolean {
  return store.get<unknown>(SIGNED_IN_KEY, false) === true;
}

function showSignedIn(signedIn: boolean): void {
  document.documentElement.toggleAttribute(SIGNED_IN_ATTR, signedIn);
}

/** Remembers whether the visitor is signed in, and shows the header for it at once. */
export function markSignedIn(signedIn: boolean): void {
  if (!store.set(SIGNED_IN_KEY, signedIn))
    console.warn("agio: the signed-in state is not kept in this browser");
  showSignedIn(signedIn);
}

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
    // The first control of the part the visitor sees: signed in, the account link; signed out, Google.
    const part = document.documentElement.hasAttribute(SIGNED_IN_ATTR) ? ".acc-panel-in" : ".acc-panel-out";
    panel.querySelector<HTMLElement>(`${part} a, ${part} button`)?.focus({ preventScroll: true });
  } else if (focusWasInside) {
    focusWasInside = false;
    invoker?.focus({ preventScroll: true });
  }
}

/** Opens the panel for a visitor who is not signed in, when the browser has popovers. */
function openPanel(): void {
  const panel = panelOf();
  if (!panel || typeof panel.showPopover !== "function" || panel.matches(":popover-open")) return;
  panel.showPopover();
}

/** The bare #signin opens the panel (signed out only) and is removed from the address; the other hashes are not ours. */
function onHash(): void {
  if (!asksForPanel(location.hash)) return;
  if (!readSignedIn()) openPanel();
  history.replaceState(history.state, "", location.pathname + location.search);
}

function onAccountPage(): boolean {
  return location.pathname === pathOf("cuenta", langOf(location.pathname));
}

/**
 * The sign out of the panel, on any page. On success the memory says signed out and the header shows it without a reload; on
 * the account page the visitor goes to the home page. A failure keeps the session and shows a short message in the panel.
 */
async function signOutFromPanel(button: HTMLButtonElement): Promise<void> {
  const panel = panelOf();
  const message = panel?.querySelector<HTMLElement>("[data-sign-out-error]");
  button.disabled = true;
  if (message) message.hidden = true;
  const res = await signOut();
  button.disabled = false;
  if (!res.ok) {
    console.warn("agio: sign out failed", {
      offline: res.offline,
      status: res.offline ? undefined : res.status,
    });
    if (message) message.hidden = false;
    return;
  }
  markSignedIn(false);
  if (onAccountPage()) {
    location.replace(pathOf("inicio", langOf(location.pathname)));
    return;
  }
  if (panel?.matches(":popover-open")) panel.hidePopover();
  invokerOf()?.focus({ preventScroll: true });
}

function onClick(e: Event): void {
  if (!(e.target instanceof Element)) return;
  if (e.target.closest(`#${PANEL} [data-sign-in]`)) {
    keepLanguage();
    return;
  }
  const out = e.target.closest<HTMLButtonElement>(`#${PANEL} [data-sign-out]`);
  if (out) void signOutFromPanel(out);
}

/** Starts the sign-in's listeners and shows the remembered state. Called once per page; a header that a language change draws later needs no set-up. */
export function start(): void {
  showSignedIn(readSignedIn());
  document.addEventListener("click", onClick);
  // These events do not bubble, so they are caught on the way down.
  document.addEventListener("beforetoggle", onBeforeToggle, true);
  document.addEventListener("toggle", onToggle, true);
  window.addEventListener("hashchange", onHash);
  // Another tab signed in or out: this one follows the memory.
  window.addEventListener("storage", () => showSignedIn(readSignedIn()));
  onHash();
}
