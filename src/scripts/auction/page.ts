// The Auction page: one Agio window matching the Lists page (1240 px width, title bar with mark and single server picker),
// three equal-height scrollable areas (categories / best sellers, sortable items with in-place real detail, and the active
// buy list with compact single-line rows, drag-and-drop, quantities, inline list creation, undo, and copy for Agio).

import { redraw } from "@/scripts/app/redraw";
import { $, copy, esc } from "@/scripts/lib/dom";
import { L, currentTag, nameIn } from "@/scripts/lib/i18n";
import { item } from "@/scripts/lib/icons";
import { PAGE_SIZE, cash, exParts, foldAll, live, type LiveItem, type Price } from "@/scripts/data/live";
import { CATS, catCounts, inLiveCat, liveItem } from "@/scripts/data/catalogue";
import { pctCell, pctPrice, priceNote, rowsOf, settled } from "@/scripts/data/prices";
import { serverPicker } from "@/scripts/data/server-picker";
import { exportList, type List } from "@/scripts/lists/codec";
import { count, cur, has, lists, setCur } from "@/scripts/lists/store";
import { lpEdge, lpPanel, lpShut, panelState } from "@/scripts/lists/panel";
import { renderDetail } from "./detail";
import {
  applyUndoNow,
  initAuctionDrag,
  quickAddItem,
  removeListItem,
  shouldSuppressClick,
  singleTotals,
} from "./drag";
import { renderUndoBar } from "./actions";
import { loadQtyMap } from "./qty";
import { nextSort, sortAuctionRows, type SortCol } from "./sort";
import { auction, readAuctionUrl, writeAuctionUrl } from "./state";

interface Row {
  id: number;
  p: Price;
  i: LiveItem;
}

// Same geometric Agio mark as Lists (unique mask ID so it never clashes with the header or Lists).
const agioMark =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" class="auc-mark" width="20" height="20" fill="currentColor" aria-hidden="true" focusable="false"><mask id="agio-knock-auc" maskUnits="userSpaceOnUse" x="0" y="0" width="64" height="64"><rect width="64" height="64" fill="#fff"/><path d="M30,46L48.51,27.49" fill="none" stroke="#000" stroke-width="12"/></mask><path mask="url(#agio-knock-auc)" d="M30.83,6L33.17,6L54,56L45,56L32,24.8L19,56L10,56Z"/><path d="M17,46L30,46L48.51,27.49" fill="none" stroke="currentColor" stroke-width="7" stroke-linejoin="miter"/><path d="M42.15,22.54L57,19L53.46,33.85Z"/></svg>';

const gripIcon = (): string =>
  `<svg class="auc-grip-i" viewBox="0 0 12 16" aria-hidden="true"><circle cx="3.5" cy="3" r="1.2"/><circle cx="8.5" cy="3" r="1.2"/><circle cx="3.5" cy="8" r="1.2"/><circle cx="8.5" cy="8" r="1.2"/><circle cx="3.5" cy="13" r="1.2"/><circle cx="8.5" cy="13" r="1.2"/></svg>`;

const plusIcon = (inList: boolean): string =>
  `<svg class="auc-i" viewBox="0 0 24 24" aria-hidden="true"><path d="${inList ? "M5 12.5l4.5 4.5L19 7.5" : "M12 5v14M5 12h14"}"/></svg>`;

function liveRows(m: Map<number, Price>): Row[] {
  const parts = exParts(auction.find);
  let rows: Row[] = [...m].map(([id, p]) => ({ id, p, i: liveItem(id) }));
  if (parts.length) {
    rows = rows.filter(({ i }) =>
      parts.some((p) => foldAll(i.es).includes(p) || foldAll(i.en).includes(p)),
    );
  } else if (auction.listMode === "cats") {
    rows = auction.cat ? rows.filter(({ i }) => inLiveCat(i, auction.cat)) : [];
  }

  const tagged = rows.map((r) => ({
    ...r,
    name: nameIn(r.i),
    min: r.p.min,
    pct: pctPrice(r.p),
    sales: r.p.sales,
  }));
  return sortAuctionRows(
    tagged,
    auction.listMode,
    parts.length > 0,
    auction.sortCol,
    auction.sortDir,
    currentTag(),
  );
}

