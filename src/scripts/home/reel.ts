// The reel of the home page: one sample window at a time, with its name bar (the timer), its caption and its demo. Each
// window plays, rests, and the next one comes. A pause, a hand choice, the pointer, the focus, a hidden tab or a window
// out of the screen holds the reel. No JavaScript timer runs: the bar's CSS animation end moves the reel on.
// Exports: REEL, reducedMotion(), reelHTML(), enterReel(fresh, reset), rerenderReel(), reelBind(), initReel().
import { tx } from "./texts";
import { heroSkinOf } from "@/scripts/skins/window";
import { reelFigs, type ReelKey } from "./illustrations";

export const REEL: readonly ReelKey[] = ["buy", "sell", "sn", "list", "mail", "alts", "finder", "prof"];

const REEL_NAME: Readonly<Record<ReelKey, string>> = {
  buy: "tab.buy",
  sell: "tab.sell",
  sn: "tab.sniper",
  list: "reel.list",
  mail: "win.mail",
  alts: "tab.alts",
  finder: "reel.finder",
  prof: "win.prof",
};

/** Whether the visitor asks for less motion: the reel then shows the final state at once. Without a browser (the build): no. */
export const reducedMotion = (): boolean =>
  typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

type Hold = "offscreen" | "hidden" | "pointer" | "focus";

const reel = { at: 0, manual: false, paused: false, holds: new Set<Hold>(["offscreen"]) };
let reelGo = false;
let reelIO: IntersectionObserver | null = null;
let swipe: { x: number; y: number } | null = null;

const PAUSE_ICON =
  '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>';
const PLAY_ICON =
  '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4l13 8-13 8z"/></svg>';

/** The reel's markup: the six names with their bars, the play button, the windows and their captions. Each stack is one
 * grid cell, so its height is the tallest one. */
export function reelHTML(): string {
  const figs = reelFigs(heroSkinOf());
  const tabs = REEL.map((k, i) => {
    const on = i === reel.at;
    return `<button class="reel-tab${on ? " on" : ""}" type="button" role="tab" id="rt-${k}" aria-controls="rp-${k}" aria-selected="${on}" tabindex="${on ? 0 : -1}" data-reel="${i}"><span class="reel-name">${tx(REEL_NAME[k])}</span><span class="reel-bar" aria-hidden="true"><b></b></span></button>`;
  }).join("");
  const pics = REEL.map((k, i) => {
    const on = i === reel.at;
    return `<div class="reel-fig${on ? " on" : ""}${on && reelGo ? " go" : ""}" role="tabpanel" id="rp-${k}" aria-labelledby="rt-${k}" tabindex="0">${figs[k]}</div>`;
  }).join("");
  const caps = REEL.map((k, i) => `<div class="reel-cap${i === reel.at ? " on" : ""}"><h3>${tx(`f.${k}.t`)}</h3><p>${tx(`f.${k}.p`)}</p></div>`).join("");
  return `<div class="reel" id="reel"><div class="reel-top"><div class="reel-tabs" role="tablist" aria-label="${tx("reel.label")}">${tabs}</div><button class="reel-ctl" type="button" data-reel-ctl></button></div><div class="reel-stage"><div class="reel-figs">${pics}</div><div class="reel-caps">${caps}</div></div></div>`;
}

// The play state on the page: the class that pauses the CSS, and the icon and name of the button.
function reelSync(): void {
  const el = document.getElementById("reel");
  const ctl = el?.querySelector<HTMLElement>("[data-reel-ctl]");
  if (!el || !ctl) return;
  el.classList.toggle("is-paused", reel.paused || reel.holds.size > 0);
  const running = !reel.paused && !reel.manual;
  const label = running ? tx("reel.pause") : tx("reel.play");
  ctl.innerHTML = running ? PAUSE_ICON : PLAY_ICON;
  ctl.setAttribute("aria-label", label);
  ctl.title = label;
}

function hold(why: Hold, on: boolean): void {
  if (on) reel.holds.add(why);
  else reel.holds.delete(why);
  reelSync();
}

// Shows window i: its tab, its window and caption, and its demo as it comes in. `replay` restarts the same window.
function reelShow(i: number, replay: boolean): void {
  const el = document.getElementById("reel");
  if (!el) return;
  const changed = i !== reel.at;
  reel.at = i;
  const tabs = el.querySelectorAll<HTMLElement>(".reel-tab");
  const pics = el.querySelectorAll<HTMLElement>(".reel-fig");
  const caps = el.querySelectorAll<HTMLElement>(".reel-cap");
  tabs.forEach((t, n) => {
    const on = n === i;
    t.classList.toggle("on", on);
    t.setAttribute("aria-selected", String(on));
    t.tabIndex = on ? 0 : -1;
  });
  pics.forEach((p) => p.classList.remove("go"));
  pics.forEach((p, n) => p.classList.toggle("on", n === i));
  caps.forEach((p, n) => p.classList.toggle("on", n === i));
  if (!changed && replay) {
    const b = tabs[i].querySelector<HTMLElement>("b");
    if (b) {
      b.style.animation = "none";
      void b.offsetWidth;
      b.style.animation = "";
    }
  }
  if (!reducedMotion()) {
    void pics[i].offsetWidth;
    pics[i].classList.add("go");
  }
  reelSync();
}

