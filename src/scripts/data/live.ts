// The public price data of the Lists and Auction pages: the files under /data/ (read once per page), the house choice, the
// download state and the formatting helpers. Split by job: ./catalogue.ts (the items and the categories) and ./prices.ts
// (the prices and the lines that show them). Only the house choice is stored (key "house").
//
// Exports: the types (DataState, Entry, House, IndexFile, ItemsFile, HouseFile, Price, LiveItem, Choice, HouseChoice,
// HouseOptions), the bar's options (REGIONS, TYPES, FACTIONS, QUALITY, PAGE_SIZE), live (the state), locale(), hoursAgo(),
// num(), cash(), houseName(), ageText(), indexEntry(), itemsEntry(), houseEntry(), houseOptions(), hpref(), setHouse(),
// retryData(), foldOne(), foldAll(), exParts().

import { redraw } from "@/scripts/app/redraw";
import { getView } from "@/scripts/app/view";
import { L, currentLang, currentTag } from "@/scripts/lib/i18n";
import { money } from "@/scripts/lib/money";
import { store } from "@/scripts/lib/store";
import type { Item } from "@/scripts/lib/types";

export type DataState = "loading" | "ok" | "error";
export interface Entry<T> {
  state: DataState;
  value: T | null;
  error: unknown;
}
export interface House {
  key: string;
  region: string;
  type: string;
  faction: string;
  file: string;
  hour: number;
}
export interface IndexFile {
  houses: House[];
  items: { file: string };
}
export type ItemRow = [
  id: number,
  es: string,
  en: string,
  quality: number,
  level: number,
  cls: number,
  sub: number,
  fdid: number,
];
export interface ItemsFile {
  items: ItemRow[];
}
export type PriceRow = [
  id: number,
  min: number,
  mkt: number,
  listings: number,
  sales: number,
  asOf: number,
];
export interface HouseFile {
  rows: PriceRow[];
}
export interface Price {
  min: number;
  mkt: number;
  listings: number;
  sales: number;
  asOf: number;
}
export interface LiveItem extends Item {
  lvl?: number;
  cls?: number;
  sub?: number;
}
/** A choice of the bar: [key, Spanish, English]. */
export type Choice = readonly [key: string, es: string, en: string];
export interface HouseChoice {
  region: string;
  type: string;
  faction: string;
}
export interface HouseOptions {
  regions: string[];
  types: Choice[];
  factions: Choice[];
  region: string | undefined;
  type: string | undefined;
  faction: string | undefined;
  house: House | null;
}

export const REGIONS = ["us", "eu", "kr", "tw"];
export const TYPES: readonly Choice[] = [
  ["normal", "Normal", "Normal"],
  ["pvp", "PvP", "PvP"],
  ["roleplay", "RP", "RP"],
  ["roleplay_pvp", "RP-PvP", "RP-PvP"],
];
export const FACTIONS: readonly Choice[] = [
  ["alliance", "Alianza", "Alliance"],
  ["horde", "Horda", "Horde"],
  ["neutral", "Blackwater", "Blackwater"],
];
export const QUALITY: readonly Choice[] = [
  ["0", "Gris", "Poor"],
  ["1", "Común", "Common"],
  ["2", "Poco común", "Uncommon"],
  ["3", "Raro", "Rare"],
  ["4", "Épico", "Epic"],
];
export const PAGE_SIZE = 120;

// The state of the page's data: the downloads by file key, the catalogue and the rows built from them, the chosen house.
export const live: {
  cache: Map<string, Entry<unknown>>;
  catalogue: Map<number, LiveItem> | null;
  rows: Map<string, Map<number, Price>>;
  warned: Set<string>;
  state: DataState;
  opt: HouseOptions | null;
  house: House | null;
  shown: House | null;
} = {
  cache: new Map(),
  catalogue: null,
  rows: new Map(),
  warned: new Set(),
  state: "loading",
  opt: null,
  house: null,
  shown: null,
};

/** The locale of the dates and numbers: British English for English, else the page's language. */
export const locale = (): string => (currentLang() === "en" ? "en-GB" : currentTag());
export const hoursAgo = (hour: number): number =>
  Math.max(0, Math.floor(Date.now() / 36e5 - hour));
export const num = (x: number | null | undefined, d = 1): string =>
  x == null
    ? "—"
    : Number(x).toLocaleString(locale(), { maximumFractionDigits: d });
export const cash = (c: number | null | undefined): string =>
  c == null ? "—" : money(c);

