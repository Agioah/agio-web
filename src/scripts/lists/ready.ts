// The ready-made lists of the Lists page: their grouped rows in the left column, editable in-memory quantities (save/restore
// without mutating the bundled list), section subtotals, missing-price handling, and the opened list table with sticky header
// and fixed footer.
//
// Exports: READY, READY_GROUPS, readyState, readyOf(key), shortReadyName(list), clampQty(v), readyQty(key, item),
// setReadyQty(key, itemId, qty, baseQty), isReadyModified(key), restoreReady(key), clearAllReadyOverrides(),
// readyTotals(list), readyCost(list), fits(names, parts), readyNames(list), readyRow(list, on), readyBox(list).

import { esc } from "@/scripts/lib/dom";
import { L, nameIn } from "@/scripts/lib/i18n";
import { item } from "@/scripts/lib/icons";
import { money } from "@/scripts/lib/money";
import type { Bilingual } from "@/scripts/lib/types";
import {
  READY_LISTS,
  type ReadyGroup,
  type ReadyList,
  type ReadyListItem,
} from "@/data/ready";
import { cash, foldAll, live } from "@/scripts/data/live";
import { liveItem } from "@/scripts/data/catalogue";
import { pctPrice, priceOf, settled } from "@/scripts/data/prices";

const nameOf = (o: Bilingual): string => L(o.es, o.en);

export const READY: readonly ReadyList[] = [...READY_LISTS].sort(
  (x, y) => (y.cheap ? 1 : 0) - (x.cheap ? 1 : 0),
);

export interface ReadyCategory {
  key: string;
  label: () => string;
  lists: ReadyList[];
}

export const READY_GROUPS: readonly ReadyCategory[] = [
  {
    key: "dungeon",
    label: () => L("Mazmorra", "Dungeon"),
    lists: READY.filter((l) => l.kind === "dungeon"),
  },
  {
    key: "raid",
    label: () => L("Raid", "Raid"),
    lists: READY.filter((l) => l.kind === "raid"),
  },
  {
    key: "pvp",
    label: () => L("PvP", "PvP"),
    lists: READY.filter((l) => l.kind === "pvp"),
  },
  {
    key: "prof",
    label: () => L("Profesiones y utilidades", "Professions and utilities"),
    lists: READY.filter((l) => l.kind === "prof" || l.kind === "bags"),
  },
].filter((g) => g.lists.length > 0);

export const readyState: { sel: string | null } = {
  sel: null,
};

export const readyOf = (key: string | null): ReadyList | null =>
  READY.find((x) => x.key === key) ?? null;

/** Inside its group, removes the repeated "Mazmorra: " / "Dungeon: " prefix and capitalizes the first letter. */
export function shortReadyName(l: ReadyList): string {
  const full = nameOf(l.name);
  const stripped = full.replace(/^(?:Mazmorra|Dungeon):\s*/i, "");
  return stripped.length
    ? stripped.charAt(0).toUpperCase() + stripped.slice(1)
    : full;
}

const uniqueIds = (groups: readonly ReadyGroup[]): number[] => [
  ...new Set(groups.flatMap((g) => g.items.map((i) => i.id))),
];

// Session-only quantity overrides per ready-made list. Never saved to localStorage until the player saves an own copy.
const qtyOverrides = new Map<string, Map<number, number>>();

export const clampQty = (v: number): number =>
  Number.isFinite(v) ? Math.min(9999, Math.max(1, Math.floor(v))) : 1;

export function readyQty(key: string, it: ReadyListItem): number {
  const ov = qtyOverrides.get(key)?.get(it.id);
  return ov ?? clampQty(it.qty ?? 1);
}

export function setReadyQty(
  key: string,
  itemId: number,
  qty: number,
  baseQty = 1,
): void {
  const next = clampQty(qty);
  const base = clampQty(baseQty);
  let m = qtyOverrides.get(key);
  if (next === base) {
    m?.delete(itemId);
    if (m && !m.size) qtyOverrides.delete(key);
    return;
  }
  if (!m) {
    m = new Map();
    qtyOverrides.set(key, m);
  }
  m.set(itemId, next);
}

export const isReadyModified = (key: string): boolean =>
  Boolean(qtyOverrides.get(key)?.size);

export function restoreReady(key: string): void {
  qtyOverrides.delete(key);
}

export function clearAllReadyOverrides(): void {
  qtyOverrides.clear();
}

const unitOf = (i: ReadyListItem): number | null => priceOf(i.id)?.min ?? null;

function groupSum(listKey: string, g: ReadyGroup): number {
  return g.items.reduce(
    (sum, it) => sum + (unitOf(it) ?? 0) * readyQty(listKey, it),
    0,
  );
}

/** Totals for a ready list using current in-memory quantities. Items without a price count 0 and increment `missing`. */
export function readyTotals(l: ReadyList): {
  count: number;
  total: number;
  missing: number;
} {
  let total = 0;
  let missing = 0;
  for (const g of l.groups) {
    for (const it of g.items) {
      const u = unitOf(it);
      if (u === null) {
        missing++;
      } else {
        total += u * readyQty(l.key, it);
      }
    }
  }
  return { count: uniqueIds(l.groups).length, total, missing };
}

/** The approximate cost of a ready list using current quantities. */
export function readyCost(l: ReadyList): string {
  if (live.state !== "ok") return settled("");
  return money(readyTotals(l).total);
}

