// The Lists page (public site): a single Agio-style window with the list chooser on the left (search, My lists with +/import,
// ready-made lists by group), the open list table on the right (editable quantities, section subtotals, sticky header, fixed
// footer), one reusable server picker button in the title bar, phone two-pane navigation with browser Back support, and
// offline / no-price / empty states. Storage and agio-lists v1 compatibility live in ./store.ts and ./codec.ts.
//
// Exports: renderLists(), initLists(), importFromHash(), getPhonePane(), setPhonePane(pane) (for tests).

import { redraw } from "@/scripts/app/redraw";
import { pageHref, pageOf } from "@/scripts/app/view";
import { $, copy, esc, toast } from "@/scripts/lib/dom";
import { L, baseLang, nameIn } from "@/scripts/lib/i18n";
import { item } from "@/scripts/lib/icons";
import { money } from "@/scripts/lib/money";
import { ageText, cash, exParts, live, type LiveItem } from "@/scripts/data/live";
import { catalogue, liveItem } from "@/scripts/data/catalogue";
import { pctPrice, priceOf, settled } from "@/scripts/data/prices";
import { serverPicker } from "@/scripts/data/server-picker";
import {
  GROUPS_MAX,
  ITEMS_MAX,
  LISTS_MAX,
  NAME_MAX,
  decodeShare,
  exportList,
  knownOnLive,
  newGroup,
  shareHash,
  tidy,
  type Group,
  type List,
} from "./codec";
import { initDrag } from "./drag";
import {
  READY,
  READY_GROUPS,
  fits,
  readyBox,
  readyNames,
  readyOf,
  readyQty,
  readyRow,
  readyState,
  setReadyQty,
  restoreReady,
} from "./ready";
import {
  dropListQty,
  ownQty as listItemQty,
  reloadQtyMap,
  removeOwnQty,
  renameListQty,
  restoreListQty,
  setListQtyEntries,
  setOwnQty as setListItemQty,
  snapshotListQty,
  type SavedListQty,
} from "./qty";
import {
  addTo,
  count,
  cur,
  drop,
  importLists,
  lists,
  refuseIfFull,
  saveOrWarn,
  setCur,
  warnUnsaved,
  type ImportResult,
} from "./store";
import { readyDocument, type ReadyList } from "@/data/ready";

export type PhonePane = "lists" | "detail";

// The page's own state.
let query = "";
let listFind = "";
let pasting = false;
let gone: { at: number; list: List; qty: SavedListQty } | null = null;
let goneItem: {
  listIndex: number;
  listName: string;
  id: number;
  qty: number;
  positions: { at: number; pos: number }[];
} | null = null;
let phonePane: PhonePane = "lists";
let pushedDetail = false;

export const ownQty = (id: number, listName = lists[cur]?.name ?? ""): number =>
  listName ? listItemQty(listName, id) : 1;

export function setOwnQty(
  id: number,
  qty: number,
  listName = lists[cur]?.name ?? "",
): void {
  if (!listName) return;
  setListItemQty(listName, id, qty);
}

export const getPhonePane = (): PhonePane => phonePane;

export function setPhonePane(pane: PhonePane): void {
  phonePane = pane;
}

const isPhone = (): boolean =>
  typeof window !== "undefined" && window.innerWidth <= 720;

const isOffline = (): boolean =>
  typeof navigator !== "undefined" && navigator.onLine === false;

function openDetailPane(): void {
  phonePane = "detail";
  if (isPhone() && !pushedDetail && typeof history !== "undefined") {
    history.pushState({ listsPane: "detail" }, "");
    pushedDetail = true;
  }
}

// The Agio mark (same geometric drawing as Mark.astro, unique mask ID so it never clashes with the header).
const agioMark =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" class="lw-mark" width="20" height="20" fill="currentColor" aria-hidden="true" focusable="false"><mask id="agio-knock-lw" maskUnits="userSpaceOnUse" x="0" y="0" width="64" height="64"><rect width="64" height="64" fill="#fff"/><path d="M30,46L48.51,27.49" fill="none" stroke="#000" stroke-width="12"/></mask><path mask="url(#agio-knock-lw)" d="M30.83,6L33.17,6L54,56L45,56L32,24.8L19,56L10,56Z"/><path d="M17,46L30,46L48.51,27.49" fill="none" stroke="currentColor" stroke-width="7" stroke-linejoin="miter"/><path d="M42.15,22.54L57,19L53.46,33.85Z"/></svg>';

