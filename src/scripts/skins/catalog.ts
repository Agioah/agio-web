// Pure metadata, naming, search, filtering, faceted counts and URL state for the skins collection.
// No DOM access so it can be unit tested directly.
import { BUILT_IN } from "@/data/sample";
import { L } from "@/scripts/lib/i18n";
import { isShape, RADIUS, toHsl, type Shape, type Skin } from "./format";

export type Origin = "builtin" | "agio" | "editor";
export type Tone = "copper" | "gold" | "teal" | "blue" | "purple" | "rose";
export type ShapeFilter = "all" | Shape;
export type OriginFilter = "all" | Origin;
export type ToneFilter = "all" | Tone;

export interface FilterState {
  q: string;
  shape: ShapeFilter;
  origin: OriginFilter;
  tone: ToneFilter;
}

export const SHAPES: readonly Shape[] = Object.keys(RADIUS) as Shape[];
export const ORIGINS: readonly Origin[] = ["builtin", "agio", "editor"];
export const TONES: readonly Tone[] = ["copper", "gold", "teal", "blue", "purple", "rose"];

export const TONE_SWATCH: Readonly<Record<Tone, string>> = {
  copper: "#e29a6b",
  gold: "#f2c14e",
  teal: "#5cc6ae",
  blue: "#6fa8ff",
  purple: "#bd93f9",
  rose: "#f27fa0",
};

export const DEFAULT_FILTER: FilterState = { q: "", shape: "all", origin: "all", tone: "all" };

// Legacy Agio Spanish names kept as searchable aliases for the 15 editor theme skins.
export const EDITOR_ALIASES: Readonly<Record<string, string>> = {
  ayu: "Oro viejo",
  mirage: "Trigo",
  onedark: "Pizarra",
  github: "Abismo",
  dimmed: "Niebla",
  gruvbox: "Mostaza",
  dracula: "Hechizo",
  tokyo: "Índigo",
  storm: "Tempestad",
  nightowl: "Marea",
  material: "Turquesa",
  frappe: "Malva",
  macchiato: "Lavanda",
  mocha: "Violeta",
  nord: "Glaciar",
};

// Agio's own skins have translated names in every language of the site ({ es, en } picked up by collect.mjs).
export const AGIO_NAMES: Readonly<Record<string, { es: string; en: string }>> = {
  noche: { es: "Noche cobre", en: "Copper Night" },
  oceano: { es: "Océano", en: "Ocean" },
  burdeos: { es: "Burdeos", en: "Burgundy" },
  obsidiana: { es: "Obsidiana", en: "Obsidian" },
  neon: { es: "Neón", en: "Neon" },
  ambar: { es: "Ámbar", en: "Amber" },
  aurora: { es: "Aurora", en: "Aurora" },
  medianoche: { es: "Medianoche", en: "Midnight" },
  jade: { es: "Jade", en: "Jade" },
  clasica: { es: "Clásica", en: "Classic" },
  bosque: { es: "Bosque", en: "Forest" },
  arena: { es: "Arena", en: "Sand" },
  forja: { es: "Forja", en: "Forge" },
  acero: { es: "Acero", en: "Steel" },
  rubi: { es: "Rubí", en: "Ruby" },
  nordica: { es: "Nórdica", en: "Nordic" },
  ciruela: { es: "Ciruela", en: "Plum" },
  grafito: { es: "Grafito", en: "Graphite" },
};

/** Whether a value is a valid origin filter. */
export const isOriginFilter = (v: string | null | undefined): v is OriginFilter =>
  v === "all" || (typeof v === "string" && (ORIGINS as readonly string[]).includes(v));

/** Whether a value is a valid tone filter. */
export const isToneFilter = (v: string | null | undefined): v is ToneFilter =>
  v === "all" || (typeof v === "string" && (TONES as readonly string[]).includes(v));

/** Whether a value is a valid shape filter. */
export const isShapeFilter = (v: string | null | undefined): v is ShapeFilter =>
  v === "all" || (typeof v === "string" && isShape(v));

/** The name shown for a skin: editor themes keep their original name, Agio's own skins are translated. */
export function skinDisplayName(s: Skin): string {
  const pair = s.id ? AGIO_NAMES[s.id] : undefined;
  return pair ? L(pair.es, pair.en) : s.name;
}

/** The origin of a skin: included in Agio, Agio's own to import, or based on an editor theme. */
export function skinOrigin(s: Skin): Origin {
  if (s.id && BUILT_IN.includes(s.id)) return "builtin";
  if (s.id && Object.hasOwn(EDITOR_ALIASES, s.id)) return "editor";
  return "agio";
}

