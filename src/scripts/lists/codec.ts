// Pure list logic of the public site: the agio-lists text, the shared link and the tidy-up of stored or pasted lists.
// No DOM and no storage here: the state and its persistence live in ./store.ts.
//
// Exports:
// - types ItemId, Group, List, Miss, IsKnown, Resolve, ReadFailure, ReadResult: the shapes of a list, the known-item rule,
//   the name lookup of a name-only entry, and the outcome of a read.
// - the limits, the same as the addon (Agio_AH: BuyLists.lua NAME_MAX and TERM_MAX, BuyListsTransfer.lua MAX): NAME_MAX (30)
//   for a list or group name, TERM_MAX (100) for the text of a name-only entry, LISTS_MAX (100) lists, GROUPS_MAX (1000)
//   groups and ITEMS_MAX (10000) items in one text, BYTES_MAX (1 MB) of text.
// - knownOnLive(id): the known-item rule of the public site (any positive integer id).
// - cleanName(v, max): a name as the addon keeps it (no "|", no control characters, trimmed, cut to max characters).
// - text(v, or): cleanName to NAME_MAX; `or` when nothing is left.
// - foldName(s): a name folded for matching (accents and case ignored).
// - newGroup(items): a group with the default name.
// - tidy(l, miss, isKnown): any stored or pasted list in the page's shape. The groups nested in a group are flattened into it
//   (as the addon does), items without a group go to a first group, duplicates are dropped and unknown items are counted in
//   `miss.n`.
// - exportList(l, qty?): the agio-lists text of one list (JSON, fixed key order: the addon reads it byte for byte).
// - readLists(raw, isKnown, resolve, loaded): an agio-lists text as tidy lists, or the reason it is refused as a whole.
// - encodeShare(value), decodeShare(hash), shareHash(l, qty?): the fragment of a shared link.

import { L } from "@/scripts/lib/i18n";

export type ItemId = number;
export type Group = { name: string; items: ItemId[] };
export type List = { name: string; groups: Group[] };
export type Miss = { n: number };
export type IsKnown = (id: unknown) => id is ItemId;
// The item id of a name, or null when no item has it. Folded, in either language.
export type Resolve = (name: string) => ItemId | null;

// The limits of the addon. A text over one of them is refused as a whole.
export const NAME_MAX = 30;
export const TERM_MAX = 100;
export const LISTS_MAX = 100;
export const GROUPS_MAX = 1000;
export const ITEMS_MAX = 10000;
export const BYTES_MAX = 1000000;

// Why a text is not read. "catalogue_loading": a name-only entry needs the item names, which are not loaded yet.
export type ReadFailure =
  | "too_large"
  | "invalid_json"
  | "not_agio_lists"
  | "unsupported_version"
  | "missing_lists"
  | "no_lists"
  | "too_many_lists"
  | "too_many_groups"
  | "too_many_items"
  | "catalogue_loading";

// The lists of a text, the names of the entries no item has (in order), how many names were cut to NAME_MAX, and any valid
// optional quantities (2..9999) per list aligned with `out`.
export type ReadResult =
  | {
      ok: true;
      out: List[];
      skipped: string[];
      shortened: number;
      qtys: Record<string, number>[];
    }
  | { ok: false; reason: ReadFailure };

// Optional item quantity in agio-lists v1: a whole integer from 2 to 9999. Anything else is dropped (never clamped).
export function validQty(v: unknown): number | undefined {
  return typeof v === "number" && Number.isInteger(v) && v >= 2 && v <= 9999
    ? v
    : undefined;
}

type Loose = Record<string, unknown>;
// The fields of a value read from JSON, or undefined for anything that is not an object (and for null).
const rec = (v: unknown): Loose | undefined =>
  typeof v === "object" && v !== null && !Array.isArray(v)
    ? (v as Loose)
    : undefined;
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

// On the public site (LIVE) any positive integer id is known: the catalogue may not have it.
export const knownOnLive: IsKnown = (id): id is ItemId =>
  typeof id === "number" && Number.isInteger(id) && id > 0;

// The text of a name as the addon keeps it: no "|" (the client reads it as a colour, a texture or a link), each control
// character a space, trimmed, and cut to `max` characters (a character of several code units is never split).
const CONTROL = /[\u0000-\u001f\u007f]/g;
export function cleanName(v: unknown, max: number = NAME_MAX): string {
  const s = String(v ?? "")
    .replace(/\|/g, "")
    .replace(CONTROL, " ")
    .trim();
  return [...s].slice(0, max).join("").trim();
}

// A name: cleaned to NAME_MAX characters; `or` when nothing is left.
export function text(v: unknown, or: string): string {
  return cleanName(v, NAME_MAX) || or;
}

// Accents and case ignored: the form two names are compared by.
const foldOne = (c: string): string =>
  c.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
export function foldName(s: string): string {
  return [...s.trim()].map(foldOne).join("");
}

export function newGroup(items: ItemId[] = []): Group {
  return { name: L("Grupo", "Group"), items };
}