const plusIcon =
  '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';

const importIcon =
  '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m0 0-4-4m4 4 4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg>';

const trashIcon =
  '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg>';

// Title-bar price age / offline / error status.
function titleAge(): string {
  if (isOffline())
    return `<span class="lw-age"><span class="bad">${L("Sin conexión", "Offline")}</span></span>`;
  if (live.state === "error")
    return `<span class="lw-age"><span class="bad">${L("Sin precios para este servidor.", "No prices for this server.")}</span></span><button type="button" class="quiet lw-retry" data-do="retry">${L("Reintentar", "Retry")}</button>`;
  if (live.state !== "ok")
    return `<span class="lw-age" role="status">${L("Cargando precios…", "Loading prices…")}</span>`;
  if (!live.house)
    return `<span class="lw-age"><span class="bad">${L("Sin precios para este servidor.", "No prices for this server.")}</span></span>`;
  return `<span class="lw-age" data-age-note>${ageText(live.house)}</span>`;
}

// The refusal of a whole text, as a toast (nothing was imported).
function refusal(r: ImportResult & { ok: false }): string {
  switch (r.reason) {
    case "too_large":
      return L(
        "El texto pesa más de 1 MB. No se importó nada.",
        "The text is over 1 MB. Nothing was imported.",
      );
    case "too_many_lists":
      return L(
        `El texto trae más de ${LISTS_MAX} listas. No se importó nada.`,
        `The text has more than ${LISTS_MAX} lists. Nothing was imported.`,
      );
    case "too_many_groups":
      return L(
        `El texto trae más de ${GROUPS_MAX} grupos. No se importó nada.`,
        `The text has more than ${GROUPS_MAX} groups. Nothing was imported.`,
      );
    case "too_many_items":
      return L(
        `El texto trae más de ${ITEMS_MAX} objetos. No se importó nada.`,
        `The text has more than ${ITEMS_MAX} items. Nothing was imported.`,
      );
    case "stored_full":
      return L(
        `Tienes ${r.stored} listas y el texto trae ${r.incoming}: el máximo es ${LISTS_MAX}. No se importó nada.`,
        `You have ${r.stored} lists and the text has ${r.incoming}: the limit is ${LISTS_MAX}. Nothing was imported.`,
      );
    case "catalogue_loading":
      return L(
        "Los objetos aún se están cargando. Inténtalo de nuevo en unos segundos.",
        "The items are still loading. Try again in a few seconds.",
      );
    case "unsupported_version":
      return L(
        "Ese texto es de otra versión del formato de Agio.",
        "That text is from another version of the Agio format.",
      );
    default:
      return L(
        "Ese texto no es una lista de Agio.",
        "That text is not an Agio list.",
      );
  }
}

const SHOWN_NAMES = 8;
function shortNames(names: string[]): string {
  const rest = names.length - SHOWN_NAMES;
  return [
    ...names.slice(0, SHOWN_NAMES),
    ...(rest > 0 ? [`+${rest}`] : []),
  ].join(", ");
}

function importNotice(r: ImportResult & { ok: true }, first: string): string {
  const parts = [first];
  if (r.skipped.length)
    parts.push(
      L(
        `Objetos sin coincidencia en el catálogo (${r.skipped.length}): ${shortNames(r.skipped)}.`,
        `Items with no match in the catalogue (${r.skipped.length}): ${shortNames(r.skipped)}.`,
      ),
    );
  if (r.shortened)
    parts.push(
      L(
        `Nombres acortados a ${NAME_MAX} letras: ${r.shortened}.`,
        `Names cut to ${NAME_MAX} letters: ${r.shortened}.`,
      ),
    );
  if (!r.saved)
    parts.push(
      L(
        "No se guardó en este navegador.",
        "It was not saved in this browser.",
      ),
    );
  return parts.join(" ");
}

const itemNames = (ids: number[]): string[] =>
  ids.flatMap((id) => {
    const i = liveItem(id);
    return [i.es, i.en];
  });