function renderCategories(n: Map<string, number>): string {
  const bestActive = auction.listMode === "top" && !auction.find.trim();
  const topBtn = `<button type="button" class="auc-cat-btn auc-top-btn" data-mode="top" aria-pressed="${bestActive}"><span>${L("Más vendidos", "Best sellers")}</span></button>`;

  const row = (key: string, name: string, sub: boolean): string => {
    const open = auction.opened.has(+key);
    const active = auction.listMode === "cats" && key === auction.cat && !auction.find.trim();
    return `<div class="auc-tr${sub ? " sub" : ""}">${
      sub
        ? ""
        : `<button type="button" class="auc-pm" data-open="${key}" aria-expanded="${open}" aria-label="${L("Abrir o cerrar", "Open or close")}: ${esc(name)}">${open ? "−" : "+"}</button>`
    }<button type="button" class="auc-cat-btn" data-cat="${key}" aria-pressed="${active}"><span>${esc(name)}</span><small>${settled(String(n.get(key) ?? 0))}</small></button></div>`;
  };

  const tree = CATS.map(([es, en, subs], g) => {
    if (n.size && !n.get(String(g))) return "";
    return (
      row(String(g), L(es, en), false) +
      (auction.opened.has(g)
        ? subs
            .map(([se, sen], s) =>
              !n.size || n.get(`${g}/${s}`) ? row(`${g}/${s}`, L(se, sen), true) : "",
            )
            .join("")
        : "")
    );
  }).join("");

  return `<aside class="auc-cats" data-keep="tree" aria-label="${L("Categorías", "Categories")}">
    <div class="auc-cat-scroll">${topBtn}${tree}</div>
  </aside>`;
}

function renderSortHead(): string {
  const col = (key: Exclude<SortCol, "">, label: string, cls = ""): string => {
    const active = auction.sortCol === key;
    const arrow = active ? (auction.sortDir === "asc" ? " ↑" : " ↓") : "";
    const ariaSort = active
      ? auction.sortDir === "asc"
        ? "ascending"
        : "descending"
      : "none";
    return `<button type="button" class="auc-sort-btn ${cls}" data-sort="${key}" aria-sort="${ariaSort}">${label}${arrow}</button>`;
  };
  return `<div class="auc-list-head" role="row">
    ${col("name", L("Objeto", "Item"), "col-item")}
    ${col("price", L("Precio", "Price"), "col-price")}
    ${col("pct", L("% merc", "% mkt"), "col-pct")}
    <span class="col-act" aria-hidden="true"></span>
  </div>`;
}

function renderItemRow(id: number, i: LiveItem, p: Price): string {
  const isPicked = id === auction.picked;
  const l = (lists[cur] as List | undefined) ?? null;
  const inL = Boolean(l && has(l, id));
  const nm = esc(nameIn(i));
  const ln = esc(l?.name ?? "");
  const addLabel = !l
    ? L(`Agregar «${nm}» a una lista`, `Add “${nm}” to a list`)
    : inL
      ? L(`«${nm}» ya está en «${ln}»`, `“${nm}” is already in “${ln}”`)
      : L(`Agregar «${nm}» a «${ln}»`, `Add “${nm}” to “${ln}”`);

  const rowHtml = `<div class="auc-row${isPicked ? " is-open" : ""}" data-auc-row="${id}">
    <button type="button" class="auc-grip" data-kb-grip="${id}" data-kb-source="auction" aria-label="${L("Mover", "Move")} ${nm}">${gripIcon()}</button>
    <button type="button" class="auc-row-main" data-pick="${id}" aria-expanded="${isPicked}">
      <span class="auc-it">${item(i)}</span>
      <span class="auc-row-nums">
        <span class="auc-row-price">${settled(cash(p.min))}</span>
        <span class="auc-row-pct">${settled(pctCell(p))}</span>
      </span>
    </button>
    <button type="button" class="auc-row-add${inL ? " in" : ""}" data-ladd="${id}" aria-label="${addLabel}">${plusIcon(inL)}</button>
  </div>`;

  return isPicked ? `${rowHtml}${renderDetail(id)}` : rowHtml;
}

