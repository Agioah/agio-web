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
  items: { file: string } | null;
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
export const POLL_MS = 10 * 60 * 1000;
export const VISIBLE_MS = 5 * 60 * 1000;
export const AGE_TICK_MS = 60 * 1000;

export type DataSource = "live" | "data";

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
  source: DataSource;
} = {
  cache: new Map(),
  catalogue: null,
  rows: new Map(),
  warned: new Set(),
  state: "loading",
  opt: null,
  house: null,
  shown: null,
  source: "live",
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

class HttpError extends Error {
  readonly status: number;
  constructor(status: number) {
    super(`HTTP ${status}`);
    this.status = status;
  }
}

const reasonOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

function isNonEmptyString(v: unknown): v is string {
  return typeof v === "string" && v.length > 0;
}

function isValidHouse(v: unknown): v is House {
  if (!v || typeof v !== "object") return false;
  const h = v as Record<string, unknown>;
  return (
    isNonEmptyString(h.key) &&
    isNonEmptyString(h.region) &&
    isNonEmptyString(h.type) &&
    isNonEmptyString(h.faction) &&
    isNonEmptyString(h.file) &&
    typeof h.hour === "number" &&
    Number.isFinite(h.hour)
  );
}

/** True when an index JSON holds at least one well-formed house entry. */
export function isValidIndex(v: unknown): v is IndexFile {
  if (!v || typeof v !== "object") return false;
  const ix = v as Record<string, unknown>;
  return (
    Array.isArray(ix.houses) &&
    ix.houses.length > 0 &&
    ix.houses.every(isValidHouse)
  );
}

function isValidDataIndex(v: unknown): v is IndexFile & { items: { file: string } } {
  if (!v || typeof v !== "object") return false;
  const ix = v as Record<string, unknown>;
  const items = ix.items as Record<string, unknown> | null | undefined;
  return Boolean(items && typeof items === "object" && isNonEmptyString(items.file));
}

/** True when a price file JSON holds a rows array. */
export function isValidHouseFile(v: unknown): v is HouseFile {
  if (!v || typeof v !== "object") return false;
  return Array.isArray((v as Record<string, unknown>).rows);
}

async function fetchJson(url: string, signal?: AbortSignal): Promise<unknown> {
  const r = signal ? await fetch(url, { signal }) : await fetch(url);
  if (!r.ok) throw new HttpError(r.status);
  return r.json();
}

const isAbortError = (error: unknown): boolean =>
  error instanceof DOMException
    ? error.name === "AbortError"
    : error instanceof Error && error.name === "AbortError";

const COMPARE_CONCURRENCY = 4;
const inFlight = new Map<string, Promise<unknown>>();
const retriedHouses = new Set<string>();
const bgControllers = new Map<string, AbortController>();
const bgQueue: { h: House; entry: Entry<HouseFile>; epoch: number; region: string }[] = [];
let bgTimer: ReturnType<typeof setTimeout> | null = null;
let bgRunning = 0;
let regionEpoch = 0;
let lastCheckAt = 0;
let checking = false;
let refreshStarted = false;
let pollTimer: ReturnType<typeof setInterval> | null = null;
let ageTimer: ReturnType<typeof setInterval> | null = null;

function finishRedraw(): void {
  if (dataViewOpen()) redraw(true);
}

/** Stops queued and in-flight background house downloads (e.g. comparison fetches when the region changes). */
export function cancelBackgroundHouses(): void {
  regionEpoch += 1;
  if (bgTimer !== null) {
    clearTimeout(bgTimer);
    bgTimer = null;
  }
  while (bgQueue.length) {
    const task = bgQueue.pop();
    if (task && task.entry.state === "loading") {
      live.cache.delete(`house:${task.h.key}`);
    }
  }
  for (const [key, ctrl] of bgControllers) {
    ctrl.abort();
    const cached = live.cache.get(key);
    if (cached && cached.state === "loading") live.cache.delete(key);
  }
  bgControllers.clear();
}

function scheduleHouseQueue(): void {
  if (bgTimer !== null) return;
  bgTimer = setTimeout(() => {
    bgTimer = null;
    drainHouseQueue();
  }, 0);
}

function drainHouseQueue(): void {
  while (bgRunning < COMPARE_CONCURRENCY && bgQueue.length) {
    const task = bgQueue.shift();
    if (!task) break;
    const key = `house:${task.h.key}`;
    if (
      task.epoch !== regionEpoch ||
      (live.house && task.region !== live.house.region)
    ) {
      if (task.entry.state === "loading") live.cache.delete(key);
      continue;
    }
    const ctrl = new AbortController();
    bgControllers.set(key, ctrl);
    bgRunning += 1;
    loadHouseFile(task.h, ctrl.signal)
      .then(
        ({ value, fromFallback }) => {
          if (task.epoch !== regionEpoch || ctrl.signal.aborted) {
            if (task.entry.state === "loading") live.cache.delete(key);
            return;
          }
          if (fromFallback && (!live.house || live.house.region === task.h.region)) {
            live.source = "data";
            live.cache.set("index", { state: "ok", value: fromFallback, error: null });
            live.rows.delete(task.h.key);
          }
          task.entry.value = value;
          task.entry.state = "ok";
          if (!live.house || live.house.region === task.h.region) finishRedraw();
        },
        (error: unknown) => {
          if (
            task.epoch !== regionEpoch ||
            ctrl.signal.aborted ||
            isAbortError(error)
          ) {
            if (task.entry.state === "loading") live.cache.delete(key);
            return;
          }
          task.entry.error = error;
          task.entry.state = "error";
          console.error("agio: price data failed", {
            file: task.h.file,
            message: reasonOf(error),
          });
          if (!live.house || live.house.region === task.h.region) finishRedraw();
        },
      )
      .finally(() => {
        bgControllers.delete(key);
        bgRunning = Math.max(0, bgRunning - 1);
        drainHouseQueue();
      });
  }
}

// Loads /data/index.json once (shared by itemsEntry and any /live/ fallback).
function loadDataIndex(): { entry: Entry<IndexFile>; promise: Promise<IndexFile> } {
  const known = live.cache.get("data-index") as Entry<IndexFile> | undefined;
  const existing = inFlight.get("data-index") as Promise<IndexFile> | undefined;
  if (known && existing) return { entry: known, promise: existing };
  if (known && known.state === "ok" && known.value)
    return { entry: known, promise: Promise.resolve(known.value) };
  if (known && known.state === "error") {
    const failed = Promise.reject<IndexFile>(known.error);
    failed.catch(() => undefined);
    return { entry: known, promise: failed };
  }

  const e: Entry<IndexFile> = { state: "loading", value: null, error: null };
  live.cache.set("data-index", e);
  const promise = fetchJson("/data/index.json")
    .then((value) => {
      if (!isValidDataIndex(value) && !isValidIndex(value))
        throw new Error("Malformed /data/index.json");
      const ix = value as IndexFile;
      e.value = ix;
      e.state = "ok";
      return ix;
    })
    .catch((error: unknown) => {
      e.error = error;
      e.state = "error";
      console.error("agio: price data failed", {
        file: "/data/index.json",
        message: reasonOf(error),
      });
      throw error;
    })
    .finally(() => {
      inFlight.delete("data-index");
      finishRedraw();
    });
  // The failure is logged above and kept in the entry: a caller that reads only the entry leaves nothing unhandled.
  promise.catch(() => undefined);
  inFlight.set("data-index", promise);
  return { entry: e, promise };
}

// Downloads a static file under /data/ once per page (used for the item catalogue).
function fetchedData<T>(name: string, key: string): Entry<T> {
  if (typeof document === "undefined")
    return { state: "loading", value: null, error: null };
  const known = live.cache.get(key);
  if (known) return known as Entry<T>;
  const e: Entry<unknown> = { state: "loading", value: null, error: null };
  live.cache.set(key, e);
  fetchJson(`/data/${name}`)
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
          message: reasonOf(error),
        });
      },
    )
    .then(finishRedraw);
  return e as Entry<T>;
}