// Item search: same prefix/plural/accents folding and ";" parts as today.
function searchCatalogue(q: string): LiveItem[] {
  const c = catalogue();
  const parts = exParts(q);
  return c ? [...c.values()].filter((i) => fits([i.es, i.en], parts)) : [];
}

// Left column: search, My lists with + / import, one-line backup notice (only when player has lists), ready groups.
function sideLists(): string {
  const parts = exParts(listFind);
  const own = lists
    .map((x, n) => ({ x, n }))
    .filter(
      ({ x }) =>
        !parts.length ||
        fits([x.name, ...itemNames(x.groups.flatMap((g) => g.items))], parts),
    );
  const groups = READY_GROUPS.map((g) => ({
    ...g,
    lists: g.lists.filter((l) => !parts.length || fits(readyNames(l), parts)),
  })).filter((g) => g.lists.length > 0);

  const ownRows = own
    .map(
      ({ x, n }) =>
        `<button type="button" class="lw-item" data-list="${n}" aria-pressed="${!readyState.sel && n === cur}"><span class="lw-item-main"><span class="lw-item-name">${esc(x.name)}</span></span><small class="lw-cnt">${count(x)}</small></button>`,
    )
    .join("");

  const backup = lists.length
    ? `<p class="lw-backup">${L("Se guardan en este navegador. Copia cada lista como respaldo.", "Saved in this browser. Copy each list as a backup.")}</p>`
    : "";

  const hasAnyMatch = own.length > 0 || groups.length > 0;

  const ownEmpty = !lists.length
    ? `<p class="lw-empty">${L("Todavía no tienes listas. Crea una o importa las de Agio.", "You have no lists yet. Make one or import yours from Agio.")}</p>`
    : !own.length && hasAnyMatch
      ? `<p class="lw-empty">${L("Ninguna lista tuya coincide.", "None of your lists match.")}</p>`
      : "";

  const undoBanner = gone
    ? `<div class="lw-undo" role="status"><span>${L("Lista eliminada", "List deleted")}</span><button type="button" data-do="undo">${L("Deshacer", "Undo")}</button></div>`
    : "";

  const groupMarkup = groups
    .map(
      (g) =>
        `<div class="lw-side-head"><span>${g.label()}</span></div><div class="lw-list">${g.lists.map((l) => readyRow(l, readyState.sel === l.key)).join("")}</div>`,
    )
    .join("");

  const nothingFound =
    parts.length > 0 && !own.length && !groups.length
      ? `<p class="lw-empty">${L("Sin resultados para esa búsqueda.", "No results for that search.")}</p><button type="button" class="quiet lw-clear" data-do="clear-find">${L("Limpiar búsqueda", "Clear search")}</button>`
      : "";

  return `<aside class="lw-side" data-keep="lists-side" aria-label="${L("Listas", "Lists")}">
    <input id="listFind" class="lw-find" type="search" value="${esc(listFind)}" autocomplete="off" placeholder="${L("Buscar...", "Search...")}" aria-label="${L("Buscar lista u objeto", "Search a list or item")}">
    <div class="lw-side-head">
      <span>${L("Mis listas", "My lists")}</span>
      <span class="lw-side-acts">
        <button type="button" class="lw-icon-btn" data-do="paste" title="${L("Importar", "Import")}" aria-label="${L("Importar", "Import")}">${importIcon}</button>
        <button type="button" class="lw-icon-btn" data-do="new" title="${L("Lista nueva", "New list")}" aria-label="${L("Lista nueva", "New list")}">${plusIcon}</button>
      </span>
    </div>
    ${backup}
    ${undoBanner}
    ${ownRows ? `<div class="lw-list">${ownRows}</div>` : ""}
    ${ownEmpty}
    ${groupMarkup}
    ${nothingFound}
  </aside>`;
}

const ownGroupSum = (listName: string, g: Group): number =>
  g.items.reduce(
    (sum, id) => sum + (priceOf(id)?.min ?? 0) * listItemQty(listName, id),
    0,
  );

function ownTotals(l: List): { count: number; total: number; missing: number } {
  let total = 0;
  let missing = 0;
  let n = 0;
  for (const g of l.groups) {
    for (const id of g.items) {
      n++;
      const p = priceOf(id);
      if (!p) missing++;
      else total += p.min * listItemQty(l.name, id);
    }
  }
  return { count: n, total, missing };
}

