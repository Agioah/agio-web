// The item icons: the game's icons, cut from sheets, or the generic drawing of the category when an item has no icon, or
// its sheet failed. The sheets are planned by scripts/icons.mjs (src/data/icon-sheets.json): up to a hundred icons a sheet,
// ten a row, 64 pixels each. An icon is a window on its sheet: the svg's viewBox shows one cell. The first sheet is the home's
// own, for the sample items; the sample items' icons are in src/data/sample-icons.json (scripts/sample-icons.mjs).
import sampleIconsJson from "../../data/sample-icons.json";
import iconSheets from "../../data/icon-sheets.json";
import { currentLang } from "./i18n";
import { esc } from "./dom";
import type { Item } from "./types";

/** Where the public site serves the sheet images. */
export const ICON_BASE = "/icons/";

/** The plan of the sheets: the grid, and each sheet's name and icons (FileDataIDs in cell order). */
export interface SheetPlan {
  columns: number;
  cell: number;
  sheets: readonly { name: string; icons: readonly number[] }[];
}

/** The place of an icon: its sheet (the index in the plan) and its cell on that sheet, counted from the top left. */
export interface Place {
  sheet: number;
  at: number;
}

const SHEETS: SheetPlan = iconSheets;

/**
 * The place of every icon of the sheets from index `from` up to `to` (all of them by default). When an icon is on two sheets
 * the later one wins.
 */
export function placesOf(
  plan: SheetPlan,
  from = 0,
  to = plan.sheets.length,
): Map<number, Place> {
  const places = new Map<number, Place>();
  plan.sheets.slice(from, to).forEach((sheet, n) => {
    sheet.icons.forEach((fdid, at) =>
      places.set(fdid, { sheet: from + n, at }),
    );
  });
  return places;
}

/** The place of one icon among the sheets from `from` up to `to`, or null when none of them has it. */
export function placeOf(
  plan: SheetPlan,
  fdid: number | undefined,
  from = 0,
  to?: number,
): Place | null {
  if (fdid === undefined) return null;
  return placesOf(plan, from, to).get(fdid) ?? null;
}

// The sample items sit on the home's sheet (index 0); the other sheets hold the rest of the game's icons.
const homePlace = placesOf(SHEETS, 0, 1);
const iconPlace = placesOf(SHEETS, 1);
const SAMPLE_ICON = new Map<number, number>(
  Object.entries(sampleIconsJson).map(([id, fdid]): [number, number] => [Number(id), fdid]),
);

// The generic drawings, by category: 24 by 24 paths, drawn with the current colour.
export const GLYPH: Readonly<Record<string, string>> = {
  cloth: "M4 7l8-3 8 3v10l-8 3-8-3zM4 7l8 3 8-3M12 10v10",
  metal: "M3 17l3-8h12l3 8zM6 9l2 8M18 9l-2 8",
  herb: "M12 21V9M12 13C5 13 4 8 4 5c5 0 8 3 8 8zM12 10c0-4 3-7 8-7 0 4-2 8-8 8",
  potion: "M9 3h6M10 3v6l-5 9a2 2 0 002 3h10a2 2 0 002-3l-5-9V3M7 15h10",
  element:
    "M12 3c1 5 6 6 6 12a6 6 0 01-12 0c0-3 2-4 2-7 2 1 3 2 4 4 1-3 1-6 0-9z",
  enchant: "M12 3l2 7 7 2-7 2-2 7-2-7-7-2 7-2z",
  gem: "M7 4h10l4 6-9 10L3 10zM3 10h18M9 10l3 10 3-10",
  leather: "M8 3l4 3 4-3 1 5 4 3-4 3v6l-5-2-5 2v-6l-4-3 4-3z",
  generic: "M5 5h14v14H5z",
};

/** The key of the drawing an item gets: its category when it has a drawing, else "generic". */
const glyphKey = (cat: string | undefined): string =>
  cat !== undefined && Object.hasOwn(GLYPH, cat) ? cat : "generic";

/** The generic drawing of an item: the same frame as an icon of the game. */
export function drawing(i: { q: number; cat?: string }): string {
  return `<svg class="ic q${i.q}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="${GLYPH[glyphKey(i.cat)]}"/></svg>`;
}

// Sheets that failed to load, until RETRY_MS later, when a redraw asks for them again.
const sheetFailed = new Set<number>();
const RETRY_MS = 15000;

/** The place of an item's icon: by its own icon when it has one, else by its sample id. */
function placeOfItem(i: Item): Place | null {
  if (i.icon) return iconPlace.get(i.icon) ?? null;
  const fdid = SAMPLE_ICON.get(i.id);
  return fdid === undefined ? null : (homePlace.get(fdid) ?? null);
}

/** The icon of an item: a window on its sheet, or the generic drawing when it has none or its sheet failed. */
export function icon(i: Item): string {
  const place = placeOfItem(i);
  if (!place || sheetFailed.has(place.sheet)) return drawing(i);
  const { name, icons } = SHEETS.sheets[place.sheet];
  const c = SHEETS.cell;
  const x = (place.at % SHEETS.columns) * c;
  const y = Math.floor(place.at / SHEETS.columns) * c;
  const width = SHEETS.columns * c;
  const height = Math.ceil(icons.length / SHEETS.columns) * c;
  return `<svg class="ic real q${i.q}" viewBox="${x} ${y} ${c} ${c}" aria-hidden="true"><image href="${ICON_BASE}${name}.webp" width="${width}" height="${height}" data-sheet="${place.sheet}" data-q="${i.q}" data-cat="${glyphKey(i.cat)}"/></svg>`;
}

/** An icon and the item's name in the current language. */
export function item(i: Item): string {
  const lang = currentLang();
  return `${icon(i)}<span class="q${i.q}n">${esc(i[lang])}</span>`;
}

/** A sheet that failed: its icons are swapped for the generic drawing, with the same frame, and a later redraw asks again. */
function onIconError(e: Event): void {
  const img = e.target;
  if (!(img instanceof SVGImageElement) || !img.dataset.sheet) return;
  const n = Number(img.dataset.sheet);
  if (!sheetFailed.has(n)) {
    sheetFailed.add(n);
    setTimeout(() => sheetFailed.delete(n), RETRY_MS);
  }
  const box = document.createElement("template");
  box.innerHTML = drawing({ q: Number(img.dataset.q), cat: img.dataset.cat });
  const next = box.content.firstElementChild;
  if (next) img.closest("svg")?.replaceWith(next);
}

/** Watches the page for icon sheets that fail to load. Call it once when the page starts; importing this module does nothing. */
export function installIconErrors(): void {
  document.addEventListener("error", onIconError, true);
}
