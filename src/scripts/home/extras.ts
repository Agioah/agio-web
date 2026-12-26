// The home page's extras: the search of the addon's item finder, the farm counter and the tooltip (the "extras" band),
// the addons flow (the price sources, the Agio window, another addon's tooltip), and the miniatures of the addon's own
// windows, painted with the hero's skin. Inline styles are never written into the markup: data-css holds them and
// hydrate() sets them with CSSOM after each render.
// Exports: exParts, exRows(q), markName, EX_IDS, hydrate(root), frameSkins(), extrasHTML(), flowHTML(), homeBind(),
// homeLeave(). The flow loops once it is on the screen; the farm replays on a hover or a tap; homeLeave removes those listeners.
import { esc } from "@/scripts/lib/dom";
import { nameIn } from "@/scripts/lib/i18n";
import { item, icon } from "@/scripts/lib/icons";
import { money } from "@/scripts/lib/money";
import { liveItem } from "@/scripts/data/catalogue";
import type { Item } from "@/scripts/lib/types";
import { heroSkinOf, navPos } from "@/scripts/skins/window";
import { vars } from "@/scripts/skins/format";
import { reducedMotion } from "./reel";
import { roll } from "./illustrations";
import { tx } from "./texts";

// Smart search as the addon does it: ";" splits the parts, case and accents are ignored; any part that matches shows the item.
const foldOne = (c: string): string => c.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const foldAll = (s: string): string => [...s].map(foldOne).join("");
/** The parts of a search: split on ";", each folded, empty ones dropped. */
export const exParts = (q: string): string[] => q.split(";").map((p) => foldAll(p.trim())).filter(Boolean);

/** The items of the extras' search and list. */
export const EX_IDS: readonly number[] = [14047, 14227, 10620, 11370, 3860, 13468, 9187, 13510, 7068, 16204, 8170, 90001];

// The item of an id on the site (the live catalogue, with the ready-made lists and the samples as fallbacks).
const itemOf = (id: number): Item => liveItem(id);

// Marks the matched letters of a name. Each letter folds to one character, so the match indexes line up with the letters.
export function markName(name: string, parts: readonly string[]): string {
  const chars = [...name];
  const joined = chars.map(foldOne).join("");
  const mask = chars.map(() => false);
  for (const p of parts) {
    let i = joined.indexOf(p);
    while (i >= 0) {
      for (let k = i; k < i + p.length; k++) mask[k] = true;
      i = joined.indexOf(p, i + 1);
    }
  }
  let out = "";
  let on = false;
  chars.forEach((c, k) => {
    if (mask[k] !== on) {
      out += on ? "</mark>" : "<mark>";
      on = mask[k];
    }
    out += esc(c);
  });
  return out + (on ? "</mark>" : "");
}

/** The rows of the finder for a search: the matching items with their icon and marked name, or the "no item" row. */
export function exRows(q: string): string {
  const parts = exParts(q);
  const hits = EX_IDS.map((id) => itemOf(id)).filter((i) => !parts.length || parts.some((p) => foldAll(nameIn(i)).includes(p)));
  if (!hits.length) return `<li class="ex-none">${tx("ex.none")}</li>`;
  return hits.map((i) => `<li>${icon(i)}<span>${markName(nameIn(i), parts)}</span></li>`).join("");
}

// The skin variables of the frames: the hero's skin.
const frameCss = (): string => vars(heroSkinOf());

// A window with the addon's chrome (logo, title, body); the skin variables come from the enclosing [data-frame] block.
const winFr = (title: string, body: string): string =>
  `<div class="wnd" data-shape="${heroSkinOf().shape}" data-menu="${navPos()}"><b><i class="lg">A</i>${title}</b><div class="wbody"><div class="wmain"><div class="in">${body}</div></div></div></div>`;

const frame = (cls: string, body: string): string =>
  `<section class="band ${cls}" data-frame data-css="${frameCss()}">${body}</section>`;

// The sample prices of the home's windows: the item of the tooltip and the flow, in copper.
const ROW = 14047;
const LOW = 9800;
const MKT = 11500;
const NPC = 1200;
// The other sources of the flow's left column: TSM's price and the player's own scans (they are not the best source).
const TSM_PRICE = 10100;
const SCANS_PRICE = 10400;

/** The extras band: the finder, the farm counter and the tooltip, with the line under them. */
export function extrasHTML(): string {
  return frame(
    "extras-band",
    `<h2>${tx("ex.h")}</h2>
      <div class="ex-grid">
        <figure class="ex ex-find"><figcaption>${tx("ex.find.t")}</figcaption>${winFr(tx("win.finder"), `<input id="ex-find" type="search" value="" autocomplete="off" aria-label="${esc(tx("win.finder"))}" placeholder="${esc(tx("ex.find.in"))}"><ul class="ex-res" id="ex-res" aria-live="polite">${exRows("")}</ul>`)}</figure>
        <figure class="ex ex-farm" id="farm"><figcaption>${tx("ex.farm.t")}</figcaption>${winFr("Farm", `<div class="fm"><small class="note">${tx("ex.gold")}</small><b class="fm-v">${roll("2")}<i>g</i>${roll("35")}<i>s</i>${roll("00")}<i>c</i></b></div>`)}</figure>
        <figure class="ex ex-tip"><figcaption>${tx("ex.tip.t")}</figcaption><div class="tt"><div class="tt-name"><span class="it">${item(itemOf(ROW))}</span></div>
          <div class="tt-l"><span>${tx("ex.tip.mkt")}</span><b>${money(MKT)}</b></div>
          <div class="tt-l"><span>${tx("ex.tip.min")}</span><b>${money(LOW)}</b></div>
          <div class="tt-l"><span>${tx("ex.tip.stock")}</span><b>68 ${tx("fin.units")}</b></div>
          <div class="tt-l"><span>${tx("ex.tip.npc")}</span><b>${money(NPC)}</b></div></div></figure>
      </div>
      <p class="ex-lang-line">${tx("ex.lang.t")}</p>`,
  );
}

