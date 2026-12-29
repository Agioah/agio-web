import { describe, expect, it } from "vitest";
import { clampSplit, splitFromPointer, splitOf } from "./compare";

describe("clampSplit", () => {
  it("keeps a place inside 0 to 100", () => {
    expect(clampSplit(-5)).toBe(0);
    expect(clampSplit(37.5)).toBe(37.5);
    expect(clampSplit(140)).toBe(100);
  });

  it("gives the middle for a value that is not a number", () => {
    expect(clampSplit(Number.NaN)).toBe(50);
    expect(clampSplit(Number.POSITIVE_INFINITY)).toBe(50);
  });
});

describe("splitOf", () => {
  it("writes the place as a percentage for the custom property", () => {
    expect(splitOf(50)).toBe("50%");
    expect(splitOf(200)).toBe("100%");
  });
});

describe("splitFromPointer", () => {
  it("maps the pointer to the picture's width", () => {
    const rect = { left: 100, width: 400 };
    expect(splitFromPointer(100, rect)).toBe(0);
    expect(splitFromPointer(300, rect)).toBe(50);
    expect(splitFromPointer(500, rect)).toBe(100);
  });

  it("clamps a pointer outside the picture, and has no place for an empty picture", () => {
    const rect = { left: 100, width: 400 };
    expect(splitFromPointer(20, rect)).toBe(0);
    expect(splitFromPointer(900, rect)).toBe(100);
    expect(splitFromPointer(10, { left: 0, width: 0 })).toBe(50);
  });
});