function renderItems(rows: Row[]): string {
  const { find, listMode, cat } = auction;
  let body: string;
  if (!rows.length && live.state === "loading" && !live.shown && (listMode === "top" || cat || find.trim())) {
    body = `<div class="auc-row auc-skel"><span class="wait line"></span></div>`.repeat(8);
  } else if (!rows.length) {
    body = `<p class="auc-none">${
      find.trim()
        ? L("Ningún objeto coincide.", "No item matches.")
        : listMode === "cats"
          ? L("Elige una categoría para ver sus objetos.", "Choose a category to see its items.")
          : L("No hay objetos.", "No items.")
    }</p>`;
  } else {
    const shown = rows.slice(0, auction.more);
    const rest = Math.min(rows.length - shown.length, PAGE_SIZE);
    body =
      shown.map(({ id, i, p }) => renderItemRow(id, i, p)).join("") +
      (rest > 0
        ? `<div class="auc-more-wrap"><button type="button" class="auc-more-btn" data-do="more">${L(`Mostrar ${rest} más`, `Show ${rest} more`)}</button></div>`
        : "");
  }

  return `<div class="auc-items" role="region" aria-label="${L("Objetos en subasta", "Auction items")}">
    ${renderSortHead()}
    <div class="auc-items-scroll" id="aucItemsScroll" data-keep="list">${body}</div>
  </div>`;
}

function renderPhoneBar(): string {
  const l = (lists[cur] as List | undefined) ?? null;
  const n = l ? count(l) : 0;
  const totals = l
    ? singleTotals(l, (id) => {
        const m = live.shown ? rowsOf(live.shown) : null;
        return m?.get(id)?.min ?? null;
      })
    : { sum: 0 };
  const label = l ? esc(l.name) : L("Listas", "Lists");
  return `<button type="button" class="auc-phone-bar" id="aucPhoneBar" data-auc-sheet="toggle" aria-expanded="${auction.sheetOpen}">
    <span class="auc-pb-name">${label}</span>
    <span class="auc-pb-meta">${n} ${L("obj.", "items")} · ${settled(cash(totals.sum))}</span>
  </button>`;
}

/** The Auction page's markup: one Agio window matching Lists (1240 px width). */
export function renderAuction(): string {
  if (!auction.urlReady) readAuctionUrl();

  const m = (live.shown && rowsOf(live.shown)) || new Map<number, Price>();
  const rows = liveRows(m);
  const open = !lpShut();
  const side = panelState().side;
  const beside = open || auction.sheetOpen ? lpPanel() : lpEdge();

  const titleBar = `<header class="auc-titlebar">
    <div class="auc-brand">
      ${agioMark}
      <span class="auc-bar-title">${L("Subasta", "Auction")}</span>
    </div>
    <div class="auc-search-wrap">
      <input id="find" type="search" value="${esc(auction.find)}" autocomplete="off" placeholder="${L("Buscar objeto…", "Search item…")}" aria-label="${L("Buscar un objeto", "Search for an item")}">
    </div>
    <div class="auc-server-wrap">${serverPicker(live.opt)}</div>
  </header>`;

  const body = `<div class="auc-body${open ? " lp-open" : " lp-shut"}${side === "left" ? " lp-l" : " lp-r"}${auction.sheetOpen ? " sheet-open" : ""}">
    ${renderCategories(catCounts(m))}
    ${renderItems(rows)}
    ${beside}
  </div>`;

  const note = `<div class="auc-meta">
    ${renderUndoBar("phone")}
    ${priceNote()}
    <p class="auc-hint">${L("Haz clic en un objeto para ver sus precios y comparar entre casas, ordena tocando los encabezados y arrastra filas a tu lista para agregarlas o reordenarlas.", "Click any item to view its prices and compare across houses, sort by clicking column headers, and drag rows into your list to add or reorder them.")}</p>
  </div>`;

  return `<section class="band auc-band">
    <h1 class="auc-heading">${L("Subasta", "Auction")}</h1>
    <div class="auc-win">${titleBar}${body}</div>
    ${note}
    ${renderPhoneBar()}
    <div class="auc-sr" aria-live="polite" id="aucLive">${esc(auction.announcement)}</div>
  </section>`;
}

