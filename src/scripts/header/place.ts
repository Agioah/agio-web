// Where the sign-in panel sits under the header's button: its top is just under the button, and its right edge is the
// button's right edge, but never closer than 12 px to the side of the window (so it fits a 390 px phone).
// Exports: panelPlace(button, viewportWidth) -> { top, right } in CSS pixels.

/** The edges of the button, as getBoundingClientRect gives them. */
export interface ButtonEdges {
  readonly bottom: number;
  readonly right: number;
}

/** The gap between the button and the panel, and the least room kept beside the panel. */
export const GAP = 8;
export const SIDE = 12;

/** The top and the right of the panel, in CSS pixels, for a button at these edges in a window this wide. */
export function panelPlace(
  button: ButtonEdges,
  viewportWidth: number,
): { top: number; right: number } {
  return {
    top: Math.round(button.bottom + GAP),
    right: Math.max(SIDE, Math.round(viewportWidth - button.right)),
  };
}
