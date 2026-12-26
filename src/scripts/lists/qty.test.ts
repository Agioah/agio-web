import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getQty, loadQtyMap } from "@/scripts/auction/qty";
import {
  currentQtyMap,
  dropListQty,
  ownQty,
  reloadQtyMap,
  removeOwnQty,
  renameListQty,
  restoreListQty,
  setListQtyEntries,
  setOwnQty,
  snapshotListQty,
} from "./qty";

function createMemoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      data.set(k, v);
    },
    removeItem: (k: string) => {
      data.delete(k);
    },
    clear: () => {
      data.clear();
    },
    key: (i: number) => [...data.keys()][i] ?? null,
    get length() {
      return data.size;
    },
  };
}

let storage: ReturnType<typeof createMemoryStorage>;

beforeEach(() => {
  storage = createMemoryStorage();
  vi.stubGlobal("localStorage", storage);
  reloadQtyMap();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("lists per-list quantity lifecycle", () => {
  it("isolates quantities between list A and list B and persists across reload", () => {
    setOwnQty("List A", 13446, 5);
    setOwnQty("List B", 13446, 2);

    expect(ownQty("List A", 13446)).toBe(5);
    expect(ownQty("List B", 13446)).toBe(2);

    // Reload from localStorage (simulates page refresh)
    reloadQtyMap();
    expect(ownQty("List A", 13446)).toBe(5);
    expect(ownQty("List B", 13446)).toBe(2);

    // Shared key matches auction/qty.ts
    const raw = loadQtyMap();
    expect(getQty(raw, "List A", 13446)).toBe(5);
    expect(getQty(raw, "List B", 13446)).toBe(2);
  });

  it("keeps quantities when renaming a list", () => {
    setOwnQty("Old", 13444, 7);
    setOwnQty("Other", 13444, 3);

    renameListQty("Old", "Renamed");
    reloadQtyMap();

    expect(ownQty("Old", 13444)).toBe(1);
    expect(ownQty("Renamed", 13444)).toBe(7);
    expect(ownQty("Other", 13444)).toBe(3);
  });

  it("clears target quantities when renaming an empty-qty list over an existing name", () => {
    setOwnQty("Stale", 13444, 9);
    renameListQty("Clean", "Stale");
    reloadQtyMap();
    expect(ownQty("Stale", 13444)).toBe(1);
  });

  it("drops quantities on delete and restores them on Undo", () => {
    setOwnQty("Raid", 13510, 4);
    setOwnQty("Raid", 13446, 10);

    const saved = snapshotListQty("Raid");
    expect(saved).toEqual({ "13510": 4, "13446": 10 });

    dropListQty("Raid");
    reloadQtyMap();
    expect(ownQty("Raid", 13510)).toBe(1);
    expect(ownQty("Raid", 13446)).toBe(1);

    restoreListQty("Raid", saved);
    reloadQtyMap();
    expect(ownQty("Raid", 13510)).toBe(4);
    expect(ownQty("Raid", 13446)).toBe(10);
  });

  it("leaves a new or imported list with the name of a deleted list clean", () => {
    setOwnQty("Temp", 13446, 8);
    dropListQty("Temp");
    reloadQtyMap();

    // New/imported list reusing "Temp" starts at qty 1 for all items
    expect(ownQty("Temp", 13446)).toBe(1);
    expect(currentQtyMap()["Temp"]).toBeUndefined();
  });

  it("removes a single item quantity and supports restoring it on Undo", () => {
    setOwnQty("Bags", 13446, 5);
    setOwnQty("Bags", 13444, 3);

    const prev = ownQty("Bags", 13446);
    removeOwnQty("Bags", 13446);
    reloadQtyMap();

    expect(ownQty("Bags", 13446)).toBe(1);
    expect(ownQty("Bags", 13444)).toBe(3);

    // Undo restores item quantity
    setOwnQty("Bags", 13446, prev);
    reloadQtyMap();
    expect(ownQty("Bags", 13446)).toBe(5);
  });

  it("stores on-screen quantities when saving a ready list as an own list", () => {
    setListQtyEntries("Dungeon: Healer", {
      "13444": 5,
      "13446": 10,
      "13511": 1,
    });
    reloadQtyMap();

    expect(ownQty("Dungeon: Healer", 13444)).toBe(5);
    expect(ownQty("Dungeon: Healer", 13446)).toBe(10);
    expect(ownQty("Dungeon: Healer", 13511)).toBe(1);
    expect("13511" in (currentQtyMap()["Dungeon: Healer"] ?? {})).toBe(false);
  });

  it("reloads changes written by the auction panel or another open tab", () => {
    storage.setItem(
      "agio-web.listQty",
      JSON.stringify({ "Shared": { "13446": 6 } }),
    );
    reloadQtyMap();
    expect(ownQty("Shared", 13446)).toBe(6);
  });
});