function ownPctTag(id: number): string {
  const pct = pctPrice(priceOf(id));
  if (live.state !== "ok" || pct === null || pct === 100) return "";
  return ` <span class="lw-pct ${pct <= 100 ? "good" : "bad"}">${pct}%</span>`;
}

function ownBox(l: List): string {
  const tot = ownTotals(l);
  const hits = query ? searchCatalogue(query).slice(0, 6) : [];
  const hasItems = tot.count > 0;
  const missingNote =
    live.state === "ok" && tot.missing > 0
      ? ` · <span class="lw-miss">${L(`${tot.missing} sin precio`, `${tot.missing} without price`)}</span>`
      : "";
  const countText =
    tot.count === 1
      ? L("1 objeto", "1 item")
      : L(`${tot.count} objetos`, `${tot.count} items`);

  const line = (id: number, at: number): string => {
    const it = liveItem(id);
    const p = priceOf(id);
    const q = listItemQty(l.name, id);
    const noPrice = live.state === "ok" && p === null;
    const nm = esc(nameIn(it));
    const unitCell = noPrice
      ? `<span class="lw-noprice">${L("Sin precio", "No price")}</span>`
      : `${settled(cash(p?.min))}${ownPctTag(id)}`;
    const totalCell = noPrice ? "—" : settled(cash(p ? p.min * q : null));
    return `<tr class="lw-row" data-item="${id}" data-at="${at}"><td class="lw-c-item"><span class="it">${item(it)}</span></td><td class="lw-c-qty"><div class="lw-qty"><button type="button" data-oqty-step="${id}:-1" aria-label="${L("Quitar uno de", "Decrease quantity of")} ${nm}">−</button><input type="number" inputmode="numeric" min="1" max="9999" value="${q}" data-oqty="${id}" aria-label="${L("Cantidad de", "Quantity of")} ${nm}"><button type="button" data-oqty-step="${id}:1" aria-label="${L("Agregar uno de", "Increase quantity of")} ${nm}">+</button></div></td><td class="lw-c-num lw-c-unit">${unitCell}</td><td class="lw-c-num lw-total">${totalCell}</td><td class="lw-c-del"><button class="quiet lw-del-item" type="button" data-del="${id}" aria-label="${L("Quitar", "Remove")} ${nm}">×</button></td></tr>`;
  };

  const hitsMarkup = query
    ? `<div class="lw-hits" id="hits">${
        hits.length
          ? hits
              .map(
                (i) =>
                  `<button type="button" data-add="${i.id}">${item(i)}</button>`,
              )
              .join("")
          : `<p class="lw-hits-empty">${L("No hay objetos que coincidan.", "No matching items.")}</p>`
      }</div>`
    : "";

  const groupRows = l.groups
    .map(
      (g, n) =>
        `<tr class="grp" data-at="${n}"><td colspan="5"><div class="lw-grp-bar"><div class="lw-grp-left"><input id="grp${n}" data-group="${n}" maxlength="${NAME_MAX}" value="${esc(g.name)}" aria-label="${L("Nombre del grupo", "Group name")}"><small>${g.items.length}</small></div><div class="lw-grp-right"><span>${settled(money(ownGroupSum(l.name, g)))}</span>${l.groups.length > 1 ? `<button class="quiet" type="button" data-ungroup="${n}" title="${L("Quitar; sus objetos pasan a otro grupo", "Remove; its items move to another group")}" aria-label="${L("Quitar el grupo", "Remove the group")} ${esc(g.name)}">×</button>` : ""}</div></div></td></tr>${g.items.map((id) => line(id, n)).join("")}`,
    )
    .join("");

  const itemUndoBanner =
    goneItem && goneItem.listIndex === cur
      ? `<div class="lw-undo lw-undo-item" role="status"><span>${L("Objeto quitado", "Item removed")}</span><button type="button" data-do="undo-item">${L("Deshacer", "Undo")}</button></div>`
      : "";

  return `<div class="lw-detail" data-own-box="${cur}">
    <div class="lw-head">
      <button type="button" class="lw-back quiet" data-do="rback" aria-label="${L("Volver a las listas", "Back to lists")}">← ${L("Listas", "Lists")}</button>
      <input id="listName" class="lw-name-input" maxlength="${NAME_MAX}" value="${esc(l.name)}" aria-label="${L("Nombre de la lista", "List name")}">
      <div class="lw-acts">
        <button class="main" type="button" data-do="copy"${hasItems ? "" : " disabled"}>${L("Copiar para Agio", "Copy for Agio")}</button>
        <button type="button" data-do="link"${hasItems ? "" : " disabled"}>${L("Copiar enlace", "Copy link")}</button>
        <button class="quiet lw-del-list" type="button" data-do="drop" title="${L("Eliminar lista", "Delete list")}" aria-label="${L("Eliminar lista", "Delete list")}">${trashIcon}<span class="lbl">${L("Eliminar", "Delete")}</span></button>
      </div>
    </div>
    <div class="lw-add-row">
      <input id="search" type="search" value="${esc(query)}" placeholder="${L("Agregar un objeto...", "Add an item...")}" aria-label="${L("Agregar un objeto", "Add an item")}" autocomplete="off">
      ${hitsMarkup}
    </div>
    ${itemUndoBanner}
    <div class="lw-scroll" data-keep="lists-table">
      <table class="lw-table">
        <thead><tr><th class="lw-c-item">${L("Objeto", "Item")}</th><th class="lw-c-qty">${L("Cant.", "Qty")}</th><th class="lw-c-num lw-c-unit">${L("Precio", "Price")}</th><th class="lw-c-num">${L("Total", "Total")}</th><th class="lw-c-del"></th></tr></thead>
        <tbody>${groupRows}<tr class="lw-add-grp"><td colspan="5"><button class="quiet" type="button" data-do="group">+ ${L("Grupo nuevo", "New group")}</button></td></tr></tbody>
      </table>
      ${l.groups.length > 1 && hasItems ? `<p class="lw-drag-note">${L("Arrastra un objeto para cambiarlo de grupo.", "Drag an item to move it to another group.")}</p>` : ""}
    </div>
    <div class="lw-foot">
      <div class="lw-sum" aria-live="polite">
        <span class="lw-count">${countText}${missingNote}</span>
        <span class="lw-grand"><span>${L("Total", "Total")}</span> <b>${settled(money(tot.total))}</b></span>
      </div>
      <span class="lw-qty-note">${L("Las cantidades son para calcular el total. En Agio entran los objetos.", "Quantities are for the total. Agio gets the items.")}</span>
      <button class="main lw-foot-copy" type="button" data-do="copy"${hasItems ? "" : " disabled"}>${L("Copiar para Agio", "Copy for Agio")}</button>
    </div>
  </div>`;
}

