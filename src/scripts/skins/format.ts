// Pure colour maths and the skin format of the public site: no DOM and no storage.
//
// Exports:
// - Shape, RADIUS, isShape(v): the three shapes of the addon and their corner radius in pixels.
// - SkinFile: the file form of a skin (name, shape and three colours), the text the player copies and imports.
// - Skin: a skin as the page paints it (eight colour roles and the shape); skinOf builds one from a data row.
// - rgb, hex, mix, lum, contrast: colour maths on "#rrggbb" strings.
// - importable(s): the addon's rule for an imported skin (name of 1 to 30 characters, no control characters, text
//   contrast of 4.5 or more).
// - build(m): the full skin calculated from the four colours the player picks.
// - code(m) / readSkin(raw): the skin text (agio-skin, version 1) and its reader; fromSkin(s) turns a Skin into a SkinFile.
// - vars(s): the CSS custom properties of a skin, as the text of a data-css attribute.
// - toHsl, toHex, wrap, clamp01: the helpers of the colour picker.

export type Shape = "sobria" | "recta" | "redondeada";

// The addon's own corners; the rest of each shape is in the site's CSS.
export const RADIUS: Readonly<Record<Shape, number>> = {
  sobria: 4,
  recta: 1,
  redondeada: 10,
};

export function isShape(v: unknown): v is Shape {
  return typeof v === "string" && Object.hasOwn(RADIUS, v);
}

// The skin as the file holds it: exactly these fields.
export type SkinFile = {
  name: string;
  shape: Shape;
  back: string;
  text: string;
  accent: string;
};

// A skin as the page paints it. `id` is set on the built-in skins of the data file, not on a built skin.
export type Skin = {
  id?: string;
  name: string;
  shape: Shape;
  b: string;
  p: string;
  p2: string;
  t: string;
  d: string;
  a: string;
  o: string;
  g: string;
};

export type Hsl = { h: number; s: number; l: number };

// One row of the data file: [id, name, shape, back, p, p2, text, d, accent, o, g].
export const skinOf = (a: readonly string[]): Skin => ({
  id: a[0],
  name: a[1],
  shape: a[2] as Shape,
  b: a[3],
  p: a[4],
  p2: a[5],
  t: a[6],
  d: a[7],
  a: a[8],
  o: a[9],
  g: a[10],
});

export const rgb = (h: string): number[] =>
  [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

export const hex = (c: number[]): string =>
  "#" +
  c
    .map((x) =>
      Math.round(Math.max(0, Math.min(255, x)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("");

// The colour a part of the way from `a` to `b` (p is 0 to 1).
export const mix = (a: string, b: string, p: number): string =>
  hex(rgb(a).map((x, i) => x + (rgb(b)[i] - x) * p));

// The relative luminance of a colour (WCAG).
export const lum = (h: string): number => {
  const [r, g, b] = rgb(h).map((x) =>
    x / 255 <= 0.04045 ? x / 255 / 12.92 : ((x / 255 + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

// The WCAG contrast ratio of two colours (1 to 21).
export const contrast = (a: string, b: string): number => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};

// The addon's rule for an imported skin (SkinFormat.Validate): a name of 1 to 30 characters without control characters,
// and a text that reads on its back (contrast 4.5 or more).
export const importable = (
  s: Pick<SkinFile, "name" | "text" | "back">,
): boolean => {
  const n = [...s.name.trim()].length;
  return (
    n >= 1 &&
    n <= 30 &&
    !/[\u0000-\u001f]/.test(s.name) &&
    contrast(s.text, s.back) >= 4.5
  );
};

// The player chooses four colours; the others are calculated from them.
export const build = (m: SkinFile): Skin => ({
  name: m.name,
  shape: m.shape,
  b: m.back,
  t: m.text,
  a: m.accent,
  p: mix(m.back, m.text, 0.05),
  p2: mix(m.back, m.text, 0.12),
  d: mix(m.text, m.back, 0.25),
  o:
    contrast(m.accent, "#101010") > contrast(m.accent, "#ffffff")
      ? "#101010"
      : "#ffffff",
  g: lum(m.back) > 0.3 ? "#176b3a" : "#6cd49a",
});

// The text of a skin, as the player copies it. The key order is part of the format.
export const code = (m: SkinFile): string =>
  JSON.stringify({
    format: "agio-skin",
    version: 1,
    name: m.name,
    shape: m.shape,
    back: m.back,
    text: m.text,
    accent: m.accent,
  });

export const fromSkin = (s: Skin): SkinFile => ({
  name: s.name,
  shape: s.shape,
  back: s.b.toLowerCase(),
  text: s.t.toLowerCase(),
  accent: s.a.toLowerCase(),
});

const HEX = /^#[0-9a-f]{6}$/i;
const SKIN_KEYS = "accent,back,format,name,shape,text,version";
const SKIN_MAX_BYTES = 400;

// The skin in a text, or null when it is not a valid one: exactly the seven fields, the format and version 1, a name
// string, a known shape, three colours written as "#rrggbb", a text that reads on its back, and at most 400 bytes.
export function readSkin(raw: string): SkinFile | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object") return null;
  const o = parsed as Record<string, unknown>;
  const name = o.name;
  if (
    Object.keys(o).sort().join() !== SKIN_KEYS ||
    o.format !== "agio-skin" ||
    o.version !== 1
  )
    return null;
  if (typeof name !== "string" || !isShape(o.shape)) return null;
  const back = o.back;
  const text = o.text;
  const accent = o.accent;
  if (
    typeof back !== "string" ||
    typeof text !== "string" ||
    typeof accent !== "string"
  )
    return null;
  if (!HEX.test(back) || !HEX.test(text) || !HEX.test(accent)) return null;
  if (new TextEncoder().encode(raw.trim()).length > SKIN_MAX_BYTES) return null;
  const s: SkinFile = {
    name: name.trim(),
    shape: o.shape,
    back: back.toLowerCase(),
    text: text.toLowerCase(),
    accent: accent.toLowerCase(),
  };
  return importable(s) ? s : null;
}

// The CSS custom properties of a skin: "--b:#...;--p:#...;...;--r:Npx".
export const vars = (s: Skin): string =>
  (["b", "p", "p2", "t", "d", "a", "o", "g"] as const)
    .map((k) => `--${k}:${s[k]}`)
    .join(";") + `;--r:${RADIUS[s.shape]}px`;

export const wrap = (h: number): number => ((h % 360) + 360) % 360;

export const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

// The hue, saturation and lightness of a colour. Greys keep `prev` as their hue.
export const toHsl = (c: string, prev = 0): Hsl => {
  const [r, g, b] = rgb(c).map((x) => x / 255);
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  const l = (mx + mn) / 2;
  const d = mx - mn;
  if (d < 1e-9) return { h: prev, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  const h =
    mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: wrap(h * 60), s, l };
};

export const toHex = ({ h, s, l }: Hsl): string => {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] =
    h < 60
      ? [c, x, 0]
      : h < 120
        ? [x, c, 0]
        : h < 180
          ? [0, c, x]
          : h < 240
            ? [0, x, c]
            : h < 300
              ? [x, 0, c]
              : [c, 0, x];
  return hex([(r + m) * 255, (g + m) * 255, (b + m) * 255]);
};
