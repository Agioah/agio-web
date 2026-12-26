import { describe, expect, it } from "vitest";
import { buildAuctionSearch, nextSort, parseAuctionUrl, sortAuctionRows } from "./sort";

describe("nextSort", () => {
  it("starts ascending on a new column and toggles direction on repeat", () => {
    expect(nextSort("", "asc", "price")).toEqual({ col: "price", dir: "asc" });
    expect(nextSort("price", "asc", "price")).toEqual({ col: "price", dir: "desc" });
    expect(nextSort("price", "desc", "price")).toEqual({ col: "price", dir: "asc" });
    expect(nextSort("price", "desc", "pct")).toEqual({ col: "pct", dir: "asc" });
  });
});

describe("sortAuctionRows", () => {
  const rows = [
    { id: 1, name: "Poción", min: 2800, pct: 83, sales: 10 },
    { id: 2, name: "Elixir", min: 2300, pct: 97, sales: 35 },
    { id: 3, name: "Aceite", min: 1000, pct: null, sales: 20 },
  ];

  it("sorts best sellers by sales descending when no column sort is active", () => {
    expect(sortAuctionRows(rows, "top", false, "", "asc", "es").map((r) => r.id)).toEqual([2, 3, 1]);
  });

  it("sorts by price ascending and descending", () => {
    expect(sortAuctionRows(rows, "top", false, "price", "asc", "es").map((r) => r.id)).toEqual([3, 2, 1]);
    expect(sortAuctionRows(rows, "top", false, "price", "desc", "es").map((r) => r.id)).toEqual([1, 2, 3]);
  });

  it("sorts by % market keeping null percentages at the end", () => {
    expect(sortAuctionRows(rows, "top", false, "pct", "asc", "es").map((r) => r.id)).toEqual([1, 2, 3]);
    expect(sortAuctionRows(rows, "top", false, "pct", "desc", "es").map((r) => r.id)).toEqual([2, 1, 3]);
  });

  it("sorts by localized name", () => {
    expect(sortAuctionRows(rows, "top", false, "name", "asc", "es").map((r) => r.name)).toEqual([
      "Aceite",
      "Elixir",
      "Poción",
    ]);
  });
});

describe("auction URL sync", () => {
  it("omits defaults in buildAuctionSearch", () => {
    expect(
      buildAuctionSearch({ mode: "top", cat: "", item: null, find: "", sort: "", dir: "asc" }),
    ).toBe("");
  });

  it("round-trips category, item, search, and sort", () => {
    const state = {
      mode: "cats" as const,
      cat: "3/1",
      item: 13446,
      find: "elixir",
      sort: "price" as const,
      dir: "desc" as const,
    };
    const qs = buildAuctionSearch(state);
    expect(parseAuctionUrl(qs)).toEqual(state);
  });

  it("ignores malformed item and category params", () => {
    expect(parseAuctionUrl("?cat=bad&item=-5&sort=invalid")).toEqual({});
  });
});
