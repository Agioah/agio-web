// The buy lists beside the Auction page: the open list (the same one as on the Lists page) in a panel on the right or the left,
// which can be hidden. The side and the hidden state are kept in this browser; without a choice the width decides: hidden
// under 1100 px, open above.
//
// Exports: panelState() (side, hidden, new-list form, the item waiting for a new list, the item flashing), lpShut(),
// lpAdd(id, item), lpRow(id, item, price), lpPanel(), lpEdge(), toggleList(id, from) and initPanel() (its listeners).

import { redraw } from "@/scripts/app/redraw";
import { pageHref } from "@/scripts/app/view";
import { auction } from "@/scripts/auction/state";
import { $, esc, toast } from "@/scripts/lib/dom";
import { L, currentLang } from "@/scripts/lib/i18n";
import { item } from "@/scripts/lib/icons";
import { store } from "@/scripts/lib/store";
import { cash, type LiveItem, type Price } from "@/scripts/data/live";
import { liveItem } from "@/scripts/data/catalogue";
import { priceOf, pctCell, settled } from "@/scripts/data/prices";
import { NAME_MAX, newGroup, text, type List } from "./codec";
import {
  count,
  cur,
  drop,
  has,
  lists,
  refuseIfFull,
  saveOrWarn,
  setCur,
} from "./store";

type PanelSide = "left" | "right";
export interface PanelState {
  side: PanelSide;
  hidden: boolean | null;
  newOpen: boolean;
  name: string | null;
  pending: number | null;
  flash: number | null;
}

