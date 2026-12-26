// The sample window of the skins page and the home page, and the state the whole site shares about it: the hero's skin
// ("heroSkin") and the menu position of the window ("nav"). Both are kept in the browser, as the addon's choices are.
// Exports: ALL (the skins of the data file), isBuiltIn(s), heroSkin(), setHeroSkin(id), heroSkinOf(), NAVS, NavPos,
// NavIcon, isNavPos(v), navPos(), setNavPos(v), navItems(), navIcon(k), menuRow(), wnd(s), dots(list, on), minOf(i).
import { esc } from "@/scripts/lib/dom";
import { L, nameIn } from "@/scripts/lib/i18n";
import { store } from "@/scripts/lib/store";
import { S, money } from "@/scripts/lib/money";
import type { Item } from "@/scripts/lib/types";
import { ITEMS, BUILT_IN, SKINS } from "@/data/sample";
import { skinDisplayName } from "./catalog";
import { type Skin, skinOf, vars } from "./format";

/** The skins of the data file, as the page paints them. */
export const ALL: readonly Skin[] = SKINS.map((row) => skinOf(row));

/** Whether a skin is one of the nine that come with the addon. */
export const isBuiltIn = (s: Skin): boolean => BUILT_IN.includes(s.id ?? "");

// The hero's skin: one of the sample skins, "noche" when the stored id is unknown. Read on first use.
let hero: string | undefined;

/** The id of the skin the hero shows. */
export function heroSkin(): string {
  if (hero === undefined) {
    const v = store.get<string>("heroSkin", "noche");
    hero = ALL.some((s) => s.id === v) ? v : "noche";
  }
  return hero;
}

/** Chooses the hero's skin and keeps it. */
export function setHeroSkin(id: string): void {
  hero = id;
  store.set("heroSkin", id);
}

/** The skin the hero shows (the first sample skin when none matches). */
export function heroSkinOf(): Skin {
  return ALL.find((x) => x.id === heroSkin()) ?? ALL[0];
}

export type NavPos = "tabs" | "side" | "rail";
export type NavIcon = "cart" | "tag" | "target" | "gavel";

// The menu position of the sample window: the addon's three choices, in its order (welcome.js NAVS). It is one choice for
// the whole page; it is not part of a skin.
export const NAVS: readonly (readonly [NavPos, string, string])[] = [
  ["tabs", "Pestañas abajo", "Bottom tabs"],
  ["side", "Barra lateral", "Side bar"],
  ["rail", "Barra de iconos", "Icon bar"],
];

/** Whether a value is one of the menu positions. */
export function isNavPos(v: string): v is NavPos {
  return NAVS.some(([k]) => k === v);
}

let nav: NavPos | undefined;

/** The menu position of the sample window. */
export function navPos(): NavPos {
  if (nav === undefined) {
    const v = store.get<string>("nav", "tabs");
    nav = isNavPos(v) ? v : "tabs";
  }
  return nav;
}

/** Chooses the menu position and keeps it. */
export function setNavPos(v: NavPos): void {
  nav = v;
  store.set("nav", v);
}

// Items of the window's menu: icon, name, and the shorter name of the icon bar.
export function navItems(): [NavIcon, string, string][] {
  return [
    ["cart", L("Comprar", "Buy"), L("Comprar", "Buy")],
    ["tag", L("Vender", "Sell"), L("Vender", "Sell")],
    ["target", "Sniper", "Sniper"],
    ["gavel", L("Mis subastas", "My auctions"), L("Subastas", "Auctions")],
  ];
}

// The stroke icons of the addon (app.js).
const NAV_ICON: Readonly<Record<NavIcon, string>> = {
  cart: '<path d="M3 4h2l2.2 10.5h10.6L20 7H6.3"/><circle cx="9" cy="19" r="1.4"/><circle cx="17" cy="19" r="1.4"/>',
  tag: '<path d="M3 12V4h8l9 9-8 8z"/><circle cx="7.5" cy="8.5" r="1.3"/>',
  target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>',
  gavel: '<path d="M14 4l6 6M11 7l6 6M12.5 5.5l-6 6 3 3 6-6M8 13l-5 5 2 2 5-5M13 20h8"/>',
};