/** Houses index: tries /live/index.json first and falls back to /data/index.json on failure, empty, or malformed data. */
export function indexEntry(): Entry<IndexFile> {
  if (typeof document === "undefined")
    return { state: "loading", value: null, error: null };
  const known = live.cache.get("index");
  if (known) return known as Entry<IndexFile>;
  const e: Entry<IndexFile> = { state: "loading", value: null, error: null };
  live.cache.set("index", e);

  fetchJson("/live/index.json")
    .then((value) => {
      if (!isValidIndex(value)) throw new Error("Empty or malformed live index");
      live.source = "live";
      e.value = value;
      e.state = "ok";
    })
    .catch(async (error: unknown) => {
      console.warn("agio: live index unavailable, falling back to /data/", {
        reason: reasonOf(error),
      });
      live.source = "data";
      try {
        const fallback = await loadDataIndex().promise;
        if (!isValidIndex(fallback))
          throw new Error("Empty or malformed fallback index");
        e.value = fallback;
        e.state = "ok";
      } catch (fallbackError: unknown) {
        e.error = fallbackError;
        e.state = "error";
      }
    })
    .then(finishRedraw);
  return e;
}

/** Item catalogue: always read from the file named by /data/index.json (never from /live/). */
export function itemsEntry(): Entry<ItemsFile> {
  if (typeof document === "undefined")
    return { state: "loading", value: null, error: null };
  const { entry } = loadDataIndex();
  return entry.state === "ok" && entry.value?.items?.file
    ? fetchedData<ItemsFile>(entry.value.items.file, "items")
    : { state: entry.state, value: null, error: entry.error };
}