/** The Auction page's listeners. */
export function initAuction(): void {
  initAuctionDrag();

  document.addEventListener("click", (e) => {
    const target = e.target instanceof Element ? e.target : null;
    const b = target?.closest<HTMLButtonElement>("button");
    if (!b) return;
    const d = b.dataset;

    if (d.pick) {
      if (shouldSuppressClick()) return;
      const id = Number(d.pick);
      auction.picked = auction.picked === id ? null : id;
      auction.compareOn = false;
      writeAuctionUrl();
      redraw(true);
      $<HTMLElement>(`[data-pick="${id}"]`)?.focus({ preventScroll: true });
    } else if (d.closeDetail) {
      const prev = auction.picked;
      auction.picked = null;
      auction.compareOn = false;
      writeAuctionUrl();
      redraw(true);
      if (prev !== null) $<HTMLElement>(`[data-pick="${prev}"]`)?.focus({ preventScroll: true });
    } else if (d.sort) {
      const next = nextSort(auction.sortCol, auction.sortDir, d.sort as Exclude<SortCol, "">);
      auction.sortCol = next.col;
      auction.sortDir = next.dir;
      writeAuctionUrl();
      redraw(true);
      $<HTMLElement>(`[data-sort="${d.sort}"]`)?.focus({ preventScroll: true });
    } else if (d.mode) {
      auction.listMode = d.mode as "cats" | "top";
      auction.find = "";
      auction.more = PAGE_SIZE;
      writeAuctionUrl();
      redraw();
    } else if (d.open) {
      const key = Number(d.open);
      if (!auction.opened.delete(key)) auction.opened.add(key);
      redraw(true);
      $<HTMLElement>(`[data-open="${d.open}"]`)?.focus({ preventScroll: true });
    } else if (d.cat) {
      auction.cat = d.cat;
      auction.listMode = "cats";
      auction.find = "";
      auction.more = PAGE_SIZE;
      if (!d.cat.includes("/")) auction.opened.add(+d.cat);
      writeAuctionUrl();
      redraw();
      $<HTMLElement>(`[data-cat="${auction.cat}"]`)?.focus({ preventScroll: true });
    } else if (d.do === "more") {
      auction.more += PAGE_SIZE;
      redraw(true);
    } else if (d.do === "compare") {
      auction.compareOn = true;
      redraw(true);
    } else if (d.ladd) {
      quickAddItem(Number(d.ladd));
    } else if (d.tolist) {
      quickAddItem(Number(d.tolist));
    } else if (d.lpdel) {
      removeListItem(Number(d.lpdel));
    } else if (d.aucUndo) {
      applyUndoNow();
    } else if (d.aucSheet) {
      auction.sheetOpen = d.aucSheet === "close" ? false : !auction.sheetOpen;
      redraw(true);
    } else if (d.aucCopy) {
      const l = lists[cur] as List | undefined;
      if (l) {
        void copy(exportList(l, loadQtyMap()[l.name]), L(`Lista «${l.name}» copiada para Agio.`, `List “${l.name}” copied for Agio.`));
      }
    } else if (d.lswitch) {
      setCur(Number(d.lswitch));
      auction.listMenuOpen = false;
      panelState().newOpen = false;
      redraw(true);
      $<HTMLElement>("#aucListBtn")?.focus({ preventScroll: true });
    } else if (d.aucMenuToggle) {
      auction.listMenuOpen = !auction.listMenuOpen;
      redraw(true);
    }
  });

  document.addEventListener("input", (e) => {
    const t = e.target;
    if (!(t instanceof HTMLInputElement) || t.id !== "find") return;
    auction.find = t.value;
    auction.more = PAGE_SIZE;
    writeAuctionUrl();
    redraw(true);
  });
}
