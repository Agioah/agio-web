// The buy list panel beside the Auction page: active list menu, inline list creation,
// item rows with quantity (- / +), remove, dashed drop zone, total, Copy for Agio, and fold toggle.
// Stored lists stay 100% compatible with the Lists page and Agio addon (quantities live separately).

import { redraw } from "@/scripts/app/redraw";
import { pageHref } from "@/scripts/app/view";
import { getQtyMap } from "@/scripts/auction/drag";
import { getQty, listTotals } from "@/scripts/auction/qty";
import { auction } from "@/scripts/auction/state";
import { $, esc } from "@/scripts/lib/dom";
import { L, nameIn } from "@/scripts/lib/i18n";
import { item } from "@/scripts/lib/icons";
import { store } from "@/scripts/lib/store";
import { cash, type LiveItem, type Price } from "@/scripts/data/live";
import { liveItem } from "@/scripts/data/catalogue";
import { pctCell, priceOf, settled } from "@/scripts/data/prices";
import { NAME_MAX, newGroup, text, type List } from "./codec";
import { count, cur, lists, refuseIfFull, saveOrWarn, setCur } from "./store";

type PanelSide = "left" | "right";
export interface PanelState {
  side: PanelSide;
  hidden: boolean | null;
  newOpen: boolean;
  name: string | null;
  pending: number | null;
  flash: number | null;
}

let state: PanelState | undefined;
export function panelState(): PanelState {
  if (!state) {
    const pref = store.get<{ side?: unknown; hidden?: unknown }>("listsPanel", {});
    state = {
      side: pref.side === "left" ? "left" : "right",
      hidden: typeof pref.hidden === "boolean" ? pref.hidden : null,
      newOpen: false,
      name: null,
      pending: null,
      flash: null,
    };
  }
  return state;
}

export const lpShut = (): boolean =>
  panelState().hidden ?? (typeof window !== "undefined" && window.innerWidth < 1100);

const lpSave = (): void => {
  store.set("listsPanel", {
    side: panelState().side,
    hidden: panelState().hidden,
  });
};

