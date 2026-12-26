import { describe, expect, it } from "vitest";
import type { List } from "@/scripts/lists/codec";
import { bumpQty, clampQty, getQty, listTotals, removeQty, setQty } from "./qty";

describe("qty storage helpers", () => {
  it("clamps invalid or out-of-range quantities", () => {
    expect(clampQty(0)).toBe(1);
    expect(clampQty(-3)).toBe(1);
    expect(clampQty(NaN)).toBe(1);
    expect(clampQty(2.6)).toBe(3);
    expect(clampQty(20000)).toBe(9999);
  });

  it("omits default qty=1 from the map to keep storage tiny", () => {
    let m = setQty({}, "Mi raid", 10, 3);
    expect(getQty(m, "Mi raid", 10)).toBe(3);
    m = bumpQty(m, "Mi raid", 10, -2);
    expect(getQty(m, "Mi raid", 10)).toBe(1);
    expect(m["Mi raid"]).toBeUndefined();
  });

  it("removes item quantities cleanly", () => {
    const m = setQty({}, "Mi raid", 10, 5);
    expect(removeQty(m, "Mi raid", 10)).toEqual({});
  });

  it("computes total sum, units, and missing prices", () => {
    const list: List = { name: "Mi raid", groups: [{ name: "Grupo", items: [1, 2, 3] }] };
    const m = setQty({}, "Mi raid", 1, 4);
    const prices = new Map<number, number>([
      [1, 100],
      [2, 50],
    ]);
    expect(listTotals(list, m, (id) => prices.get(id) ?? null)).toEqual({
      sum: 450,
      missing: 1,
      units: 6,
    });
  });
});
