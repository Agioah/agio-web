// The one way for a feature to redraw the open page. The page drawer (app/draw.ts) registers itself at start-up, so the
// feature modules never import it: that keeps the imports one way (features -> lib, features -> redraw, app -> features).

let draw: (keep?: boolean) => void = () => {};

// Redraws the open page. `keep` restores the focus and the scroll of the element that had it.
export function redraw(keep = false): void {
  draw(keep);
}

// Called once by the drawer.
export function setRedraw(fn: (keep?: boolean) => void): void {
  draw = fn;
}
