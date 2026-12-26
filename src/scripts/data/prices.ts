// The prices of the public pages: the rows of each house, the price of an item in the chosen house, the lines that show a
// price (a wait while it loads, a dash on an error), the house bar, and what a public page needs before it is drawn.
//
// Exports: wantLive(), dataState(), rowsOf(house), priceOf(id), pctPrice(p), pctCell(p), WAIT, settled(html), priceNote().

import { getView } from "@/scripts/app/view";
import { esc } from "@/scripts/lib/dom";
import { L } from "@/scripts/lib/i18n";
import { READY_ITEMS } from "@/data/ready";
import { catalogue } from "./catalogue";
import {
  ageText,
  cancelBackgroundHouses,
  hpref,
  houseEntry,
  houseName,
  houseOptions,
  indexEntry,
  itemsEntry,
  live,
  type DataState,
  type Entry,
  type House,
  type HouseOptions,
  type Price,
} from "./live";

/** Ids of a house with no catalogue entry: counted and logged once per house (no names, no user data). */
function warnMissing(h: House): void {
  const cat = catalogue(),
    rows = rowsOf(h);
  if (!cat || !rows || live.warned.has(h.key)) return;
  live.warned.add(h.key);
  const count = [...rows.keys()].filter(
    (id) => !cat.has(id) && !READY_ITEMS.has(id),
  ).length;
  if (count)
    console.warn("agio: items without a catalogue entry", {
      house: h.key,
      count,
    });
}

/** What a public page needs (the index, the catalogue and the chosen house) and how far it has got. */
export function dataState(): { state: DataState; opt: HouseOptions | null } {
  const ix = indexEntry();
  const opt =
    ix.state === "ok" && ix.value ? houseOptions(ix.value, hpref()) : null;
  const parts: Entry<unknown>[] = [ix, itemsEntry()];
  if (opt?.house) parts.push(houseEntry(opt.house, { priority: true }));
  const state: DataState = parts.some((e) => e.state === "error")
    ? "error"
    : opt && parts.every((e) => e.state === "ok")
      ? "ok"
      : "loading";
  if (state === "ok" && opt?.house) warnMissing(opt.house);
  return { state, opt };
}

/** Marks the page container busy while switching from a previously shown house to a new one. */
export function syncBusyState(): void {
  if (typeof document === "undefined") return;
  const view = getView();
  const main = document.getElementById("view");
  if (!main) return;
  const switching =
    (view === "listas" || view === "subasta") &&
    live.state === "loading" &&
    live.shown !== null &&
    live.house !== null &&
    live.shown.key !== live.house.key;
  if (switching && live.house) {
    main.setAttribute("aria-busy", "true");
    main.classList.add("is-house-busy");
    const age = main.querySelector<HTMLElement>('.lw-age[role="status"]');
    if (age) age.dataset.loadingHouse = houseName(live.house);
  } else {
    main.removeAttribute("aria-busy");
    main.classList.remove("is-house-busy");
  }
}

/** Before a public page is drawn: starts the downloads it needs and keeps the chosen house and the state. `shown` keeps the
 * last house drawn: while another one loads, the page keeps its rows and only the numbers wait. */
export function wantLive(): void {
  const prevRegion = live.house?.region ?? null;
  const d = dataState();
  const nextRegion = d.opt?.house?.region ?? null;
  if (prevRegion && nextRegion && prevRegion !== nextRegion) {
    cancelBackgroundHouses();
  }
  live.state = d.state;
  live.opt = d.opt;
  live.house = d.opt?.house ?? null;
  if (d.state === "ok") live.shown = live.house;
  syncBusyState();
  queueMicrotask(syncBusyState);
}

/** The prices of one house by item id, in copper, or null while the file is not there. */
export function rowsOf(h: House): Map<number, Price> | null {
  const known = live.rows.get(h.key);
  if (known) return known;
  const e = houseEntry(h);
  if (e.state !== "ok" || !e.value) return null;
  const m = new Map<number, Price>(
    e.value.rows.map(
      ([id, min, mkt, listings, sales, asOf]): [number, Price] => [
        id,
        { min, mkt, listings, sales, asOf },
      ],
    ),
  );
  live.rows.set(h.key, m);
  return m;
}

/** The price of an item in the chosen house, or null. */
export function priceOf(id: number): Price | null {
  const m = live.house ? rowsOf(live.house) : null;
  return m?.get(id) ?? null;
}

export const pctPrice = (p: Price | null): number | null =>
  p && p.mkt > 0 ? Math.round((p.min / p.mkt) * 100) : null;

export function pctCell(p: Price | null): string {
  const v = pctPrice(p);
  return v === null
    ? "—"
    : `<span class="${v <= 100 ? "good" : "bad"}">${v}%</span>`;
}

// A number of the chosen house: a placeholder while its prices load and a dash when they could not be loaded, so a number
// of the previous house is never read as one of the new house.
export const WAIT = '<span class="wait" aria-hidden="true"></span>';
export const settled = (html: string): string =>
  live.state === "ok" ? html : live.state === "error" ? "—" : WAIT;

/** The line under a title: how old the prices are, or the loading and error states with a retry (the lists work without them). */
export function priceNote(): string {
  if (live.state === "error")
    return `<div class="row"><p class="bad" role="alert">${L("No se pudieron cargar los precios.", "The prices could not be loaded.")}</p><button type="button" data-do="retry">${L("Reintentar", "Retry")}</button></div>`;
  if (live.state !== "ok")
    return `<p class="note" role="status">${L("Cargando precios…", "Loading prices…")}${live.house ? ` <span class="house-loading-name">(${esc(houseName(live.house))})</span>` : ""}</p>`;
  return `<p class="note" data-age-note>${live.house ? ageText(live.house) : ""}</p>`;
}
