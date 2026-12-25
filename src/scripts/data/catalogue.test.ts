import { afterEach, describe, expect, it, vi } from "vitest";
import { itemIdByName, liveItem } from "./catalogue";
import { live, type LiveItem } from "./live";

const item = (id: number, es: string, en: string): LiveItem => ({
  id,
  es,
  en,
  q: 1,
  lvl: 1,
  cls: 0,
  sub: 0,
  icon: 0,
});

afterEach(() => {
  live.catalogue = null;
  vi.restoreAllMocks();
});

describe("liveItem", () => {
  it("warns once per missing id, with the id only, and the page goes on", () => {
    live.catalogue = new Map([[14047, item(14047, "Paño rúnico", "Runecloth")]]);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(liveItem(99991).es).toBe("Objeto 99991");
    expect(liveItem(99991).en).toBe("Item 99991");
    liveItem(99991);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith("agio: item id not in the catalogue", 99991);
  });

  it("does not warn for a known id, nor before the catalogue is loaded", () => {
    live.catalogue = new Map([[14047, item(14047, "Paño rúnico", "Runecloth")]]);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(liveItem(14047).es).toBe("Paño rúnico");
    live.catalogue = null;
    liveItem(88881);
    expect(warn).not.toHaveBeenCalled();
  });
});

describe("itemIdByName", () => {
  it("finds an item by either name, folded, and returns null when none has it", () => {
    live.catalogue = new Map([[14047, item(14047, "Paño rúnico", "Runecloth")]]);
    expect(itemIdByName("paño RÚNICO")).toBe(14047);
    expect(itemIdByName("runecloth")).toBe(14047);
    expect(itemIdByName("nada de esto")).toBeNull();
  });

  it("returns null while the catalogue is not loaded", () => {
    live.catalogue = null;
    expect(itemIdByName("Runecloth")).toBeNull();
  });
});