async function fetchFallbackHouse(
  h: House,
  signal?: AbortSignal,
): Promise<{ index: IndexFile; file: HouseFile }> {
  const dataIx = await loadDataIndex().promise;
  if (!isValidIndex(dataIx))
    throw new Error("Empty or malformed fallback index");
  const target =
    dataIx.houses.find((x) => x.key === h.key) ??
    houseOptions(dataIx, { region: h.region, type: h.type, faction: h.faction }).house;
  if (!target) throw new Error(`House ${h.key} missing from fallback index`);
  const file = await fetchJson(`/data/${target.file}`, signal);
  if (!isValidHouseFile(file)) throw new Error("Malformed fallback house file");
  return { index: dataIx, file };
}

async function loadHouseFile(
  h: House,
  signal?: AbortSignal,
): Promise<{ value: HouseFile; fromFallback?: IndexFile }> {
  if (live.source === "data") {
    const value = await fetchJson(`/data/${h.file}`, signal);
    if (!isValidHouseFile(value)) throw new Error("Malformed house file");
    return { value };
  }
  try {
    const value = await fetchJson(`/live/${h.file}`, signal);
    if (!isValidHouseFile(value)) throw new Error("Malformed live house file");
    return { value };
  } catch (error: unknown) {
    if (isAbortError(error) || signal?.aborted) throw error;
    if (error instanceof HttpError && error.status === 404 && !retriedHouses.has(h.key)) {
      retriedHouses.add(h.key);
      try {
        const fresh = await fetchJson("/live/index.json", signal);
        if (!isValidIndex(fresh)) throw new Error("Empty or malformed live index");
        const updated = fresh.houses.find((x) => x.key === h.key);
        if (!updated) throw new Error(`House ${h.key} missing from reloaded live index`);
        if (!live.house || live.house.region === h.region) {
          live.cache.set("index", { state: "ok", value: fresh, error: null });
        }
        const retried = await fetchJson(`/live/${updated.file}`, signal);
        if (!isValidHouseFile(retried)) throw new Error("Malformed retried live house file");
        return { value: retried };
      } catch (retryError: unknown) {
        if (isAbortError(retryError) || signal?.aborted) throw retryError;
        console.warn("agio: live house retry failed, falling back to /data/", {
          house: h.key,
          reason: reasonOf(retryError),
        });
      }
    } else {
      console.warn("agio: live house unavailable, falling back to /data/", {
        house: h.key,
        reason: reasonOf(error),
      });
    }
    const { index, file } = await fetchFallbackHouse(h, signal);
    return { value: file, fromFallback: index };
  }
}

