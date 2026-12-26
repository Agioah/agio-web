// Pure drag-and-drop calculations and list mutation helpers with full Undo support.
// No DOM access here so every rule can be unit-tested cleanly.

import { newGroup, type List } from "@/scripts/lists/codec";
import { cloneQtyMap, removeQty, setQty, type QtyMap } from "./qty";

export interface RowRect {
  top: number;
  bottom: number;
}

export interface ListSnapshot {
  lists: List[];
  cur: number;
  qtyMap: QtyMap;
}

export interface DropOutcome {
  changed: boolean;
  action: "added" | "already" | "reordered" | "removed" | "created";
  listIndex: number;
  listName: string;
  itemId: number;
  newQty: number;
  snapshot: ListSnapshot;
}

export function cloneLists(lists: List[]): List[] {
  return lists.map((l) => ({
    name: l.name,
    groups: l.groups.map((g) => ({ name: g.name, items: g.items.slice() })),
  }));
}

export function takeSnapshot(lists: List[], cur: number, qtyMap: QtyMap): ListSnapshot {
  return { lists: cloneLists(lists), cur, qtyMap: cloneQtyMap(qtyMap) };
}

/** True once pointer moved at least `threshold` px from its press point. */
export function pastThreshold(
  x0: number,
  y0: number,
  x: number,
  y: number,
  threshold = 6,
): boolean {
  return Math.hypot(x - x0, y - y0) >= threshold;
}

/** Computes insertion index inside a list based on vertical pointer position. */
export function computeDropIndex(pointerY: number, rects: readonly RowRect[]): number {
  for (let i = 0; i < rects.length; i++) {
    const mid = (rects[i].top + rects[i].bottom) / 2;
    if (pointerY < mid) return i;
  }
  return rects.length;
}

/**
 * Computes auto-scroll delta (px per frame) when pointer is near top/bottom edge.
 * Speed scales smoothly from 0 at edge threshold up to `maxSpeed` at the edge.
 */
export function computeEdgeScroll(
  pointerY: number,
  top: number,
  bottom: number,
  edgeSize = 48,
  maxSpeed = 14,
): number {
  if (bottom <= top || edgeSize <= 0) return 0;
  if (pointerY >= top && pointerY < top + edgeSize) {
    const ratio = (top + edgeSize - pointerY) / edgeSize;
    return -Math.round(ratio * ratio * maxSpeed * 100) / 100;
  }
  if (pointerY <= bottom && pointerY > bottom - edgeSize) {
    const ratio = (pointerY - (bottom - edgeSize)) / edgeSize;
    return Math.round(ratio * ratio * maxSpeed * 100) / 100;
  }
  return 0;
}

/** Clamps a slight drag card tilt angle (degrees) based on horizontal pointer velocity. */
export function computeTilt(dx: number, reducedMotion: boolean): number {
  if (reducedMotion) return 0;
  return Math.max(-6, Math.min(6, dx * 0.25));
}

function findItemPosition(l: List, id: number): { g: number; idx: number } | null {
  for (let g = 0; g < l.groups.length; g++) {
    const idx = l.groups[g].items.indexOf(id);
    if (idx !== -1) return { g, idx };
  }
  return null;
}

/** Flat item list across groups for index-based insertion inside the Auction panel. */
export function flattenItems(l: List): number[] {
  const out: number[] = [];
  for (const g of l.groups) out.push(...g.items);
  return out;
}

