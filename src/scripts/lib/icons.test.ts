import { describe, it, expect } from "vitest";
import plan from "../../data/icon-sheets.json";
import sampleIcons from "../../data/sample-icons.json";
import { ICON_BASE, icon, placeOf, placesOf, type SheetPlan } from "./icons";
import type { Item } from "./types";

const sheets: SheetPlan = plan;

/** The place of an icon, found by a plain scan of the sheets from `from` up to `to`: the last sheet that holds it wins. */
function oracle(
  p: SheetPlan,
  fdid: number,
  from = 0,
  to = p.sheets.length,
): { sheet: number; at: number } | null {
  let found: { sheet: number; at: number } | null = null;
  for (let s = from; s < to; s++) {
    const at = p.sheets[s].icons.indexOf(fdid);
    if (at !== -1) found = { sheet: s, at };
  }
  return found;
}

describe("icon sheets", () => {
  it("names every sheet after its content, and keeps a category sheet within a hundred icons", () => {
    expect(sheets.sheets.length).toBeGreaterThan(1);
    for (const [s, sheet] of sheets.sheets.entries()) {
      expect(sheet.name).toMatch(/^sheet-[0-9a-f]{12}$/);
      expect(sheet.icons.length).toBeGreaterThan(0);
      // The first sheet is the home's own: it holds every sample icon, so it is not capped.
      if (s > 0) expect(sheet.icons.length).toBeLessThanOrEqual(100);
    }
  });

  it("finds an icon of the home sheet by its cell", () => {
    const home = sheets.sheets[0];
    for (const [at, fdid] of home.icons.slice(0, 5).entries()) {
      expect(placeOf(sheets, fdid, 0, 1)).toEqual({ sheet: 0, at });
    }
  });

  it("finds the first icon of every category sheet at cell 0", () => {
    for (let s = 1; s < sheets.sheets.length; s++) {
      const fdid = sheets.sheets[s].icons[0];
      const place = placeOf(sheets, fdid, 1);
      expect(place).toEqual(oracle(sheets, fdid, 1));
      expect(place?.at).toBe(0);
    }
  });

  it("gives the same place as a plain scan for icons across the sheets", () => {
    for (let s = 1; s < sheets.sheets.length; s++) {
      const icons = sheets.sheets[s].icons;
      for (const at of [1, 9, 10, 37, icons.length - 1]) {
        if (at >= icons.length) continue;
        expect(placeOf(sheets, icons[at], 1)).toEqual(
          oracle(sheets, icons[at], 1),
        );
      }
    }
  });

  it("puts cell 37 of a ten-column sheet in column 7 of row 3", () => {
    const sheet = sheets.sheets.findIndex((s) => s.icons.length > 37);
    expect(sheet).toBeGreaterThan(-1);
    const fdid = sheets.sheets[sheet].icons[37];
    const place = placeOf(sheets, fdid, sheet, sheet + 1);
    expect(place).toEqual({ sheet, at: 37 });
    expect(sheets.columns).toBe(10);
    expect({
      column: (place?.at ?? -1) % sheets.columns,
      row: Math.floor((place?.at ?? -1) / sheets.columns),
    }).toEqual({
      column: 7,
      row: 3,
    });
  });

  it("returns null for an icon that no sheet has, or for no icon", () => {
    expect(placeOf(sheets, 1)).toBeNull();
    expect(placeOf(sheets, -1)).toBeNull();
    expect(placeOf(sheets, undefined)).toBeNull();
  });

  it("lets the later sheet win when an icon is on two sheets, and a range pick the earlier one", () => {
    const small: SheetPlan = {
      columns: 2,
      cell: 64,
      sheets: [
        { name: "sheet-000000000000", icons: [1, 2] },
        { name: "sheet-111111111111", icons: [2, 3] },
      ],
    };
    expect(placeOf(small, 2)).toEqual({ sheet: 1, at: 0 });
    expect(placeOf(small, 2, 0, 1)).toEqual({ sheet: 0, at: 1 });
    expect(placesOf(small, 1).get(3)).toEqual({ sheet: 1, at: 1 });
    expect(placesOf(small, 1).has(1)).toBe(false);
  });
});

describe("icon drawing", () => {
  it("draws a sample item from its sheet, with the sheet's own image", () => {
    const [id] = Object.keys(sampleIcons);
    const item: Item = {
      id: Number(id),
      es: "Objeto",
      en: "Item",
      q: 1,
      cat: "cloth",
    };
    const html = icon(item);
    expect(html).toContain(`href="${ICON_BASE}${sheets.sheets[0].name}.webp"`);
    expect(html).toContain('data-sheet="0"');
    expect(html).toContain('class="ic real q1"');
  });

  it("draws an item with no icon and no sample with the generic drawing of its category", () => {
    const html = icon({ id: 1, es: "Objeto", en: "Item", q: 2, cat: "gem" });
    expect(html).toContain('class="ic q2"');
    expect(html).toContain(
      '<path d="M7 4h10l4 6-9 10L3 10zM3 10h18M9 10l3 10 3-10"/>',
    );
  });

  it("draws an unknown category with the generic frame", () => {
    const html = icon({
      id: 1,
      es: "Objeto",
      en: "Item",
      q: 1,
      cat: "unknown",
    });
    expect(html).toContain('<path d="M5 5h14v14H5z"/>');
  });
});