// A window chosen by hand: it plays once and stays until play is pressed.
function reelPick(i: number): void {
  reel.manual = true;
  reel.paused = false;
  reelShow(i, true);
}

// Pause and play. Play after a hand choice moves on from that window, which plays its demo again first.
function reelToggle(): void {
  if (reel.paused) reel.paused = false;
  else if (reel.manual) {
    reel.manual = false;
    reelShow(reel.at, true);
    return;
  } else reel.paused = true;
  reelSync();
}

/** Runs after each render: the holds of the pointer and the focus are read again, and the window's observer is set. */
export function reelBind(): void {
  reelIO?.disconnect();
  reelIO = null;
  const el = document.getElementById("reel");
  const stage = el?.querySelector<HTMLElement>(".reel-stage");
  if (!el || !stage) return;
  reel.holds.delete("pointer");
  reel.holds.delete("focus");
  if (stage.matches(":hover")) reel.holds.add("pointer");
  if (stage.contains(document.activeElement)) reel.holds.add("focus");
  if ("IntersectionObserver" in window) {
    reel.holds.add("offscreen");
    reelIO = new IntersectionObserver(([en]) => hold("offscreen", !en.isIntersecting), { threshold: 0.25 });
    reelIO.observe(el);
  } else reel.holds.delete("offscreen");
  reelSync();
}

/** Before a render: a new visit plays the demos again; `reset` (the page is the home) also goes back to the first window. */
export function enterReel(fresh: boolean, reset: boolean): void {
  if (fresh && reset) {
    reel.at = 0;
    reel.manual = false;
    reel.paused = false;
  }
  reelGo = fresh && !reducedMotion();
}

/** Re-renders the reel alone (a hero skin change): it shows its final state at once. */
export function rerenderReel(): void {
  reelGo = false;
  const el = document.getElementById("reel");
  if (!el) return;
  el.outerHTML = reelHTML();
  reelBind();
}

const inStage = (t: EventTarget | null): boolean => t instanceof Element && t.closest(".reel-stage") !== null;

/** Registers the reel's listeners once, at start-up: clicks, keys, pointer, focus, swipe, the tab and the bar's end. */
export function initReel(): void {
  if (document.hidden) reel.holds.add("hidden");
  document.addEventListener("click", (e) => {
    const b = e.target instanceof Element ? e.target.closest<HTMLElement>("button") : null;
    if (!b) return;
    if (b.dataset.reel) reelPick(Number(b.dataset.reel));
    else if (b.dataset.reelCtl !== undefined) reelToggle();
  });
  // When the bar of the shown window ends, the reel moves on, unless a visitor chose the window or paused it.
  document.addEventListener("animationend", (e) => {
    const target = e.target instanceof Element ? e.target : null;
    if (e.animationName !== "reel-fill" || reel.manual || reel.paused || !target?.closest("#reel")) return;
    reelShow((reel.at + 1) % REEL.length, false);
  });
  document.addEventListener("visibilitychange", () => hold("hidden", document.hidden));
  document.addEventListener("pointerover", (e) => {
    if (inStage(e.target)) hold("pointer", true);
  });
  document.addEventListener("pointerout", (e) => {
    if (inStage(e.target) && !inStage(e.relatedTarget)) hold("pointer", false);
  });
  document.addEventListener("focusin", (e) => {
    if (inStage(e.target)) hold("focus", true);
  });
  document.addEventListener("focusout", (e) => {
    if (inStage(e.target) && !inStage(e.relatedTarget)) hold("focus", false);
  });
  // Arrow keys, Home and End move along the names.
  document.addEventListener("keydown", (e) => {
    const t = e.target instanceof Element ? e.target.closest<HTMLElement>(".reel-tab") : null;
    if (!t) return;
    const n = REEL.length;
    const i = Number(t.dataset.reel);
    const moves: Record<string, number | undefined> = {
      ArrowRight: (i + 1) % n,
      ArrowLeft: (i + n - 1) % n,
      Home: 0,
      End: n - 1,
    };
    const to = moves[e.key];
    if (to === undefined) return;
    e.preventDefault();
    reelPick(to);
    document.getElementById(`rt-${REEL[to]}`)?.focus();
  });
  // A swipe left or right on a phone moves along the names too.
  document.addEventListener("pointerdown", (e) => {
    swipe = e.pointerType === "touch" && inStage(e.target) ? { x: e.clientX, y: e.clientY } : null;
  });
  document.addEventListener("pointerup", (e) => {
    if (!swipe) return;
    const dx = e.clientX - swipe.x;
    const dy = e.clientY - swipe.y;
    swipe = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) reelPick((reel.at + (dx < 0 ? 1 : REEL.length - 1)) % REEL.length);
  });
}
