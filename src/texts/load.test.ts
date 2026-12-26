import { afterEach, describe, expect, it, vi } from "vitest";
import { loadTexts } from "./load";

describe("loadTexts", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("needs no download for English or Spanish: their texts are in the scripts", async () => {
    expect(await loadTexts("en")).toBe(true);
    expect(await loadTexts("es")).toBe(true);
  });

  it("takes the language of the address when none is given", async () => {
    vi.stubGlobal("location", { pathname: "/es/listas" });
    expect(await loadTexts()).toBe(true);
  });
});
