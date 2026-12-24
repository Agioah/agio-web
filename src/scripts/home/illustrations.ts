// The six sample windows of the home reel, drawn in HTML in the hero's skin and menu: buy, sell, sniper, buy lists,
// mail (with the alts tab) and profession, plus the finder and the alts. Every text comes from texts.ts (tx).
// Exports: ReelKey, reelFigs(skin), roll(digits) (the rolling digits, CSS only), itemByName(es), it(es).
import { esc } from "@/scripts/lib/dom";
import { G, S, money } from "@/scripts/lib/money";
import { currentLang } from "@/scripts/lib/i18n";
import { icon, item } from "@/scripts/lib/icons";
import type { Item } from "@/scripts/lib/types";
import { ITEMS } from "@/data/sample";
import type { Skin } from "@/scripts/skins/format";
import { vars } from "@/scripts/skins/format";
import { minOf, navIcon, navPos, type NavIcon, type NavPos } from "@/scripts/skins/window";
import { tx } from "./texts";

export type ReelKey = "buy" | "sell" | "sn" | "list" | "mail" | "alts" | "finder" | "prof";

// A sample item by its Spanish name (the sample rows always exist; a missing one is a programming error).
export const itemByName = (es: string): Item => {
  const i = ITEMS.find((x) => x.es === es);
  if (!i) throw new Error(`Unknown sample item: ${es}`);
  return i;
};

// An item row: the addon's icon with its quality frame, and the name in its quality colour.
export const it = (es: string): string => `<span class="ill-it">${item(itemByName(es))}</span>`;

// The tabs of each window: [icon or none, full name key, short name key, hidden when narrow, narrow name key].
type TabSpec = readonly [NavIcon | null, string, string, boolean?, string?];
const TABS: Readonly<Record<"ah" | "mail" | "prof", readonly TabSpec[]>> = {
  ah: [
    ["cart", "tab.buy", "tab.buy"],
    ["tag", "tab.sell", "tab.sell"],
    ["target", "tab.sniper", "tab.sniper"],
    ["gavel", "tab.mine", "tab.mineShort"],
  ],
  mail: [
    [null, "tab.letters", "tab.letters"],
    [null, "tab.send", "tab.send"],
    [null, "tab.alts", "tab.alts"],
  ],
  prof: [
    [null, "tab.profit", "tab.profit"],
    [null, "tab.craft", "tab.craftShort", false, "tab.craftShort"],
    [null, "tab.mats", "tab.mats", true],
    [null, "tab.cd", "tab.cd", true],
    [null, "tab.unknown", "tab.unknown", true],
  ],
};

// A tab's label: the addon's full name, or the short one where the window is narrow (`narrow`) or the icon bar is used (`short`).
const illNav = (pos: NavPos, tabs: readonly TabSpec[], on: number): string =>
  `<nav class="wnav ${pos}" aria-hidden="true">${tabs
    .map(([ic, k, short, small, narrow], i) => {
      const cls = [i === on ? "on" : "", small ? "ill-s" : ""].join(" ").trim();
      const label =
        pos === "rail"
          ? tx(short)
          : narrow
            ? `<span class="ill-long">${tx(k)}</span><span class="ill-narrow">${tx(narrow)}</span>`
            : tx(k);
      return `<span class="${cls}">${pos === "tabs" || !ic ? "" : navIcon(ic)}${label}</span>`;
    })
    .join("")}</nav>`;

// The sample window's chrome around a body. `tabs` is null for a window without tabs; `on` is the active tab (-1 for none).
// `foot` is an optional line under the body. The body keeps its own height, so the window is as tall as its content.
const illWin = (s: Skin, title: string, tabs: readonly TabSpec[] | null, on: number, body: string, foot = ""): string => {
  const pos = navPos();
  const nav = tabs ? illNav(pos, tabs, on) : "";
  return `<div class="wnd ill-wnd" data-shape="${s.shape}" data-menu="${pos}" data-css="${vars(s)}"><b><i class="lg">A</i>${title}</b><div class="wbody">${pos === "tabs" ? "" : nav}<div class="wmain"><div class="in">${body}</div>${foot}${pos === "tabs" ? nav : ""}</div></div></div>`;
};

