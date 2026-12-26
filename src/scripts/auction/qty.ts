// Per-list item quantity storage for the Auction page panel.
// Stored separately under "listQty" (prefixed by lib/store.ts) so "agio-web.lists"
// remains 100% compatible with the Lists page, codec tests, and the Agio addon.

import { store } from "@/scripts/lib/store";
import type { List } from "@/scripts/lists/codec";

export type QtyMap = Record<string, Record<string, number>>;

const STORE_KEY = "listQty";

export function clampQty(n: number): number {
  if (!Number.isFinite(n)) return 1;
  return Math.max(1, Math.min(9999, Math.round(n)));
}

export function loadQtyMap(): QtyMap {
  const raw = store.get<unknown>(STORE_KEY, {});
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: QtyMap = {};
  for (const [listKey, entries] of Object.entries(raw as Record<string, unknown>)) {
    if (!entries || typeof entries !== "object" || Array.isArray(entries)) continue;
    const clean: Record<string, number> = {};
    for (const [idKey, val] of Object.entries(entries as Record<string, unknown>)) {
      const q = clampQty(Number(val));
      if (q > 1) clean[idKey] = q;
    }
    if (Object.keys(clean).length) out[listKey] = clean;
  }
  return out;
}

export function saveQtyMap(map: QtyMap): boolean {
  return store.set(STORE_KEY, map);
}

export function getQty(map: QtyMap, listName: string, id: number): number {
  const raw = map[listName]?.[String(id)];
  return typeof raw === "number" ? clampQty(raw) : 1;
}

export function setQty(map: QtyMap, listName: string, id: number, qty: number): QtyMap {
  const next = clampQty(qty);
  const entry = { ...(map[listName] ?? {}) };
  if (next <= 1) delete entry[String(id)];
  else entry[String(id)] = next;
  const out = { ...map };
  if (Object.keys(entry).length) out[listName] = entry;
  else delete out[listName];
  return out;
}

export function bumpQty(map: QtyMap, listName: string, id: number, delta: number): QtyMap {
  return setQty(map, listName, id, getQty(map, listName, id) + delta);
}

export function removeQty(map: QtyMap, listName: string, id: number): QtyMap {
  const entry = map[listName];
  if (!entry || !(String(id) in entry)) return map;
  const nextEntry = { ...entry };
  delete nextEntry[String(id)];
  const out = { ...map };
  if (Object.keys(nextEntry).length) out[listName] = nextEntry;
  else delete out[listName];
  return out;
}

export function cloneQtyMap(map: QtyMap): QtyMap {
  const out: QtyMap = {};
  for (const [k, v] of Object.entries(map)) {
    out[k] = { ...v };
  }
  return out;
}

export function listTotals(
  l: List,
  qtyMap: QtyMap,
  priceOf: (id: number) => number | null,
): { sum: number; missing: number; units: number } {
  let sum = 0;
  let missing = 0;
  let units = 0;
  for (const g of l.groups) {
    for (const id of g.items) {
      const q = getQty(qtyMap, l.name, id);
      units += q;
      const p = priceOf(id);
      if (p === null) missing++;
      else sum += p * q;
    }
  }
  return { sum, missing, units };
}
