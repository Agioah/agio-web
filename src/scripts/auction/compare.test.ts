import { describe, expect, it } from "vitest";
import { compareBarWidth } from "./compare";

describe("compareBarWidth", () => {
  it("returns 0 when price or max is missing or zero", () => {
    expect(compareBarWidth(0, 100)).toBe(0);
    expect(compareBarWidth(50, 0)).toBe(0);
    expect(compareBarWidth(-10, 100)).toBe(0);
  });

  it("scales proportionally and clamps to [4, 100]", () => {
    expect(compareBarWidth(1, 1000)).toBe(4);
    expect(compareBarWidth(500, 1000)).toBe(50);
    expect(compareBarWidth(1000, 1000)).toBe(100);
    expect(compareBarWidth(1500, 1000)).toBe(100);
  });
});
