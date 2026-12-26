// The prices of the public pages: the rows of each house, the price of an item in the chosen house, the lines that show a
// price (a wait while it loads, a dash on an error), the house bar, and what a public page needs before it is drawn.
//
// Exports: wantLive(), dataState(), rowsOf(house), priceOf(id), pctPrice(p), pctCell(p), WAIT, settled(html), priceNote(),
// houseBar(opt).

import { esc } from "@/scripts/lib/dom";
import { L } from "@/scripts/lib/i18n";
import { READY_ITEMS } from "@/data/ready";
import { catalogue } from "./catalogue";
import { ageText, hpref, houseEntry, houseOptions, indexEntry, itemsEntry, live, type Choice, type DataState, type Entry, type House, type HouseChoice, type HouseOptions, type Price } from "./live";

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
  if (opt?.house) parts.push(houseEntry(opt.house));
  const state: DataState = parts.some((e) => e.state === "error")
    ? "error"
    : opt && parts.every((e) => e.state === "ok")
      ? "ok"
      : "loading";
  if (state === "ok" && opt?.house) warnMissing(opt.house);
  return { state, opt };
}

/** Before a public page is drawn: starts the downloads it needs and keeps the chosen house and the state. `shown` keeps the
 * last house drawn: while another one loads, the page keeps its rows and only the numbers wait. */
export function wantLive(): void {
  const d = dataState();
  live.state = d.state;
  live.opt = d.opt;
  live.house = d.opt?.house ?? null;
  if (d.state === "ok") live.shown = live.house;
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
    return `<p class="note" role="status">${L("Cargando precios…", "Loading prices…")}</p>`;
  return `<p class="note" data-age-note>${live.house ? ageText(live.house) : ""}</p>`;
}

/** The house choice of Lists and Auction: region, server type and house, only the ones the index has. */
export function houseBar(opt: HouseOptions | null): string {
  if (!opt) return "";
  const group = (
    name: string,
    key: keyof HouseChoice,
    list: readonly Choice[],
  ): string =>
    `<div class="seg" role="group" aria-label="${esc(name)}">${list.map(([k, es, en]) => `<button type="button" data-hpick="${key}:${k}" aria-pressed="${k === opt[key]}">${key === "region" ? en : L(es, en)}</button>`).join("")}</div>`;
  const regions: Choice[] = opt.regions.map((r): Choice => [
    r,
    r.toUpperCase(),
    r.toUpperCase(),
  ]);
  return `<div class="hbar">${group(L("Región", "Region"), "region", regions)}${group(L("Tipo de servidor", "Server type"), "type", opt.types)}${group(L("Casa", "House"), "faction", opt.factions)}</div>`;
}