// A search of ";" parts: every part must match one of the names (accents and case ignored).
export const fits = (names: string[], parts: string[]): boolean =>
  parts.every((p) => names.some((n) => foldAll(n).includes(p)));

export const readyNames = (l: ReadyList): string[] => [
  l.name.es,
  l.name.en,
  ...l.groups.flatMap((g) => g.items.flatMap((i) => [i.es, i.en])),
];

/** A row of the left column: short name, optional "In Agio" tag, and item count pill. */
export function readyRow(l: ReadyList, on: boolean): string {
  const tag =
    l.key === "raid_consumes"
      ? `<span class="lw-tag">${L("En Agio", "In Agio")}</span>`
      : "";
  return `<button type="button" class="lw-item" data-ready="${l.key}" aria-pressed="${on}"><span class="lw-item-main"><span class="lw-item-name">${esc(shortReadyName(l))}</span>${tag}</span><small class="lw-cnt">${uniqueIds(l.groups).length}</small></button>`;
}

const pctTag = (id: number): string => {
  const pct = pctPrice(priceOf(id));
  if (live.state !== "ok" || pct === null || pct === 100) return "";
  return ` <span class="lw-pct ${pct <= 100 ? "good" : "bad"}">${pct}%</span>`;
};

const readyItemRow = (listKey: string, it: ReadyListItem): string => {
  const shown = liveItem(it.id);
  const q = readyQty(listKey, it);
  const p = priceOf(it.id);
  const noPrice = live.state === "ok" && p === null;
  const nm = esc(nameIn(shown));
  const unitCell = noPrice
    ? `<span class="lw-noprice">${L("Sin precio", "No price")}</span>`
    : `${settled(cash(p?.min))}${pctTag(it.id)}`;
  const totalCell = noPrice ? "—" : settled(cash(p ? p.min * q : null));
  return `<tr class="lw-row"><td class="lw-c-item"><span class="it">${item(shown)}</span></td><td class="lw-c-qty"><div class="lw-qty"><button type="button" data-rqty-step="${it.id}:-1" aria-label="${L("Quitar uno de", "Decrease quantity of")} ${nm}">−</button><input type="number" inputmode="numeric" min="1" max="9999" value="${q}" data-rqty="${it.id}" aria-label="${L("Cantidad de", "Quantity of")} ${nm}"><button type="button" data-rqty-step="${it.id}:1" aria-label="${L("Agregar uno de", "Increase quantity of")} ${nm}">+</button></div></td><td class="lw-c-num lw-c-unit">${unitCell}</td><td class="lw-c-num lw-total">${totalCell}</td></tr>`;
};

const readyGroupRows = (listKey: string, g: ReadyGroup): string =>
  `<tr class="lw-sec"><th scope="colgroup" colspan="3">${esc(nameOf(g.name))}</th><td class="lw-c-num">${settled(money(groupSum(listKey, g)))}</td></tr>${g.items.map((it) => readyItemRow(listKey, it)).join("")}`;

/** The opened ready-made list with editable quantities, section subtotals, sticky header and fixed footer. */
export function readyBox(l: ReadyList): string {
  const tot = readyTotals(l);
  const modified = isReadyModified(l.key);
  const missingNote =
    live.state === "ok" && tot.missing > 0
      ? ` · <span class="lw-miss">${L(`${tot.missing} sin precio`, `${tot.missing} without price`)}</span>`
      : "";
  const countText =
    tot.count === 1
      ? L("1 objeto", "1 item")
      : L(`${tot.count} objetos`, `${tot.count} items`);
  return `<div class="lw-detail" data-ready-box="${l.key}">
    <div class="lw-head">
      <button type="button" class="lw-back quiet" data-do="rback" aria-label="${L("Volver a las listas", "Back to lists")}">← ${L("Listas", "Lists")}</button>
      <h2 class="lw-title">${esc(nameOf(l.name))}</h2>
      <div class="lw-acts">
        <button class="main" type="button" data-do="rcopy">${L("Copiar para Agio", "Copy for Agio")}</button>
        <button type="button" class="quiet" data-do="rsave">${L("Guardar en mis listas", "Save to my lists")}</button>
        ${modified ? `<button type="button" class="quiet" data-do="rrestore">${L("Restaurar", "Restore")}</button>` : ""}
      </div>
    </div>
    <div class="lw-scroll" data-keep="lists-table">
      <table class="lw-table">
        <thead><tr><th class="lw-c-item">${L("Objeto", "Item")}</th><th class="lw-c-qty">${L("Cant.", "Qty")}</th><th class="lw-c-num lw-c-unit">${L("Precio", "Price")}</th><th class="lw-c-num">${L("Total", "Total")}</th></tr></thead>
        <tbody>${l.groups.map((g) => readyGroupRows(l.key, g)).join("")}</tbody>
      </table>
    </div>
    <div class="lw-foot">
      <div class="lw-sum" aria-live="polite">
        <span class="lw-count">${countText}${missingNote}</span>
        <span class="lw-grand"><span>${L("Total", "Total")}</span> <b>${settled(money(tot.total))}</b></span>
      </div>
      <span class="lw-qty-note">${L("Las cantidades son para calcular el total. En Agio entran los objetos.", "Quantities are for the total. Agio gets the items.")}</span>
      <button class="main lw-foot-copy" type="button" data-do="rcopy">${L("Copiar para Agio", "Copy for Agio")}</button>
    </div>
  </div>`;
}
