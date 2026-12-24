import { describe, expect, it } from "vitest";
import {
  type Skin,
  type SkinFile,
  build,
  clamp01,
  code,
  contrast,
  fromSkin,
  hex,
  importable,
  isShape,
  lum,
  mix,
  readSkin,
  skinOf,
  toHex,
  toHsl,
  vars,
  wrap,
} from "./format";

// Expected values were produced by running the original site.js formulas (git commit 0d1c65a) on the same input.
const VALID = {
  format: "agio-skin",
  version: 1,
  name: "Noche",
  shape: "recta",
  back: "#101010",
  text: "#ffffff",
  accent: "#d4a017",
};

// The valid skin with some fields replaced or added (a field set to undefined is removed).
const skinText = (over: Record<string, unknown>): string => {
  const o: Record<string, unknown> = { ...VALID, ...over };
  for (const k of Object.keys(o)) if (o[k] === undefined) delete o[k];
  return JSON.stringify(o);
};

const SKIN: Skin = {
  name: "Y",
  shape: "redondeada",
  b: "#101010",
  p: "#111111",
  p2: "#121212",
  t: "#f0f0f0",
  d: "#c0c0c0",
  a: "#3a8ee6",
  o: "#101010",
  g: "#6cd49a",
};

describe("readSkin", () => {
  it("accepts a valid skin and lower-cases its colours", () => {
    expect(readSkin(skinText({ text: "#FFFFFF" }))).toEqual({
      name: "Noche",
      shape: "recta",
      back: "#101010",
      text: "#ffffff",
      accent: "#d4a017",
    });
  });

  it("reads back the text it wrote", () => {
    const m: SkinFile = {
      name: "Noche",
      shape: "recta",
      back: "#101010",
      text: "#ffffff",
      accent: "#d4a017",
    };
    expect(readSkin(code(m))).toEqual(m);
  });

  it("rejects extra keys", () => {
    expect(readSkin(skinText({ extra: 1 }))).toBeNull();
  });

  it("rejects a missing key", () => {
    expect(readSkin(skinText({ accent: undefined }))).toBeNull();
  });

  it("rejects another format", () => {
    expect(readSkin(skinText({ format: "agio-lists" }))).toBeNull();
  });

  it("rejects version 2", () => {
    expect(readSkin(skinText({ version: 2 }))).toBeNull();
  });

  it("rejects an unknown shape", () => {
    expect(readSkin(skinText({ shape: "cuadrada" }))).toBeNull();
    expect(readSkin(skinText({ shape: ["sobria"] }))).toBeNull();
  });

  it("rejects a colour without #", () => {
    expect(readSkin(skinText({ back: "101010" }))).toBeNull();
  });

  it("rejects a text that does not read on its back (contrast below 4.5)", () => {
    expect(readSkin(skinText({ text: "#777777", back: "#888888" }))).toBeNull();
  });

  it("rejects a name of 31 characters and accepts one of 30", () => {
    expect(readSkin(skinText({ name: "a".repeat(31) }))).toBeNull();
    expect(readSkin(skinText({ name: "a".repeat(30) }))?.name).toBe(
      "a".repeat(30),
    );
  });

  it("rejects a name with a control character", () => {
    expect(readSkin(skinText({ name: "Ag\u0001io" }))).toBeNull();
  });

  it("rejects text that is not JSON or not an object", () => {
    expect(readSkin("{")).toBeNull();
    expect(readSkin("null")).toBeNull();
    expect(readSkin("[]")).toBeNull();
  });
});

describe("importable", () => {
  it("accepts a readable skin with a name of 1 to 30 characters", () => {
    expect(importable({ name: "ok", text: "#ffffff", back: "#000000" })).toBe(
      true,
    );
    expect(
      importable({ name: "a".repeat(30), text: "#ffffff", back: "#000000" }),
    ).toBe(true);
  });

  it("refuses an empty name and a text that does not read", () => {
    expect(importable({ name: "   ", text: "#ffffff", back: "#000000" })).toBe(
      false,
    );
    expect(importable({ name: "ok", text: "#777777", back: "#888888" })).toBe(
      false,
    );
  });
});

