// The Auction page (public site): the house's items on the left with the categories and the search, the item's prices on the
// right, the buy lists beside them, and the comparison with the other houses of the region.
//
// Exports: renderAuction() (the page's markup) and initAuction() (its listeners: the items, the categories, the search and
// order, the quality, the house bar, the comparison and the list of more rows). The retry button is handled in app/events.ts.

import { redraw } from "@/scripts/app/redraw";
import { $, esc } from "@/scripts/lib/dom";
import { L, currentLang } from "@/scripts/lib/i18n";
import { icon } from "@/scripts/lib/icons";
import { lists, cur, has } from "@/scripts/lists/store";
import { lpEdge, lpPanel, lpRow, lpShut, panelState } from "@/scripts/lists/panel";
import {
  PAGE_SIZE,
  QUALITY,
  cash,
  exParts,
  foldAll,
  hoursAgo,
  live,
  num,
  setHouse,
  type HouseChoice,
  type Price,
  type LiveItem,
} from "@/scripts/data/live";
import { CATS, catCounts, inLiveCat, liveItem } from "@/scripts/data/catalogue";
import { houseBar, pctCell, pctPrice, priceNote, priceOf, rowsOf, settled } from "@/scripts/data/prices";
import type { List } from "@/scripts/lists/codec";
import { compareTable } from "./compare";
import { auction, type ListMode } from "./state";

const SORTS: readonly (readonly [string, string, string])[] = [
  ["", "Manual", "Manual"],
  ["name", "Nombre", "Name"],
  ["price", "Precio", "Price"],
  ["pct", "% del mercado", "% of market"],
];

interface Row {
  id: number;
  p: Price;
  i: LiveItem;
}

// Every item of the house the page lists: a search (any ";" part of either name), else a category or the best sellers;
// then the quality and the order.
function liveRows(m: Map<number, Price>): Row[] {
  const lang = currentLang();
  const parts = exParts(auction.find);
  let rows: Row[] = [...m].map(([id, p]) => ({ id, p, i: liveItem(id) }));
  if (parts.length)
    rows = rows.filter(({ i }) =>
      parts.some((p) => foldAll(i.es).includes(p) || foldAll(i.en).includes(p)),
    );
  else if (auction.listMode === "cats")
    rows = auction.cat ? rows.filter(({ i }) => inLiveCat(i, auction.cat)) : [];
  if (auction.quality !== "")
    rows = rows.filter(({ i }) => String(i.q) === auction.quality);
  if (auction.order === "name")
    rows.sort((a, b) => a.i[lang].localeCompare(b.i[lang], lang));
  else if (auction.order === "price") rows.sort((a, b) => a.p.min - b.p.min);
  else if (auction.order === "pct")
    rows.sort(
      (a, b) => (pctPrice(a.p) ?? Infinity) - (pctPrice(b.p) ?? Infinity),
    );
  else if (auction.listMode === "top" && !parts.length)
    rows.sort((a, b) => b.p.sales - a.p.sales);
  return rows;
}

// The category tree: the groups, and the subcategories of the open ones. Before the first house arrives every group shows.
function liveTree(n: Map<string, number>): string {
  const row = (key: string, name: string, sub: boolean): string => {
    const open = auction.opened.has(+key);
    return `<div class="tr${sub ? " sub" : ""}">${sub ? "" : `<button type="button" class="pm" data-open="${key}" aria-expanded="${open}" aria-label="${L("Abrir o cerrar", "Open or close")}: ${esc(name)}">${open ? "−" : "+"}</button>`}<button type="button" data-cat="${key}" aria-pressed="${key === auction.cat}"><span>${esc(name)}</span><small>${settled(String(n.get(key) ?? 0))}</small></button></div>`;
  };
  return `<div class="tree" data-keep="tree">${CATS.map(([es, en, subs], g) => {
    if (n.size && !n.get(String(g))) return "";
    return (
      row(String(g), L(es, en), false) +
      (auction.opened.has(g)
        ? subs
            .map(([se, sen], s) =>
              !n.size || n.get(`${g}/${s}`)
                ? row(`${g}/${s}`, L(se, sen), true)
                : "",
            )
            .join("")
        : "")
    );
  }).join("")}</div>`;
}

