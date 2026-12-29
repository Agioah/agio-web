import { describe, expect, it } from "vitest";
import { changelogTarget } from "./language";

describe("changelogTarget", () => {
  it("sends a visitor who chose another language to the home page of that language", () => {
    expect(changelogTarget("es", ["en-US"])).toBe("/es");
    expect(changelogTarget("de", ["en-US"])).toBe("/de");
    expect(changelogTarget("zh-tw", ["en-US"])).toBe("/zh-tw");
  });

  it("keeps an English visitor on the changelog page", () => {
    expect(changelogTarget("en", ["es-ES"])).toBeNull();
  });

  it("follows the browser for Automatic: Spanish goes home, English stays", () => {
    expect(changelogTarget("auto", ["es-MX", "en"])).toBe("/es");
    expect(changelogTarget("auto", ["en-US"])).toBeNull();
    expect(changelogTarget("auto", ["ja"])).toBeNull();
  });
});
