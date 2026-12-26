// The choices and live UI state of the Auction page.
// Category, mode, open item, search and sort are synchronized with the URL query string.

import { PAGE_SIZE } from "@/scripts/data/live";
import { buildAuctionSearch, parseAuctionUrl, type SortCol, type SortDir } from "./sort";
import type { ListSnapshot } from "./drag-logic";

export type ListMode = "cats" | "top";
export type ChartPeriod = "24h" | "7d" | "30d";

export interface UndoEntry {
  message: string;
  snapshot: ListSnapshot;
}

export const auction: {
  cat: string;
  find: string;
  picked: number | null;
  listMode: ListMode;
  sortCol: SortCol;
  sortDir: SortDir;
  more: number;
  compareOn: boolean;
  opened: Set<number>;
  chartPeriod: ChartPeriod;
  listMenuOpen: boolean;
  sheetOpen: boolean;
  flashId: number | null;
  undo: UndoEntry | null;
  announcement: string;
  urlReady: boolean;
} = {
  cat: "",
  find: "",
  picked: null,
  listMode: "top",
  sortCol: "",
  sortDir: "asc",
  more: PAGE_SIZE,
  compareOn: false,
  opened: new Set(),
  chartPeriod: "7d",
  listMenuOpen: false,
  sheetOpen: false,
  flashId: null,
  undo: null,
  announcement: "",
  urlReady: false,
};

/** Reads initial Auction state from location.search once per page load. */
export function readAuctionUrl(): void {
  if (typeof location === "undefined") return;
  const parsed = parseAuctionUrl(location.search);
  if (parsed.mode) auction.listMode = parsed.mode;
  if (parsed.cat !== undefined) {
    auction.cat = parsed.cat;
    const grp = Number(parsed.cat.split("/")[0]);
    if (Number.isInteger(grp) && grp >= 0) auction.opened.add(grp);
  }
  if (parsed.item !== undefined) auction.picked = parsed.item;
  if (parsed.find !== undefined) auction.find = parsed.find;
  if (parsed.sort !== undefined) auction.sortCol = parsed.sort;
  if (parsed.dir !== undefined) auction.sortDir = parsed.dir;
  auction.urlReady = true;
}

/** Updates location.search without reloading or adding noisy history entries. */
export function writeAuctionUrl(): void {
  if (typeof window === "undefined" || typeof history === "undefined") return;
  const nextSearch = buildAuctionSearch({
    mode: auction.listMode,
    cat: auction.cat,
    item: auction.picked,
    find: auction.find,
    sort: auction.sortCol,
    dir: auction.sortDir,
  });
  if (window.location.search === nextSearch) return;
  const nextUrl = `${window.location.pathname}${nextSearch}${window.location.hash}`;
  history.replaceState(null, "", nextUrl);
}
