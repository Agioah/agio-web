// Per-list quantity lifecycle helpers for the Lists page.
// Uses @/scripts/auction/qty (shared "listQty" store key) so the Lists page and the Auction panel
// always show the exact same quantities per list.

import {
  cloneQtyMap,
  getQty,
  loadQtyMap,
  removeQty,
  saveQtyMap,
  setQty,
  type QtyMap,
} from "@/scripts/auction/qty";

export type SavedListQty = Record<string, number> | null;

let qtyMap: QtyMap = loadQtyMap();

/** Reloads quantities from localStorage (e.g. on page init or cross-tab storage event). */
export function reloadQtyMap(): QtyMap {
  qtyMap = loadQtyMap();
  return qtyMap;
}

/** Returns the current in-memory map (read-only snapshot for callers/tests). */
export function currentQtyMap(): QtyMap {
  return qtyMap;
}

/** Reads the quantity of an item in a specific list (defaults to 1). */
export function ownQty(listName: string, id: number): number {
  return getQty(qtyMap, listName, id);
}

/** Sets and persists the quantity of an item in a specific list. */
export function setOwnQty(listName: string, id: number, qty: number): boolean {
  qtyMap = setQty(qtyMap, listName, id, qty);
  return saveQtyMap(qtyMap);
}

/** Removes and persists the quantity entry of a single item from a specific list. */
export function removeOwnQty(listName: string, id: number): boolean {
  qtyMap = removeQty(qtyMap, listName, id);
  return saveQtyMap(qtyMap);
}

/** Returns a detached clone of a list's stored quantities (> 1), or null if it has none. */
export function snapshotListQty(listName: string): SavedListQty {
  const entry = qtyMap[listName];
  if (!entry || !Object.keys(entry).length) return null;
  return { ...entry };
}

/** Deletes all quantities of a list name and persists. */
export function dropListQty(listName: string): boolean {
  if (!(listName in qtyMap)) return true;
  const next = cloneQtyMap(qtyMap);
  delete next[listName];
  qtyMap = next;
  return saveQtyMap(qtyMap);
}

/** Restores a previously snapshotted set of quantities under `listName` and persists. */
export function restoreListQty(listName: string, saved: SavedListQty): boolean {
  const next = cloneQtyMap(qtyMap);
  if (saved && Object.keys(saved).length) {
    next[listName] = { ...saved };
  } else {
    delete next[listName];
  }
  qtyMap = next;
  return saveQtyMap(qtyMap);
}

/** Moves quantities when a list is renamed from `oldName` to `newName` and persists. */
export function renameListQty(oldName: string, newName: string): boolean {
  if (oldName === newName) return true;
  const next = cloneQtyMap(qtyMap);
  const moved = next[oldName];
  delete next[oldName];
  if (moved && Object.keys(moved).length) {
    next[newName] = moved;
  } else {
    delete next[newName];
  }
  qtyMap = next;
  return saveQtyMap(qtyMap);
}

/** Replaces all quantities of a list with the given entries (used when saving a ready list) and persists. */
export function setListQtyEntries(
  listName: string,
  entries: Record<string, number>,
): boolean {
  const next = cloneQtyMap(qtyMap);
  const clean: Record<string, number> = {};
  for (const [idKey, val] of Object.entries(entries)) {
    const numId = Number(idKey);
    if (!Number.isFinite(numId)) continue;
    const tmp = setQty({}, listName, numId, val);
    const q = tmp[listName]?.[String(numId)];
    if (q !== undefined && q > 1) clean[String(numId)] = q;
  }
  if (Object.keys(clean).length) next[listName] = clean;
  else delete next[listName];
  qtyMap = next;
  return saveQtyMap(qtyMap);
}