function importDrawer(): string {
  if (!pasting) return "";
  return `<div class="lw-import">
    <label for="listText">${L("Pega el texto exportado desde Agio", "Paste the text exported from Agio")}
      <textarea id="listText" spellcheck="false" placeholder='{"format":"agio-lists","version":1,...}'></textarea>
    </label>
    <div class="lw-import-acts">
      <button class="main" type="button" data-do="import">${L("Importar", "Import")}</button>
      <button class="quiet" type="button" data-do="paste">${L("Cancelar", "Cancel")}</button>
    </div>
  </div>`;
}

function statusBanner(): string {
  if (isOffline())
    return `<div class="lw-notice" role="status"><span>${L("Sin conexión. Puedes ver y editar tus listas, pero no actualizar precios.", "Offline. You can view and edit your lists, but prices cannot refresh.")}</span></div>`;
  if (live.state === "error")
    return `<div class="lw-notice" role="alert"><span>${L("No hay precios para este servidor ahora mismo.", "No prices are available for this server right now.")}</span><button type="button" data-do="retry">${L("Reintentar", "Retry")}</button></div>`;
  return "";
}

/** The Lists page's markup. */
export function renderLists(): string {
  if (!lists.length && !readyState.sel && READY.length)
    readyState.sel = READY[0].key;
  const rl = readyOf(readyState.sel);
  const l = rl ? null : ((lists[cur] as List | undefined) ?? null);
  const pane = phonePane === "detail" && (rl || l) ? "detail" : "lists";

  const mainContent = rl
    ? readyBox(rl)
    : l
      ? ownBox(l)
      : `<div class="lw-blank"><p>${L("Todavía no tienes listas. Crea una o importa las de Agio.", "You have no lists yet. Make one or import yours from Agio.")}</p><button type="button" class="main" data-do="new">${L("Lista nueva", "New list")}</button></div>`;

  return `<section class="band lw-page">
    <h1 class="lw-heading">${L("Listas de compra", "Buy lists")}</h1>
    <div class="lw-window">
      <div class="lw-bar">
        <div class="lw-bar-left">${agioMark}<span class="lw-bar-title">${L("Listas", "Lists")}</span>${titleAge()}</div>
        ${serverPicker(live.opt)}
      </div>
      ${importDrawer()}
      <div class="lw-body" data-pane="${pane}">
        ${sideLists()}
        <div class="lw-main">${statusBanner()}${mainContent}</div>
      </div>
    </div>
  </section>`;
}