/** A stroke icon of the menu, as an svg. */
export function navIcon(k: NavIcon): string {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${NAV_ICON[k]}</svg>`;
}

/** The row of the menu choices, under the hero or the skins page. */
export function menuRow(): string {
  const pos = navPos();
  return `<div class="menu-row"><p class="note">${L("Menús", "Menus")}</p><div class="seg wide menu" role="group" aria-label="${L("Menús", "Menus")}">${NAVS.map(([k, es, en]) => `<button type="button" data-nav="${k}" aria-pressed="${k === pos}">${L(es, en)}</button>`).join("")}</div></div>`;
}

/** The price of a sample item. The sample rows always carry a minimum; the Item type leaves it optional. */
export const minOf = (i: Item): number => i.min ?? 0;

/** The sample window of a skin: its chrome, its menu, a small chart and the offers. */
export function wnd(s: Skin): string {
  const pos = navPos();
  const rows = [0, 2, 5, 6, 9]
    .map((n, i) => `<div class="ln${i ? "" : " on"}"><span>${esc(nameIn(ITEMS[n]))}</span><span>${money(minOf(ITEMS[n]))}</span></div>`)
    .join("");
  const offers = [[85, 98], [91, 105], [97, 112], [104, 120]]
    .map(([p, c], i) => `<div class="ln offer"><span class="${p < 100 ? "g" : "d"}">${p}%</span><span>${20 * (i + 1)}</span><span>${money(c * S)}</span><span class="bt">${L("Comprar", "Buy")}</span></div>`)
    .join("");
  const nav = (at: NavPos): string =>
    `<nav class="wnav ${at}" aria-hidden="true">${navItems()
      .map(([ic, name, short], i) => `<span class="${i ? "" : "on"}">${at === "tabs" ? "" : navIcon(ic)}${at === "rail" ? short : name}</span>`)
      .join("")}</nav>`;
  return `<div class="wnd" data-shape="${s.shape}" data-menu="${pos}" data-css="${vars(s)}"><b><i class="lg">A</i>${L("Casa de subastas", "Auction House")}</b><div class="wbody">${pos === "tabs" ? "" : nav(pos)}<div class="wmain"><div class="in"><div class="pn">${rows}</div><div class="pn"><div class="ln"><b>${esc(nameIn(ITEMS[0]))}</b><span class="d">${L("7 días", "7 days")}</span></div><svg class="wchart" viewBox="0 0 300 74" preserveAspectRatio="none" aria-hidden="true"><path class="area" d="M0 24 40 18 80 27 120 15 160 21 200 12 250 20 300 9 V74 H0 Z" fill="var(--a)" opacity=".12"/><path d="M0 24 40 18 80 27 120 15 160 21 200 12 250 20 300 9" fill="none" stroke="var(--a)" stroke-width="2"/><path d="M0 52 40 46 80 58 120 49 160 61 200 50 250 64 300 57" fill="none" stroke="var(--g)" stroke-width="2"/></svg>${offers}</div></div>${pos === "tabs" ? nav("tabs") : ""}</div></div></div>`;
}

/** The row of dots of the skins: each one is a button that chooses its skin in the hero. */
export function dots(list: readonly Skin[], on: string): string {
  return `<div class="dots">${list.map((s) => {
    const label = skinDisplayName(s);
    return `<button type="button" class="dot" data-skin="${s.id ?? ""}" data-css="${vars(s)}" aria-pressed="${s.id === on}" aria-label="${esc(label)}" title="${esc(label)}"><i></i></button>`;
  }).join("")}</div>`;
}
