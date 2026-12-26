import { describe, expect, it } from "vitest";
import { GAP, SIDE, panelPlace } from "./place";

describe("panelPlace", () => {
  it("puts the panel just under the button, its right edge on the button's right edge", () => {
    expect(panelPlace({ bottom: 60, right: 1240 }, 1280)).toEqual({ top: 60 + GAP, right: 40 });
  });

  it("keeps the panel off the side of the window on a phone", () => {
    expect(panelPlace({ bottom: 56, right: 388 }, 390)).toEqual({ top: 56 + GAP, right: SIDE });
  });

  it("rounds the place to whole pixels", () => {
    expect(panelPlace({ bottom: 59.6, right: 1000.4 }, 1280)).toEqual({ top: 68, right: 280 });
  });
});