const lpIcon = (d: string, cls = "auc-i"): string =>
  `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;

const gripMini = (): string =>
  `<svg class="auc-grip-i" viewBox="0 0 12 16" aria-hidden="true"><circle cx="3.5" cy="3" r="1.2"/><circle cx="8.5" cy="3" r="1.2"/><circle cx="3.5" cy="8" r="1.2"/><circle cx="8.5" cy="8" r="1.2"/><circle cx="3.5" cy="13" r="1.2"/><circle cx="8.5" cy="13" r="1.2"/></svg>`;

const listDefault = (): string =>
  lists.length ? L("Lista nueva", "New list") : L("Mi lista", "My list");

// Kept for compatibility with any external import.
export function reveal(id: number): void {
  const row = $<HTMLElement>(`[data-lrow="${id}"]`);
  const box = $<HTMLElement>("#aucListScroll");
  if (!row || !box) return;
  const r = row.getBoundingClientRect();
  const b = box.getBoundingClientRect();
  box.scrollTop += r.top - b.top - (b.height - r.height) / 2;
}

// Kept for compatibility; Auction page uses quickAddItem().
export function toggleList(id: number, _from: "ladd" | "tolist"): void {
  const l = lists[cur] as List | undefined;
  if (!l) return;
  void id;
  redraw();
}

export function lpAdd(id: number, i: LiveItem): string {
  const nm = esc(nameIn(i));
  return `<button type="button" class="auc-row-add" data-ladd="${id}" aria-label="${L(`Agregar «${nm}»`, `Add “${nm}”`)}">${lpIcon("M12 5v14M5 12h14")}</button>`;
}

export function lpRow(id: number, i: LiveItem, p: Price): string {
  return `<div class="auc-row" data-auc-row="${id}"><button type="button" class="auc-row-main" data-pick="${id}">${item(i)}<span class="auc-row-price">${settled(cash(p.min))}</span><span class="auc-row-pct">${settled(pctCell(p))}</span></button>${lpAdd(id, i)}</div>`;
}

function newListForm(ps: PanelState): string {
  if (!ps.newOpen) return "";
  return `<form class="auc-new-form" id="lpForm">
    <input id="lpName" maxlength="${NAME_MAX}" value="${esc(ps.name ?? listDefault())}" autocomplete="off" aria-label="${L("Nombre de la lista", "List name")}" placeholder="${L("Nombre de la lista", "List name")}">
    <div class="auc-new-btns">
      <button class="main" type="submit">${L("Crear", "Create")}</button>
      <button type="button" data-lpcancel="cancel">${L("Cancelar", "Cancel")}</button>
    </div>
  </form>`;
}

function listMenu(): string {
  if (!auction.listMenuOpen) return "";
  if (!lists.length) {
    return `<div class="auc-list-menu" id="aucListMenu" role="menu">
      <p class="auc-menu-empty">${L("Sin listas todavía.", "No lists yet.")}</p>
    </div>`;
  }
  return `<div class="auc-list-menu" id="aucListMenu" role="menu">
    ${lists
      .map(
        (x, idx) =>
          `<button type="button" role="menuitem" class="auc-menu-opt${idx === cur ? " active" : ""}" data-lswitch="${idx}"><span>${esc(x.name)}</span><small>${count(x)}</small></button>`,
      )
      .join("")}
  </div>`;
}

/** The right-hand list panel of the Auction window (becomes bottom sheet on phone <= 720 px). */
export function lpPanel(): string {
  const ps = panelState();
  const l = (lists[cur] as List | undefined) ?? null;
  const qMap = getQtyMap();
  const listTitle = l ? esc(l.name) : L("Mi lista", "My list");

  let rowsHtml = "";
  let totalHtml = settled(cash(0));
  let missHtml = "";

  if (l) {
    const totals = listTotals(l, qMap, (id) => priceOf(id)?.min ?? null);
    totalHtml = settled(cash(totals.sum));
    if (totals.missing) {
      missHtml = `<p class="auc-list-miss">${settled(L(`faltan ${totals.missing} precios`, `${totals.missing} prices missing`))}</p>`;
    }
    const items = l.groups.flatMap((g) => g.items);
    rowsHtml = items
      .map((id) => {
        const i = liveItem(id);
        const p = priceOf(id);
        const qty = getQty(qMap, l.name, id);
        const nm = esc(nameIn(i));
        const flashCls = auction.flashId === id ? " auc-flash" : "";
        return `<div class="auc-lrow${flashCls}" data-lrow="${id}">
          <div class="auc-lrow-top">
            <button type="button" class="auc-lgrip" data-kb-grip="${id}" data-kb-source="list" aria-label="${L("Reordenar", "Reorder")} ${nm}">${gripMini()}</button>
            <button type="button" class="auc-lpick" data-lpick="${id}"><span class="auc-it">${item(i)}</span></button>
            <button type="button" class="auc-ldel quiet" data-lpdel="${id}" aria-label="${L("Quitar", "Remove")} ${nm}">×</button>
          </div>
          <div class="auc-lrow-sub">
            <div class="auc-qty" aria-label="${L("Cantidad", "Quantity")}">
              <button type="button" data-qty="dec:${id}" aria-label="${L("Restar uno", "Decrease quantity")}"${qty <= 1 ? " disabled" : ""}>−</button>
              <span>×${qty}</span>
              <button type="button" data-qty="inc:${id}" aria-label="${L("Sumar uno", "Increase quantity")}">+</button>
            </div>
            <span class="auc-lprice">${settled(cash(p ? p.min * qty : null))}</span>
          </div>
          <span class="auc-dup-badge" aria-hidden="true">+1</span>
        </div>`;
      })
      .join("");
  }

  const dropZone = `<div class="auc-dropzone" aria-hidden="true">${L("Suelta aquí", "Drop here")}</div>`;
  const removeHint = `<div class="auc-remove-hint" aria-hidden="true">${L("Suelta fuera para quitar", "Drop outside to remove")}</div>`;

  return `<aside class="auc-list-panel" id="lists" aria-label="${L("Lista de compra", "Buy list")}">
    <div class="auc-list-top">
      <div class="auc-list-sel-wrap">
        <button type="button" class="auc-list-btn" id="aucListBtn" data-auc-menu-toggle="1" aria-expanded="${auction.listMenuOpen}" aria-haspopup="menu">
          <span>${listTitle}</span>
          <span class="auc-caret" aria-hidden="true">▾</span>
        </button>
        ${listMenu()}
      </div>
      <div class="auc-list-top-btns">
        <button type="button" class="quiet auc-new-btn" data-lpnew="1" aria-label="${L("Nueva lista", "New list")}" title="${L("Nueva lista", "New list")}">${lpIcon("M12 5v14M5 12h14")}</button>
        <button type="button" class="quiet auc-fold-btn" data-lphide="hide" aria-label="${L("Ocultar listas de compra", "Hide buy lists")}" title="${L("Ocultar listas de compra", "Hide buy lists")}">${lpIcon("M9 6l6 6-6 6")}</button>
        <button type="button" class="quiet auc-sheet-close" data-auc-sheet="close" aria-label="${L("Cerrar", "Close")}">×</button>
      </div>
    </div>
    ${newListForm(ps)}
    <div class="auc-list-scroll" id="aucListScroll" data-keep="lpList">
      ${rowsHtml}
      ${dropZone}
    </div>
    ${removeHint}
    <div class="auc-list-foot">
      <p class="auc-total"><span>${L("Total", "Total")}</span><strong id="aucTotalValue">${totalHtml}</strong></p>
      ${missHtml}
      <button type="button" class="main auc-copy-btn" data-auc-copy="1"${l ? "" : " disabled"}>${L("Copiar para Agio", "Copy for Agio")}</button>
      <a class="auc-manage-link" href="${pageHref("listas")}">${L("Administrar listas", "Manage lists")}</a>
    </div>
  </aside>`;
}

/** Slim edge button when the list panel is folded. */
export function lpEdge(): string {
  const n = lists[cur] ? count(lists[cur]) : 0;
  return `<button type="button" class="auc-edge" id="lpShow" data-lpshow="show" aria-expanded="false" aria-label="${L(`Mostrar listas de compra (${n} objetos)`, `Show buy lists (${n} items)`)}">
    ${lpIcon("M15 6l-6 6 6 6")}
    <span class="auc-edge-txt">${L("Listas", "Lists")}</span>
    <b>${n}</b>
  </button>`;
}

/** Registers list panel listeners (fold/open, inline create, item pick). */
export function initPanel(): void {
  document.addEventListener("click", (e) => {
    const b = e.target instanceof Element ? e.target.closest<HTMLButtonElement>("button") : null;
    if (!b) return;
    const d = b.dataset;
    const ps = panelState();

    if (d.lphide) {
      ps.hidden = true;
      lpSave();
      redraw(true);
      $<HTMLElement>("#lpShow")?.focus({ preventScroll: true });
    } else if (d.lpshow) {
      ps.hidden = false;
      lpSave();
      redraw(true);
      $<HTMLElement>("#aucListBtn")?.focus({ preventScroll: true });
    } else if (d.lpnew) {
      ps.newOpen = !ps.newOpen;
      ps.name = null;
      auction.listMenuOpen = false;
      redraw(true);
      const f = $<HTMLInputElement>("#lpName");
      f?.focus();
      f?.select();
    } else if (d.lpcancel) {
      ps.newOpen = false;
      ps.name = null;
      redraw(true);
      $<HTMLElement>("#aucListBtn")?.focus({ preventScroll: true });
    } else if (d.lpick) {
      const id = Number(d.lpick);
      auction.picked = id;
      auction.compareOn = false;
      redraw(true);
      $<HTMLElement>(`[data-pick="${id}"]`)?.scrollIntoView({ block: "nearest" });
    }
  });

  document.addEventListener("input", (e) => {
    const t = e.target;
    if (t instanceof HTMLInputElement && t.id === "lpName") {
      panelState().name = t.value;
    }
  });

  document.addEventListener("submit", (e) => {
    const t = e.target;
    if (!(t instanceof HTMLFormElement) || t.id !== "lpForm") return;
    e.preventDefault();
    if (refuseIfFull()) return;
    const ps = panelState();
    const name = text(ps.name, listDefault());
    lists.push({ name, groups: [newGroup()] });
    setCur(lists.length - 1);
    ps.newOpen = false;
    ps.name = null;
    saveOrWarn();
    redraw(true);
    $<HTMLElement>("#aucListBtn")?.focus({ preventScroll: true });
  });
}