const typeName = (t: string): string => {
  const x = TYPES.find(([k]) => k === t);
  return x ? L(x[1], x[2]) : t;
};
const factionName = (f: string): string => {
  const x = FACTIONS.find(([k]) => k === f);
  return x ? L(x[1], x[2]) : f;
};
export const houseName = (h: House): string =>
  `${h.region.toUpperCase()} · ${typeName(h.type)} · ${factionName(h.faction)}`;

/** How old the prices of a house are, with the time they were taken. */
export function ageText(h: House): string {
  const when = new Date(h.hour * 36e5).toLocaleString(locale(), {
    dateStyle: "medium",
    timeStyle: "short",
  });
  return L(
    `Precios de hace ${hoursAgo(h.hour)} h (${when}).`,
    `Prices from ${hoursAgo(h.hour)} h ago (${when}).`,
  );
}

// The view that shows the price data: a download that ends redraws it.
const dataViewOpen = (): boolean => {
  const v = getView();
  return v === "listas" || v === "subasta";
};

// The download of one file under /data/. The entry is "loading", "ok" (with its value) or "error" (with its error). A file
// is downloaded once per page: the entry is kept, so a house changed back or a second visit reuses it.
function fetched<T>(name: string, key: string): Entry<T> {
  // Without a browser (the build) nothing is downloaded: the page's first state is "loading", and nothing is kept.
  if (typeof document === "undefined")
    return { state: "loading", value: null, error: null };
  const known = live.cache.get(key);
  if (known) return known as Entry<T>;
  const e: Entry<unknown> = { state: "loading", value: null, error: null };
  live.cache.set(key, e);
  fetch(`/data/${name}`)
    .then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    })
    .then(
      (value: unknown) => {
        e.value = value;
        e.state = "ok";
      },
      (error: unknown) => {
        e.error = error;
        e.state = "error";
        console.error("agio: price data failed", {
          file: name,
          message: (error as { message?: string } | null)?.message,
        });
      },
    )
    .then(() => {
      if (dataViewOpen()) redraw(true);
    });
  return e as Entry<T>;
}

export const indexEntry = (): Entry<IndexFile> =>
  fetched<IndexFile>("index.json", "index");

// The catalogue and the houses are named by the index, so they are asked for once it has arrived.
export function itemsEntry(): Entry<ItemsFile> {
  const ix = indexEntry();
  return ix.state === "ok" && ix.value
    ? fetched<ItemsFile>(ix.value.items.file, "items")
    : { state: ix.state, value: null, error: null };
}

export const houseEntry = (h: House): Entry<HouseFile> =>
  fetched<HouseFile>(h.file, `house:${h.key}`);

// The choice of region, server type and house, as the index offers them. A choice the index does not have falls back to the
// first one of its level, so the bars only ever offer houses that exist.
export function houseOptions(ix: IndexFile, want: HouseChoice): HouseOptions {
  const regions = REGIONS.filter((r) => ix.houses.some((h) => h.region === r));
  const region = regions.includes(want.region) ? want.region : regions[0];
  const types = TYPES.filter(([t]) =>
    ix.houses.some((h) => h.region === region && h.type === t),
  );
  const type = types.some(([t]) => t === want.type) ? want.type : types[0]?.[0];
  const factions = FACTIONS.filter(([f]) =>
    ix.houses.some(
      (h) => h.region === region && h.type === type && h.faction === f,
    ),
  );
  const faction = factions.some(([f]) => f === want.faction)
    ? want.faction
    : factions[0]?.[0];
  const house =
    ix.houses.find(
      (h) => h.region === region && h.type === type && h.faction === faction,
    ) ?? null;
  return { regions, types, factions, region, type, faction, house };
}

export const hpref = (): HouseChoice =>
  store.get<HouseChoice>("house", {
    region: "us",
    type: "normal",
    faction: "alliance",
  });

// The house choice of Lists and Auction, remembered in this browser.
export function setHouse(key: keyof HouseChoice, value: string): void {
  const e = indexEntry();
  if (e.state !== "ok" || !e.value) return;
  const want: HouseChoice = { ...hpref(), [key]: value };
  const o = houseOptions(e.value, want);
  store.set("house", { region: o.region, type: o.type, faction: o.faction });
}

/** Forgets the downloads that failed, so that the next draw asks for them again. */
export function retryData(): void {
  for (const [key, e] of live.cache)
    if (e.state === "error") live.cache.delete(key);
  redraw();
}

// Smart search as the addon does it: ";" splits the parts, case and accents are ignored, any part that matches shows the item.
export const foldOne = (c: string): string =>
  c.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
export const foldAll = (s: string): string => [...s].map(foldOne).join("");
export const exParts = (q: string): string[] =>
  q
    .split(";")
    .map((p) => foldAll(p.trim()))
    .filter(Boolean);