/** A shared link (/listas#<base64 of an export>) adds its lists as new ones. The fragment is then removed, so a reload adds nothing. */
export function importFromHash(): void {
  const hash = location.hash.slice(1);
  if (!hash) return;
  let raw: string;
  try {
    raw = decodeShare(hash);
  } catch (error) {
    console.warn("agio: shared link is not a list", {
      name: error instanceof Error ? error.name : undefined,
    });
    history.replaceState(null, "", location.pathname);
    toast(
      L(
        "Ese enlace no es una lista de Agio.",
        "That link is not an Agio list.",
      ),
    );
    return;
  }
  history.replaceState(null, "", location.pathname);
  const r = importLists(raw);
  if (!r.ok) {
    toast(refusal(r));
    return;
  }
  setCur(r.first);
  readyState.sel = null;
  openDetailPane();
  toast(
    importNotice(
      r,
      L(
        `Lista importada desde el enlace: ${r.count}.`,
        `List imported from the link: ${r.count}.`,
      ),
    ),
  );
}

// The copy of a ready-made list as an own list, persisting current on-screen quantities in shared listQty store.
function saveReady(r: ReadyList): void {
  if (refuseIfFull()) return;
  const base = L(r.name.es, r.name.en);
  let name = base;
  for (let n = 2; lists.some((x) => x.name === name); n++) {
    const tail = ` (${n})`;
    name = [...base].slice(0, NAME_MAX - tail.length).join("") + tail;
  }
  const copied = tidy(
    {
      name,
      groups: r.groups.map((g) => ({
        name: L(g.name.es, g.name.en),
        items: [...new Set(g.items.map((i) => i.id))],
      })),
    },
    { n: 0 },
    knownOnLive,
  );
  const qtyEntries: Record<string, number> = {};
  for (const g of r.groups) {
    for (const it of g.items) {
      const q = readyQty(r.key, it);
      if (q > 1) qtyEntries[String(it.id)] = q;
    }
  }
  setListQtyEntries(name, qtyEntries);
  lists.push(copied);
  setCur(lists.length - 1);
  readyState.sel = null;
  gone = null;
  goneItem = null;
  openDetailPane();
  const saved = saveOrWarn();
  redraw();
  if (saved)
    toast(L(`Lista guardada: «${name}».`, `List saved: “${name}”.`));
}