const figure = (cls: string, label: string, win: string): string =>
  `<figure class="ill ${cls}" role="img" aria-label="${esc(label)}">${win}</figure>`;

/** Rolling digits: each digit is a column of 0-9 that rolls up to its value (CSS only, see ill-roll). */
export const roll = (digits: string): string =>
  [...digits]
    .map((d) => `<span class="ill-col"><span class="ill-strip" data-css="--to:${d}">${"0123456789".split("").map((n) => `<i>${n}</i>`).join("")}</span></span>`)
    .join("");

const CHART = {
  mkt: "M0 40 L30 34 L60 46 L90 22 L120 30 L150 18 L180 26 L210 14 L240 30 L270 20 L300 28",
  min: "M0 62 L30 58 L60 66 L90 50 L120 60 L150 52 L180 44 L210 58 L240 50 L270 56 L300 48",
};
const winChart = `<svg class="ill-chart" viewBox="0 0 300 90" preserveAspectRatio="none" aria-hidden="true"><path class="ill-area" d="${CHART.mkt} V90 H0 Z"/><path class="ill-line ill-mkt" d="${CHART.mkt}"/><path class="ill-line ill-min" d="${CHART.min}"/></svg>`;

// The item list of a side panel; the first row is the chosen one and always shows.
const winItems = (names: readonly string[]): string =>
  names.map((n, i) => `<div class="ln${i ? "" : " on"}">${it(n)}<span>${money(minOf(itemByName(n)))}</span></div>`).join("");

const illBuy = (s: Skin): string => {
  const offers: readonly (readonly [number, number, number, number, number])[] = [
    [86, 2, 20, 9900, 20500],
    [91, 3, 20, 10500, 8500],
    [91, 1, 40, 10500, 17000],
    [93, 4, 80, 10700, 18000],
  ];
  const cells = ([p, v, q, u, g]: readonly number[]): string =>
    `<span class="${p < 100 ? "g" : "d"}">${p}%</span><span class="ill-s">${v}</span><span class="ill-s">${q}</span><span>${money(u)}</span><span class="g">+${money(g)}</span>`;
  const btn = `<span class="ill-btn"><span class="ill-b1">${tx("btn.buy")}</span><span class="ill-b2">${tx("btn.confirm")}</span></span>`;
  const head = `<div class="ill-r ill-hdr"><span>${tx("col.mkt")}</span><span class="ill-s">${tx("col.sellers")}</span><span class="ill-s">${tx("col.qty")}</span><span>${tx("col.unit")}</span><span>${tx("col.profit")}</span><span></span></div>`;
  const rows = offers
    .map((o, i) =>
      i
        ? `<div class="ill-r">${cells(o)}<span>${btn}</span></div>`
        : `<div class="ill-slot"><div class="ill-r ill-best">${cells(o)}<span>${btn}</span></div><span class="ill-done">${tx("buy.done")}</span></div>`,
    )
    .join("");
  const body = `<div class="pn ill-side"><div class="ill-hd">${tx("buy.items")}</div>${winItems(["Tela rúnica", "Mena de torio", "Hierro negro", "Loto negro"])}</div>
      <div class="ill-main"><div class="ill-h">${it("Tela rúnica")}<span class="ill-m">${tx("buy.range")}</span></div>
      <div class="ill-legend"><span class="ill-k1">${tx("buy.min")}</span><span class="ill-k2">${tx("buy.market")}</span></div>${winChart}
      <div class="pn ill-tb">${head}${rows}</div></div>`;
  return figure("ill-buy", tx("f.buy.a"), illWin(s, tx("win.ah"), TABS.ah, 0, body));
};