function liveBrowse(rows: Row[]): string {
  const { find, listMode, cat } = auction;
  if (
    !rows.length &&
    live.state === "loading" &&
    !live.shown &&
    (listMode === "top" || cat || find.trim())
  )
    return `<div class="li"><span class="wait line"></span></div>`.repeat(6);
  if (!rows.length)
    return `<p class="none">${find.trim() ? L("Ningún objeto coincide.", "No item matches.") : listMode === "cats" ? L("Elige una categoría para ver sus objetos.", "Choose a category to see its items.") : L("No hay objetos.", "No items.")}</p>`;
  const shown = rows.slice(0, auction.more);
  const rest = Math.min(rows.length - shown.length, PAGE_SIZE);
  return (
    shown.map(({ id, i, p }) => lpRow(id, i, p)).join("") +
    (rest > 0
      ? `<div class="li"><button type="button" data-do="more">${L(`Mostrar ${rest} más`, `Show ${rest} more`)}</button></div>`
      : "")
  );
}

// The item's panel: its name, the button that adds it to the open list, its facts, and the other houses of the region.
function livePanel(id: number | null): string {
  if (id === null)
    return `<p class="none">${L("Elige un objeto para ver sus precios.", "Choose an item to see its prices.")}</p>`;
  const lang = currentLang();
  const i = liveItem(id);
  const p = priceOf(id);
  const l = (lists[cur] as List | undefined) ?? null;
  const inList = Boolean(l && has(l, id));
  // Once it is in the open list, the button removes it again: the hidden words say so for a screen reader.
  const n = esc(l?.name ?? "");
  const add = inList
    ? `${L(`En «${n}»`, `In “${n}”`)}<span class="lp-sr">${L(", quitar", ", remove")}</span>`
    : l
      ? L(`Agregar a «${n}»`, `Add to “${n}”`)
      : L("Agregar a una lista", "Add to a list");
  // The box keeps its lines in every state: waiting, with prices, or without a price in this house.
  const facts: [string, string][] = [
    [L("Mínimo actual", "Current lowest"), settled(cash(p?.min))],
    [L("Mercado", "Market"), settled(cash(p?.mkt))],
    [L("% del mercado", "% of market"), settled(pctCell(p))],
    [L("Ofertas", "Offers"), settled(num(p?.listings, 0))],
    [L("Ventas por día", "Sales per day"), settled(num(p?.sales))],
    [
      L("Dato", "Data"),
      settled(
        p
          ? L(`hace ${hoursAgo(p.asOf)} h`, `${hoursAgo(p.asOf)} h ago`)
          : L("sin precio en esta casa", "no price in this house"),
      ),
    ],
  ];
  const factsHtml = `<dl class="box">${facts.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join("")}</dl>`;
  const other = auction.compareOn
    ? compareTable(id)
    : `<div class="row"><button type="button" data-do="compare">${L("Comparar con las otras casas de la región", "Compare with the other houses of the region")}</button></div>`;
  return `<div class="phead"><div class="it">${icon(i)}<h2 class="q${i.q}n">${esc(i[lang])}</h2></div><button class="main" type="button" data-tolist="${id}">${add}</button></div>${factsHtml}<h3>${L("Otras casas de la región", "Other houses of the region")}</h3>${other}`;
}

