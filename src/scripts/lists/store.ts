// State and persistence of the lists of the public site (the Lists page and the auction's panel share them).
// The pure logic (tidy, the text format, the shared link) is in ./codec.ts; this file only keeps the state.
//
// Storage (through ../lib/store.ts, keys with the "agio-web." prefix):
// - "lists": the array of lists. Written by save().
// - "listCur": the index of the open list. Written by saveCur().
//
// Exports:
// - lists: the array of lists, loaded once at import (tidy, public-site rule). Mutate it in place, then call save().
// - cur (live binding, read only) and setCur(i): the open list index, clamped to the existing lists. saveCur() stores it.
// - save(): stores `lists`.
// - saveCur(): stores the open list index.
// - count(l): the number of items of a list.
// - has(l, id): whether a list already holds the item in one of its groups.
// - drop(l, id): removes the item from every group of the list (in memory; call save()).
// - addTo(id): adds an item to the first group of the open list, creating "My list" when there is none. Returns
//   { kind: "added" | "present", name } so that the caller shows the toast with its own texts. Saves when it adds.
// - importLists(raw): imports an agio-lists text as new lists, appended and saved. Returns { count, skipped, first }
//   (`first` is the index of the first imported list) or null when the text is not an agio-lists document.
// - newGroup: re-exported from ./codec.ts for the list editor.

import { L } from "@/scripts/lib/i18n";
import { store } from "@/scripts/lib/store";
import { type List, knownOnLive, newGroup, readLists, tidy } from "./codec";

export { newGroup } from "./codec";
export type { List, Group } from "./codec";

export type AddResult = { kind: "added" | "present"; name: string };
export type ImportResult = { count: number; skipped: number; first: number };

const clampIndex = (i: number, length: number): number =>
  Math.min(i, Math.max(0, length - 1));

// The stored lists, in the page's shape. Anything that is not an array starts empty.
const loadLists = (): List[] => {
  const raw = store.get<unknown>("lists", []);
  return (Array.isArray(raw) ? (raw as unknown[]) : []).map((l) =>
    tidy(l, { n: 0 }, knownOnLive),
  );
};

export const lists: List[] = loadLists();

// The open list: a stored index, never negative and never past the last list.
export let cur: number = clampIndex(
  Math.max(0, Math.floor(Number(store.get("listCur", 0)) || 0)),
  lists.length,
);

export function setCur(i: number): void {
  cur = clampIndex(i, lists.length);
}

export function save(): void {
  store.set("lists", lists);
}

export function saveCur(): void {
  store.set("listCur", cur);
}

export function count(l: List): number {
  return l.groups.reduce((n, g) => n + g.items.length, 0);
}

export function has(l: List, id: number): boolean {
  return l.groups.some((g) => g.items.includes(id));
}

export function drop(l: List, id: number): void {
  for (const g of l.groups) g.items = g.items.filter((x) => x !== id);
}

export function addTo(id: number): AddResult {
  if (!lists.length)
    lists.push({ name: L("Mi lista", "My list"), groups: [newGroup()] });
  setCur(cur);
  const l = lists[cur];
  if (has(l, id)) return { kind: "present", name: l.name };
  l.groups[0].items.push(id);
  save();
  return { kind: "added", name: l.name };
}

export function importLists(raw: string): ImportResult | null {
  const r = readLists(raw, knownOnLive);
  if (!r || !r.out.length) return null;
  const first = lists.length;
  lists.push(...r.out);
  save();
  return { count: r.out.length, skipped: r.skipped, first };
}
