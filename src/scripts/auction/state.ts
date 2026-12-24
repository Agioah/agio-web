// The choices of the Auction page: the category, the search, the list mode, the order, the quality, how many rows are shown,
// the picked item, the house comparison and the categories that are open. They live in memory: each page load starts with none.
// Exports: auction (one mutable object), and the list mode type.

import { PAGE_SIZE } from "@/scripts/data/live";

export type ListMode = "cats" | "top";

export const auction: {
  cat: string;
  find: string;
  picked: number | null;
  listMode: ListMode;
  order: string;
  quality: string;
  more: number;
  compareOn: boolean;
  opened: Set<number>;
} = {
  cat: "",
  find: "",
  picked: null,
  listMode: "cats",
  order: "",
  quality: "",
  more: PAGE_SIZE,
  compareOn: false,
  opened: new Set(),
};
