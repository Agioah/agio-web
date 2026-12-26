import { describe, expect, it } from "vitest";
import { isLinkCode, isRef } from "./shape";

describe("isLinkCode", () => {
  it("accepts the code shape of Agio Sync", () => {
    expect(isLinkCode("ABCD-2345")).toBe(true);
    expect(isLinkCode("abcd-2345")).toBe(true);
  });

  it("refuses anything else, markup included", () => {
    for (const value of [
      "",
      "ABCD2345",
      "ABCD-234",
      "ABCD-23456",
      "ABCD-2345 ",
      "AB\"><img src=x onerror=alert(1)>",
      "ABCD-23%35",
      "ABC/-2345",
      "https://vault.agioah.com",
    ])
      expect(isLinkCode(value), value).toBe(false);
  });
});

describe("isRef", () => {
  it("accepts letters, digits and dashes up to 40 characters", () => {
    expect(isRef("REF-4821")).toBe(true);
    expect(isRef("a".repeat(40))).toBe(true);
  });

  it("refuses empty, long and markup values", () => {
    expect(isRef("")).toBe(false);
    expect(isRef("a".repeat(41))).toBe(false);
    expect(isRef("<b>x</b>")).toBe(false);
    expect(isRef("REF 4821")).toBe(false);
  });
});