// Read from the store on first use, so that importing this module touches no storage.
let state: PanelState | undefined;
export function panelState(): PanelState {
  if (!state) {
    const pref = store.get<{ side?: unknown; hidden?: unknown }>(
      "listsPanel",
      {},
    );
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

// Without a browser (the build) the width is unknown: the panel is open, as on a wide screen.
export const lpShut = (): boolean =>
  panelState().hidden ??
  (typeof window !== "undefined" && window.innerWidth < 1100);
const lpSave = (): void => {
  store.set("listsPanel", {
    side: panelState().side,
    hidden: panelState().hidden,
  });
};
const lpIcon = (d: string, cls = "lp-i"): string =>
  `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const listDefault = (): string =>
  lists.length ? L("Lista nueva", "New list") : L("Mi lista", "My list");
// The new-list form shows when it is asked for, and always while there is no list.
const lpForm = (): boolean => panelState().newOpen || !lists.length;

// Scrolls the panel's list so that the row is in its middle. Only the list moves, not the page.
export function reveal(id: number): void {
  const row = $<HTMLElement>(`[data-lrow="${id}"]`);
  const box = $<HTMLElement>(`[data-keep="lpList"]`);
  if (!row || !box) return;
  const r = row.getBoundingClientRect();
  const b = box.getBoundingClientRect();
  box.scrollTop += r.top - b.top - (b.height - r.height) / 2;
}

// An added item is marked for a moment, by colour (no motion, so reduced motion loses nothing). A hidden panel says in a toast
// which list the item went to.
function marked(id: number, name: string): void {
  const ps = panelState();
  ps.flash = id;
  setTimeout(() => {
    if (ps.flash === id) ps.flash = null;
    $(".lp-flash")?.classList.remove("lp-flash");
  }, 1600);
  if (lpShut()) toast(L(`Agregado a «${name}».`, `Added to “${name}”.`));
}

// The item's button and its "+" add it to the open list, or remove it when it is there. With no list yet, the item waits while
// the panel asks the name of the new list.
export function toggleList(id: number, from: "ladd" | "tolist"): void {
  const ps = panelState();
  const l = lists[cur] as List | undefined;
  if (!l) {
    ps.pending = id;
    ps.name = null;
    if (lpShut()) {
      ps.hidden = false;
      lpSave();
    }
    redraw();
    const f = $<HTMLInputElement>("#lpName");
    f?.focus();
    f?.select();
    return;
  }
  if (has(l, id)) {
    drop(l, id);
    saveOrWarn();
    redraw();
  } else {
    l.groups[0].items.push(id);
    saveOrWarn();
    marked(id, l.name);
    redraw();
    if (!lpShut()) reveal(id);
  }
  $<HTMLElement>(
    from === "ladd" ? `[data-ladd="${id}"]` : `[data-tolist="${id}"]`,
  )?.focus({ preventScroll: true });
}

/** The "+" of an auction row: adds the item to the open list, or shows a check when it is there. */
export function lpAdd(id: number, i: LiveItem): string {
  const l = (lists[cur] as List | undefined) ?? null;
  const inL = Boolean(l && has(l, id));
  const nm = esc(i[currentLang()]);
  const ln = esc(l?.name ?? "");
  const label = !l
    ? L(`Agregar «${nm}» a una lista`, `Add “${nm}” to a list`)
    : inL
      ? L(`Quitar «${nm}» de «${ln}»`, `Remove “${nm}” from “${ln}”`)
      : L(`Agregar «${nm}» a «${ln}»`, `Add “${nm}” to “${ln}”`);
  return `<button type="button" class="lp-add${inL ? " in" : ""}" data-ladd="${id}" aria-label="${label}">${lpIcon(inL ? "M5 12.5l4.5 4.5L19 7.5" : "M12 5v14M5 12h14", "lp-i")}</button>`;
}

/** A row of the auction's item list: the item, its lowest price and the "+". */
export function lpRow(id: number, i: LiveItem, p: Price): string {
  return `<div class="li"><button type="button" data-pick="${id}" aria-pressed="${id === auction.picked}">${item(i)}<span class="p">${settled(cash(p.min))}</span><span>${settled(pctCell(p))}</span></button>${lpAdd(id, i)}</div>`;
}

// The new-list form of the panel, shown with the list choice.
function newListForm(
  form: boolean,
  pend: LiveItem | null,
  ps: PanelState,
): string {
  if (!form) return "";
  const pn = pend ? esc(pend[currentLang()]) : "";
  return `<form class="lp-form" id="lpForm"><label>${L("Nombre de la lista", "List name")}<input id="lpName" maxlength="${NAME_MAX}" value="${esc(ps.name ?? listDefault())}" autocomplete="off"></label>${pend ? `<p class="note">${L(`Se agregará «${pn}» al crearla.`, `“${pn}” will be added when it is created.`)}</p>` : ""}<div class="row"><button class="main" type="submit">${L("Crear lista", "Create list")}</button>${lists.length ? `<button type="button" data-lpcancel="cancel">${L("Cancelar", "Cancel")}</button>` : ""}</div></form>`;
}

/** The panel: the open list's items by group (as the Lists page shows them), its total, and the list choice with the new-list form. */
export function lpPanel(): string {
  const ps = panelState();
  const lang = currentLang();
  const l = (lists[cur] as List | undefined) ?? null;
  const form = lpForm();
  const side = ps.side;
  const other: PanelSide = side === "right" ? "left" : "right";
  const pend = ps.pending === null ? null : liveItem(ps.pending);
  const sel = `<select id="lpSelect">${lists
    .map(
      (x, n) =>
        `<option value="${n}"${!form && n === cur ? " selected" : ""}>${esc(x.name)}</option>`,
    )
    .join(
      "",
    )}<option value="new"${form ? " selected" : ""}>${L("Nueva lista", "New list")}</option></select>`;
  let body = `<p class="none">${L("Todavía no tienes listas. Crea una aquí, o importa las de Agio en la página de listas.", "You have no lists yet. Create one here, or import yours from Agio on the Lists page.")}</p>`;
  let foot = "";
  if (l) {
    let sum = 0;
    let missing = 0;
    const groups = l.groups
      .map(
        (g, n) =>
          `<tr class="grp" data-at="${n}"><td colspan="4"><div class="row"><span class="lp-gn">${esc(g.name)}</span><small>${g.items.length}</small></div></td></tr>` +
          g.items
            .map((id) => {
              const i = liveItem(id);
              const p = priceOf(id);
              const nm = esc(i[lang]);
              if (p?.min != null) sum += p.min;
              else missing++;
              return `<tr data-item="${id}" data-at="${n}" data-lrow="${id}"${ps.flash === id ? ' class="lp-flash"' : ""}><td class="lp-grip" title="${L("Arrastra para cambiar de grupo", "Drag to change group")}" aria-hidden="true">${lpIcon("M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01", "lp-i lp-dots")}</td><td><button type="button" class="lp-pick" data-lpick="${id}" aria-pressed="${id === auction.picked}">${item(i)}</button></td><td>${settled(cash(p?.min))}</td><td><button type="button" class="quiet lp-x" data-lpdel="${id}" aria-label="${L("Quitar", "Remove")} ${nm}">×</button></td></tr>`;
            })
            .join(""),
      )
      .join("");
    body = `${count(l) ? "" : `<p class="none">${L("Esta lista está vacía. Agrega objetos desde la lista de la izquierda.", "This list is empty. Add items from the list on the left.")}</p>`}<table class="lp-table" aria-label="${L("Objetos de la lista", "Items of the list")}"><tbody>${groups}</tbody></table>`;
    foot = `<p class="lp-total"><span>${L("Total", "Total")}</span>${settled(cash(sum))}</p><p class="note lp-miss">${missing ? settled(L(`faltan ${missing} precios`, `${missing} prices missing`)) : ""}</p>`;
  }
  const hideIcon = lpIcon(side === "right" ? "M9 6l6 6-6 6" : "M15 6l-6 6 6 6");
  const moveLabel =
    other === "left"
      ? L("Mover a la izquierda", "Move to the left")
      : L("Mover a la derecha", "Move to the right");
  const hideLabel = L("Ocultar listas de compra", "Hide buy lists");
  return `<section class="lp" id="lists" aria-labelledby="lpTitle"><div class="lp-head"><h2 id="lpTitle" tabindex="-1">${L("Listas de compra", "Buy lists")}</h2><div class="lp-tools"><button type="button" class="quiet lp-move" data-lpside="${other}" aria-label="${moveLabel}" title="${moveLabel}">${lpIcon("M4 8h13l-3-3M20 16H7l3 3")}</button><button type="button" class="quiet" data-lphide="hide" aria-label="${hideLabel}" title="${hideLabel}">${hideIcon}</button></div></div><label class="lp-sel">${L("Lista", "List")}${sel}</label>${newListForm(form, pend, ps)}<div class="lp-list" data-keep="lpList">${body}</div><div class="lp-foot">${foot}<a class="btn lp-edit" href="${pageHref("listas")}">${L("Editar lista", "Edit list")}</a></div></section>`;
}

/** The panel when it is hidden: a slim edge button on its side, with the number of items in the open list. */
export function lpEdge(): string {
  const ps = panelState();
  const n = lists[cur] ? count(lists[cur]) : 0;
  const into = ps.side === "right" ? "M15 6l-6 6 6 6" : "M9 6l6 6-6 6";
  return `<button type="button" class="lp-edge" id="lpShow" data-lpshow="show" aria-expanded="false" aria-label="${L(`Mostrar listas de compra (${n} objetos)`, `Show buy lists (${n} items)`)}">${lpIcon(into)}<span class="lp-et">${L("Listas", "Lists")}</span><b>${n}</b></button>`;
}

/** The panel's listeners: side, hide and show, the item picked in it, its removal and the list choice with the new-list form. */
export function initPanel(): void {
  document.addEventListener("click", (e) => {
    const b =
      e.target instanceof Element
        ? e.target.closest<HTMLButtonElement>("button")
        : null;
    if (!b) return;
    const d = b.dataset;
    const ps = panelState();
    if (d.lpside) {
      ps.side = d.lpside === "left" ? "left" : "right";
      lpSave();
      redraw();
      $<HTMLElement>(".lp-move")?.focus({ preventScroll: true });
    } else if (d.lphide) {
      ps.hidden = true;
      lpSave();
      redraw();
      $<HTMLElement>("#lpShow")?.focus({ preventScroll: true });
    } else if (d.lpshow) {
      ps.hidden = false;
      lpSave();
      redraw();
      $<HTMLElement>("#lpTitle")?.focus({ preventScroll: true });
    } else if (d.lpick) {
      auction.picked = Number(d.lpick);
      auction.compareOn = false;
      redraw();
      $<HTMLElement>(`[data-lpick="${auction.picked}"]`)?.focus({
        preventScroll: true,
      });
      if (window.innerWidth <= 820)
        $("#detail")?.scrollIntoView({ block: "start" });
    } else if (d.lpdel) {
      const all = (): HTMLElement[] => [
        ...document.querySelectorAll<HTMLElement>("[data-lpdel]"),
      ];
      const k = all().indexOf(b);
      drop(lists[cur], Number(d.lpdel));
      saveOrWarn();
      redraw();
      const left = all();
      (left[k] ?? left[k - 1] ?? $<HTMLElement>("#lpSelect"))?.focus({
        preventScroll: true,
      });
    } else if (d.lpcancel) {
      ps.newOpen = false;
      ps.name = null;
      redraw();
      $<HTMLElement>("#lpSelect")?.focus({ preventScroll: true });
    } else if (d.ladd) {
      toggleList(Number(d.ladd), "ladd");
    } else if (d.tolist) {
      toggleList(Number(d.tolist), "tolist");
    }
  });
  document.addEventListener("input", (e) => {
    const t = e.target;
    if (t instanceof HTMLInputElement && t.id === "lpName")
      panelState().name = t.value;
  });
  document.addEventListener("change", (e) => {
    const t = e.target;
    if (!(t instanceof HTMLSelectElement) || t.id !== "lpSelect") return;
    const ps = panelState();
    if (t.value === "new") {
      ps.newOpen = true;
      ps.name = null;
      redraw();
      const f = $<HTMLInputElement>("#lpName");
      f?.focus();
      f?.select();
    } else {
      setCur(Number(t.value));
      ps.newOpen = false;
      ps.name = null;
      redraw();
      $<HTMLElement>("#lpSelect")?.focus({ preventScroll: true });
    }
  });
  // The new-list form: the list is created with the typed name (or the default), and a waiting item goes into it.
  document.addEventListener("submit", (e) => {
    const t = e.target;
    if (!(t instanceof HTMLFormElement) || t.id !== "lpForm") return;
    e.preventDefault();
    if (refuseIfFull()) return;
    const ps = panelState();
    const name = text(ps.name, listDefault());
    const id = ps.pending;
    lists.push({ name, groups: [newGroup()] });
    setCur(lists.length - 1);
    ps.newOpen = false;
    ps.name = null;
    ps.pending = null;
    if (id !== null) {
      lists[cur].groups[0].items.push(id);
      saveOrWarn();
      marked(id, name);
    } else {
      saveOrWarn();
    }
    redraw();
    if (id !== null && !lpShut()) reveal(id);
    $<HTMLElement>("#lpSelect")?.focus({ preventScroll: true });
  });
}