const illSell = (s: Skin): string => {
  const form = `<div class="ill-fh">${it("Polvo ilusorio")}</div><div class="ill-form"><div><small>${tx("sell.qty")}</small><b>30</b></div><div><small>${tx("sell.unit")}</small><b class="ill-price"><span class="ill-ph">—</span><span class="ill-pv">${money(13500)}</span></b></div><div><small>${tx("sell.dur")}</small><b>8h</b></div></div>`;
  const warn = `<div class="ill-warn"><span>${tx("sell.warn")}</span>${money(14200)}</div>`;
  const comp: readonly (readonly [number, number, number, number])[] = [
    [93, 3, 12, 13500],
    [97, 1, 8, 14100],
    [100, 2, 6, 14500],
    [104, 1, 20, 15100],
  ];
  const rows = comp
    .map(([p, v, q, u]) => `<div class="ill-r"><span class="g">${p}%</span><span class="ill-s">${v}</span><span class="ill-s">${q}</span><span>${money(u)}</span></div>`)
    .join("");
  const head = `<div class="ill-r ill-hdr"><span>${tx("col.mkt")}</span><span class="ill-s">${tx("col.sellers")}</span><span class="ill-s">${tx("col.qty")}</span><span>${tx("col.unit")}</span></div>`;
  const body = `<div class="pn ill-side"><div class="ill-hd">${tx("buy.items")}</div>${winItems(["Polvo ilusorio", "Tela rúnica", "Hierro negro", "Seda de araña"])}</div>
      <div class="ill-main">${form}${warn}<div class="ill-hd">${tx("sell.comp")}</div><div class="pn ill-tb">${head}${rows}</div></div>`;
  return figure("ill-sell", tx("f.sell.a"), illWin(s, tx("win.ah"), TABS.ah, 1, body));
};

const illSn = (s: Skin): string => {
  const found: readonly (readonly [string, number, number])[] = [
    ["Tela rúnica", 85, 2400],
    ["Hierro negro", 93, 6200],
    ["Loto negro", 93, 5 * G + 40 * S],
    ["Esmeralda enorme", 94, 2 * G + 20 * S],
  ];
  // The percentage column is the first to go when the window is narrow, so the names keep their width.
  const rows = found
    .map(([n, p, g], i) => `<div class="ill-r ill-drop" data-css="--i:${i}">${it(n)}<span class="g ill-s">${p}%</span><span>${money(minOf(itemByName(n)))}</span><span class="g">+${money(g)}</span></div>`)
    .join("");
  const head = `<div class="ill-r ill-hdr"><span>${tx("col.item")}</span><span class="ill-s">${tx("col.mkt")}</span><span>${tx("col.unit")}</span><span>${tx("col.profit")}</span></div>`;
  const body = `<div class="pn ill-side ill-sn-side"><div class="ill-kv"><span>${tx("sn.max")}</span><b>80%</b></div><span class="ill-chip">${tx("sn.run")}</span></div>
      <div class="ill-main"><div class="ill-h"><b>${tx("sn.title")}</b><span class="ill-m">${tx("sn.gangs")} 4</span></div><div class="pn ill-tb">${head}${rows}</div></div>`;
  return figure("ill-sn", tx("f.sn.a"), illWin(s, tx("win.ah"), TABS.ah, 2, body));
};

const illList = (s: Skin): string => {
  const row = (n: string, p: string): string => `<div class="ln">${it(n)}<span>${p}</span></div>`;
  const added = `<div class="ln ill-new">${it("Frasco de titanes")}<span class="ill-price"><span class="ill-ph">—</span><span class="ill-pv">${money(35 * G)}</span></span></div>`;
  const body = `<div class="ill-main"><div class="ill-hd">${tx("list.g1")}</div>${row("Loto negro", money(88 * G))}${row("Mena de torio", money(1 * G + 95 * S))}${added}
      <div class="ill-hd">${tx("list.g2")}</div>${row("Tela rúnica", money(98 * S))}</div>`;
  return figure("ill-list", tx("f.list.a"), illWin(s, tx("win.list"), null, -1, body, `<div class="ill-wfoot">${tx("list.foot")}</div>`));
};