/** Price file for one house: active houses load at once; other houses of the active region queue after draw (max 4). */
export function houseEntry(
  h: House,
  opts?: { priority?: boolean },
): Entry<HouseFile> {
  if (typeof document === "undefined")
    return { state: "loading", value: null, error: null };
  const key = `house:${h.key}`;
  const known = live.cache.get(key);
  if (known) return known as Entry<HouseFile>;

  const isActive =
    opts?.priority === true || live.house === null || live.house.key === h.key;

  if (!isActive && live.house && h.region !== live.house.region) {
    return { state: "loading", value: null, error: null };
  }

  const e: Entry<HouseFile> = { state: "loading", value: null, error: null };
  live.cache.set(key, e);

  if (!isActive) {
    bgQueue.push({ h, entry: e, epoch: regionEpoch, region: h.region });
    scheduleHouseQueue();
    return e;
  }

  loadHouseFile(h).then(
    ({ value, fromFallback }) => {
      const isCurrent = !live.house || live.house.key === h.key;
      if (fromFallback && isCurrent) {
        live.source = "data";
        live.cache.set("index", { state: "ok", value: fromFallback, error: null });
        live.rows.delete(h.key);
      }
      e.value = value;
      e.state = "ok";
      if (isCurrent) finishRedraw();
    },
    (error: unknown) => {
      const isCurrent = !live.house || live.house.key === h.key;
      e.error = error;
      e.state = "error";
      console.error("agio: price data failed", {
        file: h.file,
        message: reasonOf(error),
      });
      if (isCurrent) finishRedraw();
    },
  );
  return e;
}

/** Updates the visible age note text in place without redrawing the whole view. */
export function updateAgeNote(): void {
  if (typeof document === "undefined") return;
  if (!dataViewOpen() || document.visibilityState !== "visible") return;
  if (live.state !== "ok" || !live.house) return;
  const el = document.querySelector("[data-age-note]");
  if (el) el.textContent = ageText(live.house);
}

