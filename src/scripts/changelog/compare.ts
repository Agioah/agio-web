// The before/after slider of a changed card: the divider's place is a percentage of the picture's width, from 0 (all After)
// to 100 (all Before). The browser sets it with a custom property on the card (CSSOM, never a style attribute). Pure functions.
// Exports: clampSplit(value), splitOf(value), splitFromPointer(clientX, rect).

/** A divider place as a number from 0 to 100; anything else (NaN, text, out of range) is brought to the nearest edge or 50. */
export function clampSplit(value: number): number {
  if (!Number.isFinite(value)) return 50;
  return Math.min(100, Math.max(0, value));
}

/** The value of the custom property --split: the place as a percentage, such as "37.5%". */
export const splitOf = (value: number): string => `${clampSplit(value)}%`;

/** The place of the divider for a pointer at clientX, inside the picture's box: a percentage, clamped to the picture. */
export function splitFromPointer(clientX: number, rect: { left: number; width: number }): number {
  if (rect.width <= 0) return 50;
  return clampSplit(((clientX - rect.left) / rect.width) * 100);
}