const illMail = (s: Skin): string => {
  // Sales bring gold, so they add to the total. Purchases bring items: they show the item and how many.
  const letters: readonly (readonly [kind: "sale" | "buy", name: string, value: number])[] = [
    ["sale", "Hierro negro", 8 * G + 40 * S],
    ["buy", "Mena de torio", 4],
    ["sale", "Seda de araña", 14 * G],
    ["buy", "Cuero rugoso", 2],
  ];
  const lang = currentLang();
  const total = letters.reduce((t, [kind, , v]) => (kind === "sale" ? t + v : t), 0);
  const rows = letters
    .map(([kind, n, v], i) => {
      const value = kind === "sale" ? money(v) : `${icon(itemByName(n))}<span class="ill-qty">×${v}</span>`;
      return `<div class="ln"><span class="ill-subj">${tx(kind === "sale" ? "mail.sale" : "mail.buy")}: ${esc(itemByName(n)[lang])}</span><span class="ill-val">${value}</span><span class="ill-got" data-css="--i:${i}">${tx("mail.got")}</span></div>`;
    })
    .join("");
  const gold = String(Math.floor(total / G));
  const silver = String(Math.floor((total % G) / S)).padStart(2, "0");
  const copper = String(total % S).padStart(2, "0");
  const body = `<div class="ill-main"><div class="ill-h"><b>${tx("win.mail")}</b><span class="ill-m">${tx("mail.sub")}</span></div>${rows}
      <div class="ill-foot"><span>${tx("mail.total")}</span><span class="money">${roll(gold)}<i>g</i> ${roll(silver)}<i class="s">s</i> ${roll(copper)}<i class="c">c</i></span></div></div>`;
  return figure("ill-mail", tx("f.mail.a"), illWin(s, tx("win.correo"), TABS.mail, 0, body));
};

const illProf = (s: Skin): string => {
  // Each recipe's cost is the sum of its materials' prices; its sale is the product's price. Rows are sorted by profit.
  const RECIPES: readonly (readonly [string, readonly (readonly [string, number])[]])[] = [
    ["Capa de seda de araña", [["Seda de araña", 2]]],
    ["Bolsa de tela rúnica", [["Tela rúnica", 2]]],
    ["Pantalones de lino", [["Tela de lino", 4]]],
    ["Guantes de lino", [["Tela de lino", 2]]],
  ];
  const recipes = RECIPES.map(([n, mats]) => {
    const cost = mats.reduce((t, [m, q]) => t + minOf(itemByName(m)) * q, 0);
    const sale = minOf(itemByName(n));
    return { n, cost, sale, profit: sale - cost };
  }).sort((a, b) => b.profit - a.profit);
  // The page first shows them in the reverse order, then each row slides to its place.
  const start = RECIPES.map(([n]) => n).reverse();
  const rows = recipes
    .map(
      (r, j) =>
        `<div class="ill-r ill-pr" data-css="--from:${(start.indexOf(r.n) - j) * 30}px"><span class="ill-it">${item(itemByName(r.n))}</span><span class="ill-s">${money(r.cost)}</span><span class="ill-s">${money(r.sale)}</span><span class="g">+${money(r.profit)}${j ? "" : ` <em class="ill-tag" title="${tx("prof.best")}"><span class="ill-tag-word">${tx("prof.best")}</span><span class="ill-tag-star" aria-hidden="true">★</span></em>`}</span></div>`,
    )
    .join("");
  const head = `<div class="ill-r ill-hdr"><span>${tx("col.recipe")}</span><span class="ill-s">${tx("col.cost")}</span><span class="ill-s">${tx("col.sale")}</span><span>${tx("col.profit")}</span></div>`;
  const body = `<div class="ill-main"><div class="ill-hd">${tx("prof.cat")}</div><div class="pn ill-tb ill-tb-prof">${head}${rows}</div></div>`;
  return figure("ill-prof", tx("f.prof.a"), illWin(s, tx("win.prof"), TABS.prof, 0, body));
};