/** Checks /live/index.json for a newer hour while Auction or Lists is open and visible; one look at a time. */
export async function checkLiveIndex(): Promise<void> {
  if (typeof document === "undefined") return;
  if (!dataViewOpen() || document.visibilityState !== "visible") return;
  if (checking) return;
  const currentIndexEntry = live.cache.get("index") as Entry<IndexFile> | undefined;
  if (!currentIndexEntry || currentIndexEntry.state === "loading") return;

  checking = true;
  lastCheckAt = Date.now();
  try {
    const nextIndex = await fetchJson("/live/index.json");
    if (!isValidIndex(nextIndex)) {
      console.warn("agio: live index poll returned empty or malformed data", {});
      return;
    }
    const prevHouses = new Map((currentIndexEntry.value?.houses ?? []).map((h) => [h.key, h]));
    const active = live.house;
    const nextActive = active
      ? nextIndex.houses.find((h) => h.key === active.key) ?? null
      : null;
    const activeChanged = Boolean(
      active &&
        nextActive &&
        (nextActive.hour > active.hour ||
          (nextActive.file !== active.file && nextActive.hour >= active.hour)),
    );

    if (activeChanged && nextActive) {
      let nextFile: unknown;
      try {
        nextFile = await fetchJson(`/live/${nextActive.file}`);
      } catch (error: unknown) {
        console.warn("agio: live house refresh failed, keeping current prices", {
          house: nextActive.key,
          reason: reasonOf(error),
        });
        return;
      }
      if (!isValidHouseFile(nextFile)) {
        console.warn("agio: live house refresh returned malformed data", {
          house: nextActive.key,
        });
        return;
      }
      live.source = "live";
      live.cache.set("index", { state: "ok", value: nextIndex, error: null });
      live.cache.set(`house:${nextActive.key}`, { state: "ok", value: nextFile, error: null });
      live.rows.delete(nextActive.key);
      live.warned.delete(nextActive.key);
      retriedHouses.delete(nextActive.key);
      for (const h of nextIndex.houses) {
        if (h.key === nextActive.key) continue;
        const prev = prevHouses.get(h.key);
        if (!prev || prev.file !== h.file || prev.hour !== h.hour) {
          live.cache.delete(`house:${h.key}`);
          live.rows.delete(h.key);
          live.warned.delete(h.key);
          retriedHouses.delete(h.key);
        }
      }
      if (dataViewOpen()) redraw(true);
      return;
    }

    let otherChanged = false;
    for (const h of nextIndex.houses) {
      const prev = prevHouses.get(h.key);
      if (h.key !== active?.key && (!prev || prev.file !== h.file || prev.hour !== h.hour)) {
        otherChanged = true;
        live.cache.delete(`house:${h.key}`);
        live.rows.delete(h.key);
        live.warned.delete(h.key);
        retriedHouses.delete(h.key);
      }
    }
    if (otherChanged && live.source === "live") {
      live.cache.set("index", { state: "ok", value: nextIndex, error: null });
    }
  } catch (error: unknown) {
    console.warn("agio: live index poll failed, keeping current prices", {
      reason: reasonOf(error),
    });
  } finally {
    checking = false;
  }
}

function onVisibilityChange(): void {
  if (document.visibilityState !== "visible" || !dataViewOpen()) return;
  updateAgeNote();
  if (Date.now() - lastCheckAt > VISIBLE_MS) void checkLiveIndex();
}

/** Starts periodic live-price checks (10 min while visible), visibility checks (>5 min), and the 1-min age ticker. */
export function initLiveRefresh(): void {
  if (typeof document === "undefined" || refreshStarted) return;
  refreshStarted = true;
  lastCheckAt = Date.now();
  document.addEventListener("visibilitychange", onVisibilityChange);
  pollTimer = setInterval(() => {
    if (dataViewOpen() && document.visibilityState === "visible")
      void checkLiveIndex();
  }, POLL_MS);
  ageTimer = setInterval(updateAgeNote, AGE_TICK_MS);
}

/** Resets in-memory live state and timers (for unit tests). */
export function resetLiveState(): void {
  live.cache.clear();
  live.catalogue = null;
  live.rows.clear();
  live.warned.clear();
  live.state = "loading";
  live.opt = null;
  live.house = null;
  live.shown = null;
  live.source = "live";
  inFlight.clear();
  retriedHouses.clear();
  cancelBackgroundHouses();
  bgRunning = 0;
  lastCheckAt = 0;
  checking = false;
  if (refreshStarted && typeof document !== "undefined") {
    document.removeEventListener("visibilitychange", onVisibilityChange);
  }
  if (pollTimer !== null) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
  if (ageTimer !== null) {
    clearInterval(ageTimer);
    ageTimer = null;
  }
  refreshStarted = false;
}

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
  const prev = hpref();
  const want: HouseChoice = { ...prev, [key]: value };
  const o = houseOptions(e.value, want);
  if (prev.region !== o.region) cancelBackgroundHouses();
  store.set("house", { region: o.region, type: o.type, faction: o.faction });
  redraw(true);
}

/** Forgets the downloads that failed, so that the next draw asks for them again. */
export function retryData(): void {
  for (const [key, e] of live.cache) {
    if (e.state === "error") {
      live.cache.delete(key);
      if (key === "index") live.source = "live";
    }
  }
  retriedHouses.clear();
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
