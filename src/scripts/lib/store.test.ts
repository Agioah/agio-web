import { afterEach, describe, expect, it, vi } from "vitest";
import { store } from "./store";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("store.set", () => {
  it("reports a write the browser keeps", () => {
    const kept = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => kept.get(k) ?? null,
      setItem: (k: string, v: string) => kept.set(k, v),
    });
    expect(store.set("lists", [1])).toBe(true);
    expect(store.get("lists", [])).toEqual([1]);
  });

  it("reports a refused write (full storage) and keeps what was stored before", () => {
    const kept = new Map<string, string>([["agio-web.lists", "[9]"]]);
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => kept.get(k) ?? null,
      setItem: () => {
        throw new DOMException("full", "QuotaExceededError");
      },
    });
    expect(store.set("lists", [1, 2, 3])).toBe(false);
    expect(store.get("lists", [])).toEqual([9]);
  });
});