/** Drops an auction item into a list (creating defaultListName if there are no lists). */
export function applyItemDrop(
  lists: List[],
  cur: number,
  qtyMap: QtyMap,
  itemId: number,
  targetListIndex: number | null,
  insertIndex: number | null,
  defaultListName: string,
): { lists: List[]; cur: number; qtyMap: QtyMap; outcome: DropOutcome } {
  const snapshot = takeSnapshot(lists, cur, qtyMap);
  const nextLists = cloneLists(lists);
  let nextCur = cur;
  let created = false;

  if (!nextLists.length) {
    nextLists.push({ name: defaultListName, groups: [newGroup()] });
    nextCur = 0;
    created = true;
  } else if (targetListIndex !== null && targetListIndex >= 0 && targetListIndex < nextLists.length) {
    nextCur = targetListIndex;
  }

  const target = nextLists[nextCur];
  if (!target.groups.length) target.groups.push(newGroup());

  const existing = findItemPosition(target, itemId);
  if (existing) {
    const keptQty = qtyMap[target.name]?.[String(itemId)] ?? 1;
    if (insertIndex === null) {
      return {
        lists: nextLists,
        cur: nextCur,
        qtyMap,
        outcome: {
          changed: false,
          action: "already",
          listIndex: nextCur,
          listName: target.name,
          itemId,
          newQty: keptQty,
          snapshot,
        },
      };
    }
    const reordered = applyReorder(nextLists, nextCur, qtyMap, itemId, insertIndex);
    return {
      lists: reordered.lists,
      cur: nextCur,
      qtyMap,
      outcome: {
        changed: reordered.outcome.changed,
        action: reordered.outcome.changed ? "reordered" : "already",
        listIndex: nextCur,
        listName: target.name,
        itemId,
        newQty: keptQty,
        snapshot,
      },
    };
  }

  // Insert into first group at requested flat index (clamped).
  const firstGroup = target.groups[0].items;
  const at =
    insertIndex === null
      ? firstGroup.length
      : Math.max(0, Math.min(firstGroup.length, insertIndex));
  firstGroup.splice(at, 0, itemId);

  return {
    lists: nextLists,
    cur: nextCur,
    qtyMap: setQty(qtyMap, target.name, itemId, 1),
    outcome: {
      changed: true,
      action: created ? "created" : "added",
      listIndex: nextCur,
      listName: target.name,
      itemId,
      newQty: 1,
      snapshot,
    },
  };
}

/** Reorders an item within the active list to `insertIndex`. */
export function applyReorder(
  lists: List[],
  cur: number,
  qtyMap: QtyMap,
  itemId: number,
  insertIndex: number,
): { lists: List[]; cur: number; qtyMap: QtyMap; outcome: DropOutcome } {
  const snapshot = takeSnapshot(lists, cur, qtyMap);
  const nextLists = cloneLists(lists);
  const target = nextLists[cur];
  if (!target) {
    return {
      lists: nextLists,
      cur,
      qtyMap,
      outcome: {
        changed: false,
        action: "reordered",
        listIndex: cur,
        listName: "",
        itemId,
        newQty: 1,
        snapshot,
      },
    };
  }
  const pos = findItemPosition(target, itemId);
  if (!pos) {
    return {
      lists: nextLists,
      cur,
      qtyMap,
      outcome: {
        changed: false,
        action: "reordered",
        listIndex: cur,
        listName: target.name,
        itemId,
        newQty: 1,
        snapshot,
      },
    };
  }

  const group = target.groups[pos.g].items;
  const fromIdx = pos.idx;
  group.splice(fromIdx, 1);
  const adjusted = insertIndex > fromIdx ? insertIndex - 1 : insertIndex;
  const toIdx = Math.max(0, Math.min(group.length, adjusted));
  group.splice(toIdx, 0, itemId);

  const changed = toIdx !== fromIdx;
  return {
    lists: nextLists,
    cur,
    qtyMap,
    outcome: {
      changed,
      action: "reordered",
      listIndex: cur,
      listName: target.name,
      itemId,
      newQty: qtyMap[target.name]?.[String(itemId)] ?? 1,
      snapshot,
    },
  };
}

/** Removes an item from the active list and clears its stored quantity. */
export function applyRemove(
  lists: List[],
  cur: number,
  qtyMap: QtyMap,
  itemId: number,
): { lists: List[]; cur: number; qtyMap: QtyMap; outcome: DropOutcome } {
  const snapshot = takeSnapshot(lists, cur, qtyMap);
  const nextLists = cloneLists(lists);
  const target = nextLists[cur];
  if (!target) {
    return {
      lists: nextLists,
      cur,
      qtyMap,
      outcome: {
        changed: false,
        action: "removed",
        listIndex: cur,
        listName: "",
        itemId,
        newQty: 0,
        snapshot,
      },
    };
  }
  const before = findItemPosition(target, itemId);
  for (const g of target.groups) {
    g.items = g.items.filter((x) => x !== itemId);
  }
  return {
    lists: nextLists,
    cur,
    qtyMap: removeQty(qtyMap, target.name, itemId),
    outcome: {
      changed: Boolean(before),
      action: "removed",
      listIndex: cur,
      listName: target.name,
      itemId,
      newQty: 0,
      snapshot,
    },
  };
}