// Any stored or pasted list in the page's own shape. `miss.n` counts the items that `isKnown` refuses; duplicates are
// dropped. The items of a group and of the groups nested in it become one group (the addon flattens them the same way).
// The first group keeps the loose items (or is empty when there are none and there are no groups).
export function tidy(l: unknown, miss: Miss, isKnown: IsKnown): List {
  const seen = new Set<ItemId>();
  const ids = (a: unknown): ItemId[] =>
    arr(a)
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
  const gather = (g: unknown, into: ItemId[]): void => {
    into.push(...ids(rec(g)?.items));
    for (const inner of arr(rec(g)?.groups)) gather(inner, into);
  };
  const walk = (a: unknown): Group[] =>
    arr(a).map((g) => {
      const items: ItemId[] = [];
      gather(g, items);
      return { name: text(rec(g)?.name, L("Grupo", "Group")), items };
    });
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
// Optional `qty` (2..9999) is written right after `id` only when over 1; without it, the output is byte for byte unchanged.
export function exportList(l: List, qty?: Record<string, number>): string {
  const items = (a: ItemId[]) =>
    a.map((id) => {
      const q = validQty(qty?.[String(id)]);
      return q !== undefined ? { id, qty: q } : { id };
    });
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

// Counts the items and the groups of a list node, at any depth. Stops once a limit is passed, so a deep text stays shallow.
function count(raw: unknown, total: { groups: number; items: number }): void {
  const r = rec(raw);
  if (!r || total.groups > GROUPS_MAX || total.items > ITEMS_MAX) return;
  if (Array.isArray(r.items)) total.items += r.items.length;
  if (Array.isArray(r.groups)) {
    total.groups += r.groups.length;
    for (const g of r.groups) count(g, total);
  }
}

// A name-only entry resolved to an id; an id the known-item rule accepts is kept as it is. Valid optional `qty` (2..9999) is kept.
type NormItem = { id: ItemId; qty?: number };
type Norm = { name: unknown; items: NormItem[]; groups: Norm[] };
type Ctx = {
  isKnown: IsKnown;
  resolve: Resolve;
  loaded: () => boolean;
  skipped: string[];
  shortened: number;
  waiting: boolean;
};

function normalize(raw: unknown, ctx: Ctx): Norm {
  const r = rec(raw) ?? {};
  if (typeof r.name === "string" || typeof r.name === "number") {
    if ([...cleanName(r.name, Infinity)].length > NAME_MAX) ctx.shortened++;
  }
  const items: NormItem[] = [];
  for (const e of arr(r.items)) {
    const o = rec(e);
    const id = o ? o.id : e;
    const q = validQty(o?.qty);
    if (ctx.isKnown(id)) {
      items.push(q !== undefined ? { id, qty: q } : { id });
      continue;
    }
    const name = o && typeof o.name === "string" ? cleanName(o.name, TERM_MAX) : "";
    if (name === "") {
      ctx.skipped.push("?");
      continue;
    }
    if (!ctx.loaded()) {
      ctx.waiting = true;
      continue;
    }
    const found = ctx.resolve(name);
    if (found !== null) items.push(q !== undefined ? { id: found, qty: q } : { id: found });
    else ctx.skipped.push(name);
  }
  return {
    name: r.name,
    items,
    groups: arr(r.groups).map((g) => normalize(g, ctx)),
  };
}

// Collects the valid optional quantities of a normalized list in the same first-seen order as tidy().
function collectQtys(n: Norm): Record<string, number> {
  const seen = new Set<ItemId>();
  const out: Record<string, number> = {};
  const take = (items: NormItem[]): void => {
    for (const it of items) {
      if (seen.has(it.id)) continue;
      seen.add(it.id);
      if (it.qty !== undefined) out[String(it.id)] = it.qty;
    }
  };
  const walk = (node: Norm): void => {
    take(node.items);
    for (const g of node.groups) walk(g);
  };
  walk(n);
  return out;
}

const fail = (reason: ReadFailure): ReadResult => ({ ok: false, reason });

// An agio-lists text as tidy lists. The whole text is refused (with its reason) when it is too large, not JSON, not an
// agio-lists version 1 document, or over one of the limits. A name-only entry is resolved with `resolve`; one that matches
// no item is left out and its name is listed in `skipped`. Nothing is cut without being counted: a name over NAME_MAX is
// cut and counted in `shortened`. Any other field is ignored, such as the `names` (both languages) of a ready-made copy.
export function readLists(
  raw: string,
  isKnown: IsKnown,
  resolve: Resolve,
  loaded: () => boolean,
): ReadResult {
  if (new TextEncoder().encode(raw).length > BYTES_MAX) return fail("too_large");
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return fail("invalid_json");
  }
  const r = rec(parsed);
  if (!r || r.format !== "agio-lists") return fail("not_agio_lists");
  if (r.version !== 1) return fail("unsupported_version");
  if (!Array.isArray(r.lists)) return fail("missing_lists");
  if (r.lists.length > LISTS_MAX) return fail("too_many_lists");
  if (!r.lists.length) return fail("no_lists");
  const total = { groups: 0, items: 0 };
  for (const l of r.lists) count(l, total);
  if (total.groups > GROUPS_MAX) return fail("too_many_groups");
  if (total.items > ITEMS_MAX) return fail("too_many_items");
  const ctx: Ctx = {
    isKnown,
    resolve,
    loaded,
    skipped: [],
    shortened: 0,
    waiting: false,
  };
  const norm = r.lists.map((l) => normalize(l, ctx));
  if (ctx.waiting) return fail("catalogue_loading");
  const miss: Miss = { n: 0 };
  const out = norm.map((n) => tidy(n, miss, isKnown));
  const qtys = norm.map((n) => collectQtys(n));
  return { ok: true, out, skipped: ctx.skipped, shortened: ctx.shortened, qtys };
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

export function shareHash(l: List, qty?: Record<string, number>): string {
  return encodeShare(exportList(l, qty));
}