// Alts (Correo, tab Alts): where each bag item goes, by the addon's order: item, category, search, then the market alt.
// Demo: the market alt takes everything; a category goes to Venka, then one item to Sorin. Base state: all three levels.
const illAlts = (s: Skin): string => {
  const plan: readonly (readonly [string, string, string, string])[] = [
    ["Tela rúnica", "ill-step1", "Venka", "alts.cat"],
    ["Tela de lino", "ill-step1", "Venka", "alts.cat"],
    ["Mena de torio", "ill-step2", "Sorin", "alt.item"],
    ["Hierro negro", "", "", ""],
    ["Cuero rugoso", "", "", ""],
  ];
  const rows = plan
    .map(([n, step, alt, why]) => {
      const to = alt
        ? `<span class="ill-to"><span class="ill-m1">Brumalt</span><span class="ill-m2">${alt}</span></span>`
        : `<span class="ill-to"><span>Brumalt</span></span>`;
      const reason = alt
        ? `<span class="ill-why"><span class="ill-m1">${tx("alts.mkt")}</span><span class="ill-m2">${tx(why)}</span></span>`
        : `<span class="ill-why"><span>${tx("alts.mkt")}</span></span>`;
      return `<div class="ill-r ill-ar${step ? " " + step : ""}"><span class="ill-it">${it(n)}</span>${to}${reason}</div>`;
    })
    .join("");
  const alts = `<div class="ill-altl"><div class="ln on"><span>Brumalt</span><span class="ill-tagmk">${tx("alts.star")}</span></div><div class="ln"><span>Venka</span><span>${tx("alts.rule")}</span></div><div class="ln"><span>Sorin</span><span>${tx("alts.rule")}</span></div></div>`;
  const body = `<div class="ill-main"><div class="ill-h"><b>${tx("tab.alts")}</b><span class="ill-m">${tx("alts.sub")}</span></div><div class="ill-altsb">${alts}<div class="pn ill-tb ill-tb-alts"><div class="ill-r ill-hdr"><span>${tx("alt.item")}</span><span>${tx("alt.to")}</span><span>${tx("alt.why")}</span></div>${rows}</div></div></div>`;
  return figure("ill-alts", tx("f.alts.a"), illWin(s, tx("win.correo"), TABS.mail, 2, body));
};

// The item finder: owned items only, by character and by source (the finder's sources), no prices.
// Demo: the box types "runi" (the list shows Tela rúnica), then "; lino" and Tela de lino comes in. Base state: both.
const illFinder = (s: Skin): string => {
  const src = (list: readonly (readonly [string, number])[]): string => list.map(([k, n]) => `${tx(`fin.${k}`)} ${n}`).join(" · ");
  const who: readonly (readonly [string, readonly (readonly [string, number])[]])[] = [
    ["Brumalt", [["bag", 12], ["bank", 40]]],
    ["Venka", [["bag", 3], ["mail", 5]]],
    ["Sorin", [["auction", 8]]],
  ];
  const details =
    who.map(([c, l]) => `<div class="ill-det"><span>${c}</span><span>${src(l)}</span></div>`).join("") +
    `<div class="ill-det ill-dtot"><span>${tx("fin.total")}</span><span>68 ${tx("fin.units")}</span></div>`;
  const row = (n: string, units: number, cls: string): string =>
    `<div class="ill-r ill-fr${cls ? " " + cls : ""}">${it(n)}<span class="g">${units} ${tx("fin.units")}</span></div>`;
  const count = `<span class="ill-cnt"><span class="ill-c1">1</span><span class="ill-c2">2</span></span>`;
  const body = `<div class="ill-main"><div class="ill-box"><span class="ill-q1">runi</span><span class="ill-q2">runi; lino</span></div><div class="ill-h"><b>${tx("fin.owned")} · ${count}</b></div><div class="pn ill-tb ill-tb-fin">${row("Tela rúnica", 52 + 8 + 8, "")}${details}${row("Tela de lino", 40, "ill-fadd")}</div></div>`;
  return figure("ill-finder", tx("f.finder.a"), illWin(s, tx("win.finder"), null, -1, body, `<div class="ill-foot"><span>${tx("fin.keys")}</span></div>`));
};

/** The eight windows of the reel, drawn in the given skin. */
export function reelFigs(s: Skin): Readonly<Record<ReelKey, string>> {
  return {
    buy: illBuy(s),
    sell: illSell(s),
    sn: illSn(s),
    list: illList(s),
    mail: illMail(s),
    alts: illAlts(s),
    finder: illFinder(s),
    prof: illProf(s),
  };
}
