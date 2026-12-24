// Shared types of the site: the bilingual text, the items of the sample and the ready-made lists, and the skin rows.

/** A text in both languages of the site. */
export interface Bilingual {
  es: string;
  en: string;
}

/** The look of a skin: the shape decides the corner radius. */
export type Shape = "sobria" | "recta" | "redondeada";

/** An item as the pages show it. `cat` is the item category that picks the drawing; `icon` is the game's FileDataID. */
export interface Item extends Bilingual {
  id: number;
  q: number;
  cat?: string;
  icon?: number;
  mkt?: number;
  min?: number;
  vol?: number;
}

/**
 * A skin row of the sample: [id, name, shape, back, panel, raised, text, dim, accent, onAccent, good].
 * The colours are CSS colour strings.
 */
export type SkinTuple = readonly [
  id: string,
  name: string,
  shape: Shape,
  back: string,
  panel: string,
  raised: string,
  text: string,
  dim: string,
  accent: string,
  onAccent: string,
  good: string,
];

/** A leaf of the auction category tree: [es, en] or [es, en, item category]. */
export type TreeLeaf = readonly [es: string, en: string, category?: string];

/** A top group of the auction category tree: [es, en, leaves]. */
export type TreeGroup = readonly [
  es: string,
  en: string,
  leaves: readonly TreeLeaf[],
];