describe("colour maths", () => {
  it("gives a contrast of about 21 for white on black", () => {
    expect(contrast("#ffffff", "#000000")).toBeCloseTo(21, 6);
  });

  it("gives the WCAG luminance", () => {
    expect(lum("#777777")).toBeCloseTo(0.184474994500441, 12);
  });

  it("mixes two colours and rounds the channels", () => {
    expect(mix("#000000", "#ffffff", 0.5)).toBe("#808080");
    expect(mix("#101010", "#f0f0f0", 0.05)).toBe("#1b1b1b");
    expect(hex([300, -4, 127.5])).toBe("#ff0080");
  });

  it("converts to HSL and back to the same colour", () => {
    const hsl = toHsl("#3a8ee6");
    expect(hsl.h).toBeCloseTo(210.69767441860472, 10);
    expect(hsl.s).toBeCloseTo(0.7747747747747749, 10);
    expect(hsl.l).toBeCloseTo(0.5647058823529412, 10);
    expect(toHex(hsl)).toBe("#3a8ee6");
    expect(toHex({ h: 200, s: 0.5, l: 0.4 })).toBe("#337799");
  });

  it("keeps the hue of greys", () => {
    expect(toHsl("#808080", 42)).toEqual({
      h: 42,
      s: 0,
      l: 0.5019607843137255,
    });
  });

  it("wraps hues and clamps values", () => {
    expect(wrap(-30)).toBe(330);
    expect(wrap(370)).toBe(10);
    expect(clamp01(1.5)).toBe(1);
    expect(clamp01(-0.2)).toBe(0);
  });
});

describe("build", () => {
  it("calculates the other colours from the four the player picks", () => {
    const b = build({
      name: "X",
      shape: "sobria",
      back: "#101010",
      text: "#f0f0f0",
      accent: "#3a8ee6",
    });
    expect(b).toEqual({
      name: "X",
      shape: "sobria",
      b: "#101010",
      t: "#f0f0f0",
      a: "#3a8ee6",
      p: "#1b1b1b",
      p2: "#2b2b2b",
      d: "#b8b8b8",
      o: "#101010",
      g: "#6cd49a",
    });
  });

  it("returns the colour keys of a skin and no id", () => {
    const b = build({
      name: "Y",
      shape: "recta",
      back: "#f5f5f5",
      text: "#202020",
      accent: "#e0b000",
    });
    expect(Object.keys(b).sort()).toEqual([
      "a",
      "b",
      "d",
      "g",
      "name",
      "o",
      "p",
      "p2",
      "shape",
      "t",
    ]);
    expect(b.g).toBe("#176b3a");
    expect(b.p).toBe("#eaeaea");
  });

  it("turns back into the file form with lower-case colours", () => {
    const b = build({
      name: "X",
      shape: "sobria",
      back: "#ABCDEF",
      text: "#FFFFFF",
      accent: "#123456",
    });
    expect(fromSkin(b)).toEqual({
      name: "X",
      shape: "sobria",
      back: "#abcdef",
      text: "#ffffff",
      accent: "#123456",
    });
  });
});

describe("skin data and CSS", () => {
  it("builds a skin from a data row", () => {
    const s = skinOf([
      "sobria-dark",
      "Sobria oscura",
      "sobria",
      "#101010",
      "#1b1b1b",
      "#2b2b2b",
      "#f0f0f0",
      "#b8b8b8",
      "#3a8ee6",
      "#101010",
      "#6cd49a",
    ]);
    expect(s.id).toBe("sobria-dark");
    expect(s.shape).toBe("sobria");
    expect(s.a).toBe("#3a8ee6");
  });

  it("writes the custom properties in the original order", () => {
    expect(vars(SKIN)).toBe(
      "--b:#101010;--p:#111111;--p2:#121212;--t:#f0f0f0;--d:#c0c0c0;--a:#3a8ee6;--o:#101010;--g:#6cd49a;--r:10px",
    );
  });

  it("knows the three shapes only", () => {
    expect(isShape("sobria")).toBe(true);
    expect(isShape("recta")).toBe(true);
    expect(isShape("redondeada")).toBe(true);
    expect(isShape("toString")).toBe(false);
  });

  it("writes the skin text with the fixed key order", () => {
    expect(
      code({
        name: "Noche",
        shape: "recta",
        back: "#101010",
        text: "#ffffff",
        accent: "#d4a017",
      }),
    ).toBe(
      '{"format":"agio-skin","version":1,"name":"Noche","shape":"recta","back":"#101010","text":"#ffffff","accent":"#d4a017"}',
    );
  });
});