/** The addons flow: the price sources (the best one picked), the Agio window (the main piece) and another addon's tooltip, on one line. */
export function flowHTML(): string {
  return frame(
    "flow-band",
    `<h2>${tx("flow.h")}</h2>
      <div class="flow" id="flow">
        <div class="fl-side fl-p1"><p class="fl-name">${tx("flow.src")}</p>
          <div class="fl-panel fl-srcs"><div class="fl-row"><span class="it">${item(itemOf(ROW))}</span></div>
            <div class="fl-row fl-s fl-pick"><span>Agio Sync</span><span>${money(LOW)}</span></div>
            <div class="fl-row fl-s"><span>TSM <span class="fl-tag">${tx("flow.test")}</span></span><span>${money(TSM_PRICE)}</span></div>
            <div class="fl-row fl-s"><span>${tx("flow.scans")}</span><span>${money(SCANS_PRICE)}</span></div></div></div>
        <div class="fl-link l1"><span class="fl-chip">${money(LOW)}</span><p class="fl-cap">${tx("flow.l1")}</p></div>
        <div class="fl-main">${winFr(tx("win.ah"), `<div class="fl-row"><span class="it">${item(itemOf(ROW))}</span><span>${money(LOW)}</span></div><p class="fl-src">${tx("flow.origin")}</p>`)}</div>
        <div class="fl-link l2"><span class="fl-chip">${money(LOW)}</span><p class="fl-cap">${tx("flow.l2")}</p></div>
        <div class="fl-side fl-p2"><p class="fl-name">${tx("flow.other")}</p>
          <div class="tt"><div class="tt-name"><span class="it">${item(itemOf(ROW))}</span></div><div class="tt-l"><span>${tx("ex.tip.min")}</span><b>${money(LOW)}</b></div></div></div>
      </div>`,
  );
}

// The demos of the flow and the farm: each starts when its block enters the screen (the flow then keeps travelling, the farm
// plays once), and the farm plays again on a hover (mouse) or a tap (touch, pen). Reduced motion: no demo and no listener, the
// final state stays.
const DEMOS: Readonly<Record<string, string>> = { flow: "in", farm: "go" };
let homeIO: IntersectionObserver | null = null;
let homeAbort: AbortController | null = null;

/** Stops watching the blocks and drops their listeners (the page is left or drawn again). */
export function homeLeave(): void {
  homeIO?.disconnect();
  homeIO = null;
  homeAbort?.abort();
  homeAbort = null;
}

// Plays a demo again: the class goes and comes back in one frame, so its CSS animations restart (as the reel does). Not
// while the demo is still running.
function replay(el: HTMLElement, cls: string): void {
  if (reducedMotion()) return;
  if (el.getAnimations({ subtree: true }).some((a) => a.playState === "running")) return;
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
}

/** Watches the flow and the farm of the home page: once on entering the screen, then again on hover or tap. */
export function homeBind(): void {
  homeLeave();
  if (reducedMotion()) return;
  const abort = new AbortController();
  homeAbort = abort;
  const signal = abort.signal;
  const io: IntersectionObserver | null =
    "IntersectionObserver" in window
      ? new IntersectionObserver(
          (entries) =>
            entries.forEach((en) => {
              if (!en.isIntersecting) return;
              io?.unobserve(en.target);
              en.target.classList.add(DEMOS[en.target.id]);
            }),
          { threshold: 0.5 },
        )
      : null;
  homeIO = io;
  for (const [id, cls] of Object.entries(DEMOS)) {
    const el = document.getElementById(id);
    if (!el) continue;
    io?.observe(el);
    el.addEventListener(
      "pointerenter",
      (e) => {
        if (e.pointerType === "mouse") replay(el, cls);
      },
      { signal },
    );
    el.addEventListener(
      "pointerdown",
      (e) => {
        if (e.pointerType !== "mouse") replay(el, cls);
      },
      { signal },
    );
  }
}

/** Sets the CSS variables of every [data-css] element under root (the element itself included), with CSSOM. */
export function hydrate(root: ParentNode = document): void {
  const els = [...root.querySelectorAll<HTMLElement>("[data-css]")];
  if (root instanceof HTMLElement && root.matches("[data-css]")) els.unshift(root);
  for (const el of els) {
    for (const decl of (el.dataset.css ?? "").split(";")) {
      const i = decl.indexOf(":");
      if (i > 0) el.style.setProperty(decl.slice(0, i).trim(), decl.slice(i + 1).trim());
    }
  }
}

/** A skin change repaints the frames in place (variables and shape), without redrawing the page. */
export function frameSkins(): void {
  document.querySelectorAll<HTMLElement>("[data-frame]").forEach((el) => {
    el.dataset.css = frameCss();
    el.querySelectorAll<HTMLElement>("[data-shape]").forEach((w) => {
      w.dataset.shape = heroSkinOf().shape;
    });
    hydrate(el);
  });
}
