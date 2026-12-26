import { describe, expect, it } from "vitest";
import type { List } from "@/scripts/lists/codec";
import {
  applyItemDrop,
  applyRemove,
  applyReorder,
  computeDropIndex,
  computeEdgeScroll,
  computeTilt,
  pastThreshold,
  takeSnapshot,
} from "./drag-logic";
import type { QtyMap } from "./qty";

const sampleLists = (): List[] => [
  { name: "Mi raid", groups: [{ name: "Grupo", items: [10, 20, 30] }] },
  { name: "Alquimia", groups: [{ name: "Grupo", items: [40] }] },
];

describe("pastThreshold", () => {
  it("stays false under 6 px and flips true at 6 px", () => {
    expect(pastThreshold(10, 10, 13, 14, 6)).toBe(false);
    expect(pastThreshold(10, 10, 16, 10, 6)).toBe(true);
    expect(pastThreshold(0, 0, 5, 5, 6)).toBe(true);
  });
});

describe("computeDropIndex", () => {
  const rects = [
    { top: 0, bottom: 40 },
    { top: 44, bottom: 84 },
    { top: 88, bottom: 128 },
  ];

  it("places pointer before first midpoint at index 0", () => {
    expect(computeDropIndex(10, rects)).toBe(0);
  });

  it("places pointer between rows at the exact gap index", () => {
    expect(computeDropIndex(50, rects)).toBe(1);
    expect(computeDropIndex(95, rects)).toBe(2);
  });

  it("places pointer after last midpoint at end of list", () => {
    expect(computeDropIndex(150, rects)).toBe(3);
  });

  it("returns 0 for an empty list", () => {
    expect(computeDropIndex(120, [])).toBe(0);
  });
});

describe("computeEdgeScroll", () => {
  it("returns 0 in the middle of the container", () => {
    expect(computeEdgeScroll(150, 0, 300, 48, 14)).toBe(0);
  });

  it("scrolls up faster closer to the top edge", () => {
    const gentle = computeEdgeScroll(40, 0, 300, 48, 14);
    const fast = computeEdgeScroll(4, 0, 300, 48, 14);
    expect(gentle).toBeLessThan(0);
    expect(fast).toBeLessThan(gentle);
  });

  it("scrolls down faster closer to the bottom edge", () => {
    const gentle = computeEdgeScroll(260, 0, 300, 48, 14);
    const fast = computeEdgeScroll(296, 0, 300, 48, 14);
    expect(gentle).toBeGreaterThan(0);
    expect(fast).toBeGreaterThan(gentle);
  });
});

describe("computeTilt", () => {
  it("clamps tilt and disables it under reduced motion", () => {
    expect(computeTilt(100, false)).toBe(6);
    expect(computeTilt(-100, false)).toBe(-6);
    expect(computeTilt(100, true)).toBe(0);
  });
});

describe("applyItemDrop", () => {
  it("inserts a new item at the exact gap position", () => {
    const res = applyItemDrop(sampleLists(), 0, {}, 99, null, 1, "Mi lista");
    expect(res.outcome.action).toBe("added");
    expect(res.lists[0].groups[0].items).toEqual([10, 99, 20, 30]);
    expect(res.outcome.snapshot.lists[0].groups[0].items).toEqual([10, 20, 30]);
  });

  it("creates 'Mi lista' automatically when there are no lists", () => {
    const res = applyItemDrop([], 0, {}, 55, null, 0, "Mi lista");
    expect(res.outcome.action).toBe("created");
    expect(res.lists.length).toBe(1);
    expect(res.lists[0].name).toBe("Mi lista");
    expect(res.lists[0].groups[0].items).toEqual([55]);
  });

  it("keeps quantity untouched and reports already when item exists and no index is given", () => {
    const q: QtyMap = { "Mi raid": { "20": 2 } };
    const res = applyItemDrop(sampleLists(), 0, q, 20, null, null, "Mi lista");
    expect(res.outcome.action).toBe("already");
    expect(res.outcome.changed).toBe(false);
    expect(res.outcome.newQty).toBe(2);
    expect(res.qtyMap["Mi raid"]?.["20"]).toBe(2);
    expect(res.lists[0].groups[0].items).toEqual([10, 20, 30]);
  });

  it("reorders an existing item without changing its stored quantity when dropped at a new position", () => {
    const q: QtyMap = { "Mi raid": { "20": 2 } };
    const res = applyItemDrop(sampleLists(), 0, q, 20, null, 0, "Mi lista");
    expect(res.outcome.action).toBe("reordered");
    expect(res.outcome.changed).toBe(true);
    expect(res.outcome.newQty).toBe(2);
    expect(res.qtyMap["Mi raid"]?.["20"]).toBe(2);
    expect(res.lists[0].groups[0].items).toEqual([20, 10, 30]);
  });

  it("drops into another list selected from the menu", () => {
    const res = applyItemDrop(sampleLists(), 0, {}, 77, 1, 0, "Mi lista");
    expect(res.cur).toBe(1);
    expect(res.lists[1].groups[0].items).toEqual([77, 40]);
    expect(res.lists[0].groups[0].items).toEqual([10, 20, 30]);
  });
});

describe("applyReorder and applyRemove with undo snapshot", () => {
  it("reorders an item inside the active list", () => {
    const res = applyReorder(sampleLists(), 0, {}, 10, 3);
    expect(res.outcome.changed).toBe(true);
    expect(res.lists[0].groups[0].items).toEqual([20, 30, 10]);
  });

  it("does not report change when dropped at same slot", () => {
    const res = applyReorder(sampleLists(), 0, {}, 20, 1);
    expect(res.outcome.changed).toBe(false);
  });

  it("removes an item and clears its quantity while keeping undo snapshot", () => {
    const q: QtyMap = { "Mi raid": { "20": 4 } };
    const snap = takeSnapshot(sampleLists(), 0, q);
    const res = applyRemove(sampleLists(), 0, q, 20);
    expect(res.outcome.changed).toBe(true);
    expect(res.lists[0].groups[0].items).toEqual([10, 30]);
    expect(res.qtyMap["Mi raid"]?.["20"]).toBeUndefined();
    expect(res.outcome.snapshot).toEqual(snap);
  });
});
