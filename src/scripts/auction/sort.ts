// Pure sorting and URL state helpers for the Auction page.

import type { ListMode } from "./state";

export type SortCol = "" | "name" | "price" | "pct";
export type SortDir = "asc" | "desc";

export interface SortableRow {
  id: number;
  name: string;
  min: number;
  pct: number | null;
  sales: number;
}

export interface AuctionUrlState {
  mode: ListMode;
  cat: string;
  item: number | null;
  find: string;
  sort: SortCol;
  dir: SortDir;
}

const VALID_SORTS = new Set<string>(["name", "price", "pct"]);

/** Cycles column sort: first click sorts ascending, repeating toggles direction. */
export function nextSort(
  currentCol: SortCol,
  currentDir: SortDir,
  clickedCol: Exclude<SortCol, "">,
): { col: SortCol; dir: SortDir } {
  if (currentCol !== clickedCol) return { col: clickedCol, dir: "asc" };
  return { col: clickedCol, dir: currentDir === "asc" ? "desc" : "asc" };
}

/** Sorts auction rows by column, or by best-sellers sales when no column sort is active. */
export function sortAuctionRows<T extends SortableRow>(
  rows: T[],
  listMode: ListMode,
  hasSearch: boolean,
  sortCol: SortCol,
  sortDir: SortDir,
  localeTag: string,
): T[] {
  const out = rows.slice();
  const sign = sortDir === "desc" ? -1 : 1;
  if (sortCol === "name") {
    out.sort((a, b) => a.name.localeCompare(b.name, localeTag) * sign);
  } else if (sortCol === "price") {
    out.sort((a, b) => (a.min - b.min) * sign || a.name.localeCompare(b.name, localeTag));
  } else if (sortCol === "pct") {
    out.sort((a, b) => {
      const ap = a.pct ?? (sortDir === "asc" ? Infinity : -Infinity);
      const bp = b.pct ?? (sortDir === "asc" ? Infinity : -Infinity);
      return (ap - bp) * sign || a.min - b.min;
    });
  } else if (listMode === "top" && !hasSearch) {
    out.sort((a, b) => b.sales - a.sales || a.min - b.min);
  }
  return out;
}

/** Parses auction state from window.location.search. */
export function parseAuctionUrl(search: string): Partial<AuctionUrlState> {
  const params = new URLSearchParams(search);
  const out: Partial<AuctionUrlState> = {};
  const cat = params.get("cat");
  if (cat !== null && /^\d+(\/\d+)?$/.test(cat)) {
    out.cat = cat;
    out.mode = "cats";
  }
  const mode = params.get("mode");
  if (mode === "top" || mode === "cats") out.mode = mode;
  const itemRaw = params.get("item");
  if (itemRaw !== null) {
    const n = Number(itemRaw);
    if (Number.isInteger(n) && n > 0) out.item = n;
  }
  const find = params.get("q");
  if (find !== null) out.find = find;
  const sort = params.get("sort");
  if (sort !== null && VALID_SORTS.has(sort)) {
    out.sort = sort as SortCol;
    out.dir = params.get("dir") === "desc" ? "desc" : "asc";
  }
  return out;
}

/** Builds a clean query string for the current auction state (omitting default values). */
export function buildAuctionSearch(state: AuctionUrlState): string {
  const params = new URLSearchParams();
  if (state.mode === "cats" && state.cat) params.set("cat", state.cat);
  else if (state.mode === "cats") params.set("mode", "cats");
  if (state.item !== null && state.item > 0) params.set("item", String(state.item));
  if (state.find.trim()) params.set("q", state.find.trim());
  if (state.sort) {
    params.set("sort", state.sort);
    if (state.dir === "desc") params.set("dir", "desc");
  }
  const s = params.toString();
  return s ? `?${s}` : "";
}
