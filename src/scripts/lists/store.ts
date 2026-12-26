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
// - save(): stores `lists`; false when the browser refuses the write (what was stored before stays as it was).
// - saveOrWarn(): save(), and a toast when the write is refused (warnUnsaved() is the toast alone).
// - refuseIfFull(): true (and a toast) when the lists hold the most a player may keep (LISTS_MAX); call it before adding one.
// - saveCur(): stores the open list index.
// - count(l): the number of items of a list.
// - has(l, id): whether a list already holds the item in one of its groups.
// - drop(l, id): removes the item from every group of the list (in memory; call save()).
// - addTo(id): adds an item to the first group of the open list, creating "My list" when there is none. Returns
//   { kind: "added" | "present" | "unsaved", name } so that the caller shows the toast with its own texts. Saves when it adds.
// - importLists(raw): imports an agio-lists text as new lists, appended and saved. Returns the ImportResult: the count, the
//   index of the first imported list, the names left out, the names cut, and whether it was saved; or the reason the whole
//   text is refused (nothing is imported then).
// - newGroup: re-exported from ./codec.ts for the list editor.

import { L } from "@/scripts/lib/i18n";
import { toast } from "@/scripts/lib/dom";
import { store } from "@/scripts/lib/store";
import { itemIdByName, catalogueLoaded } from "@/scripts/data/catalogue";
import {
  LISTS_MAX,
  type List,
  type ReadFailure,
  knownOnLive,
  newGroup,
  readLists,
  tidy,
} from "./codec";

export { newGroup } from "./codec";
export type { List, Group } from "./codec";

export type AddResult = { kind: "added" | "present" | "unsaved"; name: string };
export type ImportResult =
  | {
      ok: true;
      count: number;
      first: number;
      skipped: string[];
      shortened: number;
      saved: boolean;
      qtys: Record<string, number>[];
    }
  | {
      ok: false;
      reason: ReadFailure | "stored_full";
      stored?: number;
      incoming?: number;
    };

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

export function save(): boolean {
  return store.set("lists", lists);
}

/** The toast of a change the browser did not keep. What was saved before is still there. */
export function warnUnsaved(): void {
  toast(
    L(
      "No se pudo guardar este cambio: el navegador no tiene espacio o no guarda datos. Lo ya guardado sigue igual.",
      "This change could not be saved: the browser has no room or does not keep data. What was already saved is unchanged.",
    ),
  );
}

/** The lists are saved; when the browser refuses the write, a toast says so. */
export function saveOrWarn(): boolean {
  if (save()) return true;
  warnUnsaved();
  return false;
}

/** True, with a toast, when the lists are at the most a player may keep (LISTS_MAX): a new list needs one place. */
export function refuseIfFull(): boolean {
  if (lists.length < LISTS_MAX) return false;
  toast(
    L(
      `Ya tienes ${LISTS_MAX} listas. Elimina una para crear otra.`,
      `You already have ${LISTS_MAX} lists. Delete one to create another.`,
    ),
  );
  return true;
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
  return { kind: save() ? "added" : "unsaved", name: l.name };
}

/** Adds the lists of a text as new ones. The whole text is refused when it is not read, or when with the lists already
 * stored it would pass LISTS_MAX. */
export function importLists(raw: string): ImportResult {
  const r = readLists(raw, knownOnLive, itemIdByName, catalogueLoaded);
  if (!r.ok) return { ok: false, reason: r.reason };
  if (lists.length + r.out.length > LISTS_MAX)
    return {
      ok: false,
      reason: "stored_full",
      stored: lists.length,
      incoming: r.out.length,
    };
  const first = lists.length;
  lists.push(...r.out);
  return {
    ok: true,
    count: r.out.length,
    first,
    skipped: r.skipped,
    shortened: r.shortened,
    saved: save(),
    qtys: r.qtys,
  };
}