/** The Lists page's listeners. */
export function initLists(): void {
  reloadQtyMap();

  window.addEventListener("storage", (e) => {
    if (e.key !== "agio-web.listQty" && e.key !== null) return;
    reloadQtyMap();
    if (pageOf(location.pathname) === "listas") redraw(true);
  });

  window.addEventListener("popstate", (e) => {
    const state = e.state as { listsPane?: string } | null;
    if (state?.listsPane === "detail") {
      phonePane = "detail";
    } else {
      phonePane = "lists";
      pushedDetail = false;
    }
    if (pageOf(location.pathname) === "listas") redraw(true);
  });

  document.addEventListener("click", (e) => {
    const b =
      e.target instanceof Element
        ? e.target.closest<HTMLButtonElement>("button")
        : null;
    if (!b) return;
    const d = b.dataset;
    if (d.ready) {
      readyState.sel = d.ready;
      openDetailPane();
      redraw(true);
      $<HTMLElement>(`[data-ready="${d.ready}"]`)?.focus({
        preventScroll: true,
      });
    } else if (d.list) {
      setCur(Number(d.list));
      readyState.sel = null;
      query = "";
      openDetailPane();
      redraw(true);
      $<HTMLElement>(`[data-list="${d.list}"]`)?.focus({
        preventScroll: true,
      });
    } else if (d.rqtyStep) {
      const rl = readyOf(readyState.sel);
      if (!rl) return;
      const [idStr, deltaStr] = d.rqtyStep.split(":");
      const id = Number(idStr);
      const delta = Number(deltaStr);
      const found = rl.groups
        .flatMap((g) => g.items)
        .find((it) => it.id === id);
      if (!found) return;
      setReadyQty(rl.key, id, readyQty(rl.key, found) + delta, found.qty ?? 1);
      redraw(true);
    } else if (d.oqtyStep) {
      const l = lists[cur];
      if (!l) return;
      const [idStr, deltaStr] = d.oqtyStep.split(":");
      const id = Number(idStr);
      const delta = Number(deltaStr);
      setListItemQty(l.name, id, listItemQty(l.name, id) + delta);
      redraw(true);
    } else if (d.add) {
      const r = addTo(Number(d.add));
      if (r.kind === "unsaved") warnUnsaved();
      else
        toast(
          r.kind === "present"
            ? L(`Ya está en «${r.name}».`, `Already in “${r.name}”.`)
            : L(`Agregado a «${r.name}».`, `Added to “${r.name}”.`),
        );
      query = "";
      redraw(true);
      $<HTMLInputElement>("#search")?.focus({ preventScroll: true });
    } else if (d.del) {
      const l = lists[cur];
      if (!l) return;
      const id = Number(d.del);
      const positions: { at: number; pos: number }[] = [];
      l.groups.forEach((g, at) => {
        g.items.forEach((x, pos) => {
          if (x === id) positions.push({ at, pos });
        });
      });
      const prevQty = listItemQty(l.name, id);
      goneItem = { listIndex: cur, listName: l.name, id, qty: prevQty, positions };
      drop(l, id);
      removeOwnQty(l.name, id);
      saveOrWarn();
      redraw(true);
    } else if (d.do === "undo-item") {
      const g = goneItem;
      if (!g) return;
      const l = lists[g.listIndex];
      if (l) {
        for (const { at, pos } of g.positions) {
          const grp = l.groups[at] ?? l.groups[0];
          if (grp && !grp.items.includes(g.id)) {
            grp.items.splice(Math.min(pos, grp.items.length), 0, g.id);
          }
        }
        if (g.qty > 1) setListItemQty(l.name, g.id, g.qty);
        setCur(g.listIndex);
        readyState.sel = null;
        saveOrWarn();
      }
      goneItem = null;
      redraw(true);
    } else if (d.ungroup) {
      const l = lists[cur];
      const at = Number(d.ungroup);
      const [g] = l.groups.splice(at, 1);
      const to = l.groups[Math.max(0, at - 1)];
      to.items.push(...g.items);
      saveOrWarn();
      redraw(true);
      if (g.items.length)
        toast(
          L(
            `Sus objetos pasaron a «${to.name}».`,
            `Its items moved to “${to.name}”.`,
          ),
        );
    } else if (d.do === "group") {
      const l = lists[cur];
      l.groups.push(newGroup());
      saveOrWarn();
      redraw(true);
      $<HTMLInputElement>(`#grp${l.groups.length - 1}`)?.select();
    } else if (d.do === "paste") {
      pasting = !pasting;
      redraw(true);
      $<HTMLTextAreaElement>("#listText")?.focus({ preventScroll: true });
    } else if (d.do === "clear-find") {
      listFind = "";
      redraw(true);
      $<HTMLInputElement>("#listFind")?.focus({ preventScroll: true });
    } else if (d.do === "new") {
      if (refuseIfFull()) return;
      const name = L("Lista nueva", "New list");
      if (!lists.some((x) => x.name === name)) dropListQty(name);
      lists.push({
        name,
        groups: [newGroup()],
      });
      setCur(lists.length - 1);
      readyState.sel = null;
      gone = null;
      goneItem = null;
      openDetailPane();
      saveOrWarn();
      redraw(true);
      $<HTMLInputElement>("#listName")?.select();
    } else if (d.do === "drop") {
      const dropped = lists[cur];
      gone = { at: cur, list: dropped, qty: snapshotListQty(dropped.name) };
      goneItem = null;
      dropListQty(dropped.name);
      lists.splice(cur, 1);
      setCur(Math.max(0, cur - 1));
      if (!lists.length && READY.length) readyState.sel = READY[0].key;
      saveOrWarn();
      redraw(true);
    } else if (d.do === "undo") {
      const g = gone;
      if (!g || refuseIfFull()) return;
      lists.splice(g.at, 0, g.list);
      restoreListQty(g.list.name, g.qty);
      setCur(g.at);
      readyState.sel = null;
      gone = null;
      openDetailPane();
      saveOrWarn();
      redraw(true);
    } else if (d.do === "rcopy") {
      const r = readyOf(readyState.sel);
      if (r)
        void copy(
          readyDocument(r, baseLang()),
          L(
            "Lista copiada. Pégala en Agio.",
            "List copied. Paste it into Agio.",
          ),
        );
    } else if (d.do === "rsave") {
      const r = readyOf(readyState.sel);
      if (r) saveReady(r);
    } else if (d.do === "rrestore") {
      const r = readyOf(readyState.sel);
      if (!r) return;
      restoreReady(r.key);
      redraw(true);
      toast(L("Cantidades restauradas.", "Quantities restored."));
    } else if (d.do === "rback") {
      if (pushedDetail && typeof history !== "undefined") {
        history.back();
      } else {
        phonePane = "lists";
        redraw(true);
      }
    } else if (d.do === "copy") {
      void copy(
        exportList(lists[cur]),
        L("Lista copiada. Pégala en Agio.", "List copied. Paste it into Agio."),
      );
    } else if (d.do === "link") {
      void copy(
        `${location.origin}${pageHref("listas")}#${shareHash(lists[cur])}`,
        L("Enlace copiado.", "Link copied."),
      );
    } else if (d.do === "import") {
      const r = importLists($<HTMLTextAreaElement>("#listText")?.value ?? "");
      if (!r.ok) {
        toast(refusal(r));
        return;
      }
      setCur(r.first);
      readyState.sel = null;
      pasting = false;
      openDetailPane();
      redraw(true);
      toast(
        importNotice(
          r,
          L(
            `Listas importadas: ${r.count}.`,
            `Lists imported: ${r.count}.`,
          ),
        ),
      );
    }
  });

  document.addEventListener("input", (e) => {
    const t = e.target;
    if (!(t instanceof HTMLInputElement)) return;
    if (t.id === "listName") {
      const l = lists[cur];
      const oldName = l.name;
      l.name = t.value;
      renameListQty(oldName, t.value);
      if (goneItem && goneItem.listIndex === cur) goneItem.listName = t.value;
      saveOrWarn();
      const span = $(`[data-list="${cur}"] .lw-item-name`);
      if (span) span.textContent = t.value;
    } else if (t.id === "search") {
      query = t.value;
      redraw(true);
    } else if (t.id === "listFind") {
      listFind = t.value;
      redraw(true);
    } else if (t.dataset.group) {
      lists[cur].groups[Number(t.dataset.group)].name = t.value;
      saveOrWarn();
    } else if (t.dataset.rqty) {
      const rl = readyOf(readyState.sel);
      if (!rl) return;
      const id = Number(t.dataset.rqty);
      const parsed = Number.parseInt(t.value, 10);
      if (!Number.isFinite(parsed) || parsed < 1) return;
      const found = rl.groups
        .flatMap((g) => g.items)
        .find((it) => it.id === id);
      if (!found) return;
      setReadyQty(rl.key, id, parsed, found.qty ?? 1);
      redraw(true);
    } else if (t.dataset.oqty) {
      const l = lists[cur];
      if (!l) return;
      const id = Number(t.dataset.oqty);
      const parsed = Number.parseInt(t.value, 10);
      if (!Number.isFinite(parsed) || parsed < 1) return;
      setListItemQty(l.name, id, parsed);
      redraw(true);
    }
  });

  initDrag();
  if (pageOf(location.pathname) === "listas" && location.hash.length > 1) {
    importFromHash();
    redraw();
  }
}
