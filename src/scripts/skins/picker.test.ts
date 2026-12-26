// Unit tests for the skin editor state and colour logic: curated 24-tone palettes, ready palettes readability,
// contrast pair detection, lightness-only "Fix it", single-step Undo, popover open/close state, and stored skin reading.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { build, code, contrast, toHsl, type SkinFile } from "./format";
import {
  applyColours,
  canUndo,
  closePopover,
  failingPairs,
  fixContrast,
  KEYS,
  mine,
  okPair,
  openKey,
  openPopover,
  PALETTES,
  pushUndo,
  resetPickerState,
  setColour,
  setLightness,
  setMine,
  SWATCHES,
  swatchIndex,
  typeHex,
  undo,
} from "./picker";

const mem = new Map<string, string>();
const fakeStorage = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, v),
  removeItem: (k: string) => void mem.delete(k),
};

vi.stubGlobal("localStorage", fakeStorage);

beforeEach(() => {
  mem.clear();
  resetPickerState();
});

describe("SWATCHES", () => {
  it("provides 24 unique valid hex tones per role with es/en names", () => {
    for (const k of KEYS) {
      const list = SWATCHES[k];
      expect(list.length).toBe(24);
      const seen = new Set<string>();
      for (const sw of list) {
        expect(sw.hex).toMatch(/^#[0-9a-f]{6}$/);
        expect(seen.has(sw.hex)).toBe(false);
        seen.add(sw.hex);
        expect(sw.es.trim().length).toBeGreaterThan(0);
        expect(sw.en.trim().length).toBeGreaterThan(0);
      }
    }
  });
});

describe("PALETTES", () => {
  it("every ready palette is readable on its defaults", () => {
    for (const [id, , , [back, text, accent]] of PALETTES) {
      const m: SkinFile = { name: id, shape: "sobria", back, text, accent };
      const s = build(m);
      expect(contrast(text, back), `${id} text/back`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(text, s.p2), `${id} text/p2`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(accent, back), `${id} accent/back`).toBeGreaterThanOrEqual(3);
      expect(failingPairs(m)).toEqual({ text: false, accent: false });
      expect(okPair(m)).toBe(true);
    }
  });
});

describe("failingPairs and fixContrast", () => {
  it("detects failing text and accent pairs accurately", () => {
    setMine({ name: "Bad", shape: "recta", back: "#1a1a2e", text: "#252540", accent: "#1e1e36" });
    expect(failingPairs()).toEqual({ text: true, accent: true });
    expect(okPair()).toBe(false);

    setMine({ name: "BadText", shape: "recta", back: "#1a1a2e", text: "#303048", accent: "#f2a65a" });
    expect(failingPairs()).toEqual({ text: true, accent: false });

    setMine({ name: "BadAccent", shape: "recta", back: "#1a1a2e", text: "#f4f0fa", accent: "#222238" });
    expect(failingPairs()).toEqual({ text: false, accent: true });
  });

  it("fixes failing pairs by moving only lightness and preserving hue", () => {
    setMine({ name: "Low", shape: "sobria", back: "#141824", text: "#283050", accent: "#1c2848" });
    const textHueBefore = toHsl(mine().text).h;
    const accentHueBefore = toHsl(mine().accent).h;

    expect(fixContrast()).toBe(true);
    expect(okPair()).toBe(true);
    expect(canUndo()).toBe(true);

    const textHueAfter = toHsl(mine().text).h;
    const accentHueAfter = toHsl(mine().accent).h;
    expect(Math.abs(textHueAfter - textHueBefore)).toBeLessThan(6);
    expect(Math.abs(accentHueAfter - accentHueBefore)).toBeLessThan(6);
  });

  it("returns false when the skin already passes contrast", () => {
    setMine({ name: "Good", shape: "redondeada", back: "#1a1626", text: "#f4f0fa", accent: "#f2a65a" });
    expect(fixContrast()).toBe(false);
    expect(canUndo()).toBe(false);
  });
});

describe("undo", () => {
  it("keeps one step of undo across edits and restores the prior skin", () => {
    const start: SkinFile = { name: "Mi skin", shape: "redondeada", back: "#1a1626", text: "#f4f0fa", accent: "#f2a65a" };
    setMine(start);
    expect(canUndo()).toBe(false);

    applyColours(["#fbf3ec", "#3a2f4a", "#c4628a"]);
    expect(mine().back).toBe("#fbf3ec");
    expect(canUndo()).toBe(true);

    expect(undo()).toBe(true);
    expect(mine()).toEqual(start);
    expect(canUndo()).toBe(false);
    expect(undo()).toBe(false);
  });

  it("records undo on setColour, shape pushUndo, and typeHex", () => {
    setMine({ name: "A", shape: "sobria", back: "#10141d", text: "#f8fafc", accent: "#dca77f" });
    expect(setColour("accent", "#38bdf8")).toBe(true);
    expect(canUndo()).toBe(true);
    expect(undo()).toBe(true);
    expect(mine().accent).toBe("#dca77f");

    pushUndo();
    mine().shape = "recta";
    expect(undo()).toBe(true);
    expect(mine().shape).toBe("sobria");

    expect(typeHex("accent", "f0b43c")).toBe(true);
    expect(mine().accent).toBe("#f0b43c");
    expect(swatchIndex("accent")).toBe(2);
    expect(undo()).toBe(true);
    expect(mine().accent).toBe("#dca77f");
  });

  it("rejects invalid hex values without changing skin or undo", () => {
    setMine({ name: "A", shape: "sobria", back: "#10141d", text: "#f8fafc", accent: "#dca77f" });
    expect(typeHex("accent", "#zzz")).toBe(false);
    expect(mine().accent).toBe("#dca77f");
    expect(canUndo()).toBe(false);
  });
});

describe("lightness and popover state", () => {
  it("setLightness updates lightness while keeping hue", () => {
    setMine({ name: "A", shape: "sobria", back: "#10141d", text: "#f8fafc", accent: "#3b82f6" });
    const hBefore = toHsl(mine().accent).h;
    setLightness("accent", 75);
    const after = toHsl(mine().accent);
    expect(after.l).toBeCloseTo(0.75, 1);
    expect(Math.abs(after.h - hBefore)).toBeLessThan(3);
  });

  it("keeps only one popover open at a time", () => {
    expect(openKey()).toBeNull();
    openPopover("back");
    expect(openKey()).toBe("back");
    openPopover("accent");
    expect(openKey()).toBe("accent");
    closePopover();
    expect(openKey()).toBeNull();
  });
});

describe("stored skin compatibility", () => {
  it("reads a valid stored skin and falls back when invalid", () => {
    const valid: SkinFile = { name: "Guardada", shape: "recta", back: "#0b2a3c", text: "#e6f6ff", accent: "#2ec4d6" };
    mem.set("agio-web.skin", JSON.stringify(valid));
    expect(mine().name).toBe("Guardada");
    expect(mine().shape).toBe("recta");
    expect(mine().back).toBe("#0b2a3c");
    expect(code(mine())).toContain('"format":"agio-skin"');

    resetPickerState();
    mem.clear();
    mem.set("agio-web.skin", "not-json");
    expect(mine().name).toBe("Mi skin");
  });
});