/** The Auction page's markup: the house bar, the browse column, the item's panel and the buy lists beside them. */
export function renderAuction(): string {
  const head = `<div class="head"><div><h1>${L("Ver subasta", "Browse auctions")}</h1>${priceNote()}</div>${houseBar(live.opt)}</div>`;
  // Another house still loading: the rows of the last one stay, with their numbers waiting (settled).
  const m = (live.shown && rowsOf(live.shown)) || new Map<number, Price>();
  const rows = liveRows(m);
  const open = !lpShut();
  const side = panelState().side;
  const qualities: [string, string][] = [
    ["", L("Todas", "All")],
    ...QUALITY.map(([k, es, en]): [string, string] => [k, L(es, en)]),
  ];
  const sideBox = `<div class="side">
          <input id="find" type="search" value="${esc(auction.find)}" autocomplete="off" placeholder="${L("Buscar un objeto", "Search for an item")}" aria-label="${L("Buscar un objeto", "Search for an item")}">
          <div class="seg wide" role="group" aria-label="${L("Lista", "List")}">${(
            [
              ["cats", L("Categorías", "Categories")],
              ["top", L("Más vendidos", "Best sellers")],
            ] as const
          )
            .map(
              ([k, n]) =>
                `<button type="button" data-mode="${k}" aria-pressed="${k === auction.listMode}">${n}</button>`,
            )
            .join("")}</div>
          ${auction.listMode === "cats" && !auction.find.trim() ? liveTree(catCounts(m)) : ""}
          <label class="inl end" for="quality">${L("Calidad", "Quality")}<select id="quality">${qualities.map(([k, t]) => `<option value="${k}"${k === auction.quality ? " selected" : ""}>${t}</option>`).join("")}</select></label>
          <label class="inl end" for="order">${L("Orden", "Order")}<select id="order">${SORTS.map((x) => `<option value="${x[0]}"${x[0] === auction.order ? " selected" : ""}>${L(x[1], x[2])}</option>`).join("")}</select></label>
          <div class="list" data-keep="list">${liveBrowse(rows)}</div></div>
`;
  const detail = `<div class="panel" id="detail">${livePanel(auction.picked)}</div>`;
  const beside = open ? lpPanel() : lpEdge();
  const parts =
    side === "left" ? [beside, sideBox, detail] : [sideBox, detail, beside];
  return `<section class="band tool">${head}<div class="browse ${side === "left" ? "lp-l" : "lp-r"} ${open ? "lp-open" : "lp-shut"}">${parts.join("")}</div></section>`;
}

/** The Auction page's listeners: the items, the categories, the search and order, the house bar, the comparison and more rows. */
export function initAuction(): void {
  document.addEventListener("click", (e) => {
    const b =
      e.target instanceof Element
        ? e.target.closest<HTMLButtonElement>("button")
        : null;
    if (!b) return;
    const d = b.dataset;
    if (d.pick) {
      auction.picked = Number(d.pick);
      auction.compareOn = false;
      redraw();
      $<HTMLElement>(`[data-pick="${auction.picked}"]`)?.focus({
        preventScroll: true,
      });
      if (window.innerWidth <= 820)
        $("#detail")?.scrollIntoView({ block: "start" });
    } else if (d.hpick) {
      const [k, v] = d.hpick.split(":");
      setHouse(k as keyof HouseChoice, v);
      redraw();
      $<HTMLElement>(`[data-hpick="${d.hpick}"]`)?.focus({
        preventScroll: true,
      });
    } else if (d.mode) {
      auction.listMode = d.mode as ListMode;
      redraw();
    } else if (d.open) {
      const key = Number(d.open);
      if (!auction.opened.delete(key)) auction.opened.add(key);
      redraw();
      $<HTMLElement>(`[data-open="${d.open}"]`)?.focus();
    } else if (d.cat) {
      auction.cat = d.cat;
      if (!d.cat.includes("/")) auction.opened.add(+d.cat);
      redraw();
      $<HTMLElement>(`[data-cat="${auction.cat}"]`)?.focus();
    } else if (d.do === "more") {
      auction.more += PAGE_SIZE;
      redraw(true);
    } else if (d.do === "compare") {
      auction.compareOn = true;
      redraw();
    }
  });
  document.addEventListener("input", (e) => {
    const t = e.target;
    if (!(t instanceof HTMLInputElement || t instanceof HTMLSelectElement))
      return;
    if (t.id === "find") {
      auction.find = t.value;
      auction.more = PAGE_SIZE;
      redraw(true);
    } else if (t.id === "quality") {
      auction.quality = t.value;
      auction.more = PAGE_SIZE;
      redraw(true);
    } else if (t.id === "order") {
      auction.order = t.value;
      auction.more = PAGE_SIZE;
      redraw(true);
    }
  });
}