/** The tone / colour family derived from the skin's accent hue. */
export function skinTone(s: Skin): Tone {
  const h = toHsl(s.a).h;
  if (h < 34) return "copper";
  if (h < 70) return "gold";
  if (h < 200) return "teal";
  if (h < 245) return "blue";
  if (h < 310) return "purple";
  return "rose";
}

/** Folds a string to lowercase without diacritical marks (for accent-insensitive search). */
export const foldText = (text: string): string =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Whether any filter differs from the default. */
export const isFiltered = (f: FilterState): boolean =>
  f.q.trim() !== "" || f.shape !== "all" || f.origin !== "all" || f.tone !== "all";

/** Whether a skin matches the search query (checking shown name, original name, and legacy alias). */
export function matchesQuery(s: Skin, query: string): boolean {
  const needle = foldText(query.trim());
  if (!needle) return true;
  const shown = foldText(skinDisplayName(s));
  if (shown.includes(needle)) return true;
  if (foldText(s.name).includes(needle)) return true;
  const alias = s.id ? EDITOR_ALIASES[s.id] : undefined;
  if (alias && foldText(alias).includes(needle)) return true;
  const pair = s.id ? AGIO_NAMES[s.id] : undefined;
  if (pair && (foldText(pair.es).includes(needle) || foldText(pair.en).includes(needle))) return true;
  return false;
}

/** Whether a skin matches the given filter state, optionally ignoring one facet (for faceted counts). */
export function matchesFilter(s: Skin, f: FilterState, skip?: keyof FilterState): boolean {
  if (skip !== "q" && !matchesQuery(s, f.q)) return false;
  if (skip !== "shape" && f.shape !== "all" && s.shape !== f.shape) return false;
  if (skip !== "origin" && f.origin !== "all" && skinOrigin(s) !== f.origin) return false;
  if (skip !== "tone" && f.tone !== "all" && skinTone(s) !== f.tone) return false;
  return true;
}

/** Filters a list of skins by the active filter state. */
export const filterSkins = (list: readonly Skin[], f: FilterState): Skin[] =>
  list.filter((s) => matchesFilter(s, f));

export interface FilterCounts {
  shape: Record<ShapeFilter, number>;
  origin: Record<OriginFilter, number>;
  tone: Record<ToneFilter, number>;
}

/** Computes faceted counts for every shape, origin and tone option while keeping the other active filters. */
export function countOptions(list: readonly Skin[], f: FilterState): FilterCounts {
  const shape: Record<ShapeFilter, number> = { all: 0, sobria: 0, recta: 0, redondeada: 0 };
  const origin: Record<OriginFilter, number> = { all: 0, builtin: 0, agio: 0, editor: 0 };
  const tone: Record<ToneFilter, number> = { all: 0, copper: 0, gold: 0, teal: 0, blue: 0, purple: 0, rose: 0 };

  for (const s of list) {
    if (matchesFilter(s, f, "shape")) {
      shape.all += 1;
      shape[s.shape] += 1;
    }
    if (matchesFilter(s, f, "origin")) {
      origin.all += 1;
      origin[skinOrigin(s)] += 1;
    }
    if (matchesFilter(s, f, "tone")) {
      tone.all += 1;
      tone[skinTone(s)] += 1;
    }
  }
  return { shape, origin, tone };
}

/** Reads the filter state from a URL query string. */
export function readFilterFromSearch(search: string): FilterState {
  const params = new URLSearchParams(search);
  const q = params.get("q") ?? "";
  const shape = params.get("shape");
  const origin = params.get("origin");
  const tone = params.get("tone");
  return {
    q,
    shape: isShapeFilter(shape) ? shape : "all",
    origin: isOriginFilter(origin) ? origin : "all",
    tone: isToneFilter(tone) ? tone : "all",
  };
}

/** Writes the filter state into a query string, omitting default values. */
export function writeFilterToSearch(f: FilterState, baseSearch = ""): string {
  const params = new URLSearchParams(baseSearch);
  for (const k of ["q", "shape", "origin", "tone"]) params.delete(k);
  const q = f.q.trim();
  if (q) params.set("q", q);
  if (f.shape !== "all") params.set("shape", f.shape);
  if (f.origin !== "all") params.set("origin", f.origin);
  if (f.tone !== "all") params.set("tone", f.tone);
  const out = params.toString();
  return out ? `?${out}` : "";
}
