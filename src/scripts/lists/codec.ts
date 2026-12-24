// Pure list logic of the public site: the agio-lists text, the shared link and the tidy-up of stored or pasted lists.
// No DOM and no storage here: the state and its persistence live in ./store.ts.
//
// Exports:
// - types ItemId, Group, List, Miss, IsKnown: the shapes of a list and the known-item rule.
// - NAME_MAX (30) and LISTS_MAX (50): the limits of a name and of the lists read from one text.
// - knownOnLive(id): the known-item rule of the public site (any positive integer id).
// - text(v, or): a name typed or pasted, trimmed and cut to NAME_MAX; `or` when empty.
// - newGroup(items): a group with the default name.
// - tidy(l, miss, isKnown): any stored or pasted list in the page's shape. Nested groups become groups of the list, items
//   without a group go to a first group, duplicates are dropped and unknown items are counted in `miss.n`.
// - exportList(l): the agio-lists text of one list (JSON, fixed key order: the addon reads it byte for byte).
// - readLists(raw, isKnown): an agio-lists text as tidy lists, or null when it is not one.
// - encodeShare(value): base64 of the UTF-8 bytes of a text, the fragment of a shared link.
// - decodeShare(hash): the inverse; throws when the fragment is not base64 or not UTF-8 (the caller logs and tells the user).
// - shareHash(l): the fragment of a shared link for one list.

import { L } from "@/scripts/lib/i18n";

export type ItemId = number;
export type Group = { name: string; items: ItemId[] };
export type List = { name: string; groups: Group[] };
export type Miss = { n: number };
export type IsKnown = (id: unknown) => id is ItemId;

// The longest name of a list or a group, typed or pasted: the same as in the addon.
export const NAME_MAX = 30;
// The most lists one agio-lists text may carry.
export const LISTS_MAX = 50;
// The deepest nesting of groups read from a text.
const DEEP_MAX = 8;

type Loose = Record<string, unknown>;
// The fields of a value read from JSON, or undefined for anything that is not an object (and for null).
const rec = (v: unknown): Loose | undefined =>
  typeof v === "object" && v !== null ? (v as Loose) : undefined;

// On the public site (LIVE) any positive integer id is known: the catalogue may not have it.
export const knownOnLive: IsKnown = (id): id is ItemId =>
  typeof id === "number" && Number.isInteger(id) && id > 0;

// A name: the value as text, trimmed, cut to NAME_MAX characters; `or` when nothing is left.
export function text(v: unknown, or: string): string {
  return (
    String(v || or)
      .trim()
      .slice(0, NAME_MAX) || or
  );
}

export function newGroup(items: ItemId[] = []): Group {
  return { name: L("Grupo", "Group"), items };
}

// Any stored or pasted list in the page's own shape. `miss.n` counts the items that `isKnown` refuses; duplicates are
// dropped silently. The first group keeps the loose items (or is empty when there are none and there are no groups).
export function tidy(l: unknown, miss: Miss, isKnown: IsKnown): List {
  const seen = new Set<ItemId>();
  const ids = (a: unknown): ItemId[] =>
    (Array.isArray(a) ? (a as unknown[]) : [])
      .map((i) => rec(i)?.id ?? i)
      .filter((id): id is ItemId => {
        if (!isKnown(id)) {
          miss.n++;
          return false;
        }
        if (seen.has(id)) return false;
        seen.add(id);
        return true;
      });
  const walk = (a: unknown, deep = 0): Group[] =>
    Array.isArray(a) && deep < DEEP_MAX
      ? (a as unknown[]).flatMap((g) => [
          {
            name: text(rec(g)?.name, L("Grupo", "Group")),
            items: ids(rec(g)?.items),
          },
          ...walk(rec(g)?.groups, deep + 1),
        ])
      : [];
  const r = rec(l);
  const loose = ids(r?.items);
  const groups = walk(r?.groups);
  return {
    name: text(r?.name, L("Lista", "List")),
    groups:
      loose.length || !groups.length ? [newGroup(loose), ...groups] : groups,
  };
}

// The agio-lists text of one list. The key order is part of the format: do not reorder it.
export function exportList(l: List): string {
  const items = (a: ItemId[]) => a.map((id) => ({ id }));
  return JSON.stringify({
    format: "agio-lists",
    version: 1,
    lists: [
      {
        name: l.name,
        items: [],
        groups: l.groups.map((g) => ({ name: g.name, items: items(g.items) })),
      },
    ],
  });
}

// An agio-lists text as tidy lists (at most LISTS_MAX of them) and the number of items refused. Null when the text is
// not an agio-lists version 1 document.
export function readLists(
  raw: string,
  isKnown: IsKnown,
): { out: List[]; skipped: number } | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  const r = rec(parsed);
  if (
    !r ||
    r.format !== "agio-lists" ||
    r.version !== 1 ||
    !Array.isArray(r.lists)
  )
    return null;
  const miss: Miss = { n: 0 };
  const out = (r.lists as unknown[])
    .slice(0, LISTS_MAX)
    .map((l) => tidy(l, miss, isKnown));
  return { out, skipped: miss.n };
}

// The fragment of a shared link: the base64 of the UTF-8 bytes. The same expression the Lists page always used.
export function encodeShare(value: string): string {
  return btoa(String.fromCharCode(...new TextEncoder().encode(value)));
}

// The inverse of encodeShare. Throws (InvalidCharacterError for a bad base64, TypeError for bytes that are not UTF-8).
export function decodeShare(hash: string): string {
  return new TextDecoder("utf-8", { fatal: true }).decode(
    Uint8Array.from(atob(hash), (c) => c.charCodeAt(0)),
  );
}

export function shareHash(l: List): string {
  return encodeShare(exportList(l));
}
