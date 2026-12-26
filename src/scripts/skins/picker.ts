// The skin editor state and colour logic: the skin being edited ("skin" in the store), curated 24-tone palettes per role,
// ready-made palettes, one step of Undo, contrast checking with lightness-only "Fix it", and popover open/close state.
// Exports: Key, KEYS, isKey, keyName, Swatch, SWATCHES, PALETTES, mine, setMine, saveMine, ensure,
// openKey, openPopover, closePopover, canUndo, pushUndo, undo, failingPairs, okPair, fixContrast,
// setColour, setLightness, typeHex, applyColours, randomColours, paintPicker, swatchIndex.
import { $ } from "@/scripts/lib/dom";
import { L } from "@/scripts/lib/i18n";
import { store } from "@/scripts/lib/store";
import { build, clamp01, code, contrast, importable, lum, readSkin, toHex, toHsl, type Hsl, type SkinFile } from "./format";

export const KEYS = ["back", "text", "accent"] as const;
export type Key = (typeof KEYS)[number];
type Colours = Record<Key, Hsl>;

export type Swatch = { readonly hex: string; readonly es: string; readonly en: string };

/** Whether a value is one of the three colour keys. */
export function isKey(v: unknown): v is Key {
  return typeof v === "string" && (KEYS as readonly string[]).includes(v);
}

/** The name of a colour role in the current language. */
export const keyName = (k: Key): string =>
  ({ back: L("Fondo", "Background"), text: L("Texto", "Text"), accent: L("Acento", "Accent") })[k];

// 24 curated tones per role: dark and light backgrounds, readable inks, and vivid balanced accents.
export const SWATCHES: Readonly<Record<Key, readonly Swatch[]>> = {
  back: [
    { hex: "#10141d", es: "Obsidiana", en: "Obsidian" },
    { hex: "#151515", es: "Carbón", en: "Charcoal" },
    { hex: "#1a1626", es: "Crepúsculo", en: "Twilight" },
    { hex: "#1c1917", es: "Expreso", en: "Espresso" },
    { hex: "#17202a", es: "Pizarra oscura", en: "Deep slate" },
    { hex: "#0b2a3c", es: "Azul abisal", en: "Abyssal blue" },
    { hex: "#14213d", es: "Azul medianoche", en: "Midnight blue" },
    { hex: "#1e1b4b", es: "Índigo oscuro", en: "Deep indigo" },
    { hex: "#241438", es: "Ciruela oscura", en: "Dark plum" },
    { hex: "#2b0f17", es: "Vino oscuro", en: "Dark wine" },
    { hex: "#2f1616", es: "Carmesí oscuro", en: "Dark crimson" },
    { hex: "#2a1d12", es: "Bronce oscuro", en: "Dark bronze" },
    { hex: "#1b2a1f", es: "Bosque oscuro", en: "Deep forest" },
    { hex: "#102a2a", es: "Verde azulado oscuro", en: "Deep teal" },
    { hex: "#1e2420", es: "Musgo oscuro", en: "Dark moss" },
    { hex: "#22202e", es: "Violeta apagado", en: "Muted violet" },
    { hex: "#f7f4ef", es: "Marfil cálido", en: "Warm ivory" },
    { hex: "#fbf3ec", es: "Melocotón suave", en: "Soft peach" },
    { hex: "#f2efe9", es: "Pergamino", en: "Parchment" },
    { hex: "#eef2f6", es: "Bruma fría", en: "Cool mist" },
    { hex: "#e9f3fa", es: "Hielo claro", en: "Pale ice" },
    { hex: "#f1edf8", es: "Lavanda suave", en: "Soft lavender" },
    { hex: "#edf5ee", es: "Salvia suave", en: "Soft sage" },
    { hex: "#f9eef1", es: "Rosa suave", en: "Soft rose" },
  ],
  text: [
    { hex: "#f8fafc", es: "Blanco nítido", en: "Crisp white" },
    { hex: "#f2f2f2", es: "Blanco suave", en: "Soft white" },
    { hex: "#f4f0fa", es: "Lavanda perla", en: "Pearl lavender" },
    { hex: "#e6f6ff", es: "Blanco hielo", en: "Ice white" },
    { hex: "#e8f0dc", es: "Verde bruma", en: "Mist green" },
    { hex: "#fbe9dc", es: "Crema cálida", en: "Warm cream" },
    { hex: "#f7e6e9", es: "Blanco rubor", en: "Blush white" },
    { hex: "#f3e8d2", es: "Crema antigua", en: "Aged cream" },
    { hex: "#d8dee9", es: "Gris escarcha", en: "Frost grey" },
    { hex: "#e5d4b7", es: "Arena suave", en: "Soft sand" },
    { hex: "#c7d2fe", es: "Índigo pálido", en: "Pale indigo" },
    { hex: "#b9e6d3", es: "Menta pálida", en: "Pale mint" },
    { hex: "#f6d6c9", es: "Coral pálido", en: "Pale coral" },
    { hex: "#d2c5e8", es: "Violeta pálido", en: "Pale violet" },
    { hex: "#111827", es: "Tinta negra", en: "Ink black" },
    { hex: "#1f1b18", es: "Sepia oscura", en: "Dark sepia" },
    { hex: "#14283a", es: "Marino oscuro", en: "Deep navy" },
    { hex: "#1e293b", es: "Tinta pizarra", en: "Slate ink" },
    { hex: "#2e2440", es: "Uva oscura", en: "Deep grape" },
    { hex: "#3a2f4a", es: "Tinta ciruela", en: "Plum ink" },
    { hex: "#3f1d28", es: "Tinta burdeos", en: "Burgundy ink" },
    { hex: "#1b3828", es: "Tinta bosque", en: "Forest ink" },
    { hex: "#134e4a", es: "Tinta verde azulado", en: "Teal ink" },
    { hex: "#3b2f24", es: "Tinta sombra", en: "Umber ink" },
  ],
  accent: [
    { hex: "#dca77f", es: "Cobre", en: "Copper" },
    { hex: "#f2a65a", es: "Ámbar", en: "Amber" },
    { hex: "#f0b43c", es: "Dorado", en: "Gold" },
    { hex: "#eab308", es: "Oro solar", en: "Sun gold" },
    { hex: "#ff8a4c", es: "Mandarina", en: "Tangerine" },
    { hex: "#f97316", es: "Naranja", en: "Orange" },
    { hex: "#ef6f6c", es: "Coral", en: "Coral" },
    { hex: "#e11d48", es: "Carmesí", en: "Crimson" },
    { hex: "#e07a8a", es: "Rosa empolvado", en: "Dusty rose" },
    { hex: "#c4628a", es: "Rosa baya", en: "Berry rose" },
    { hex: "#ff2e88", es: "Rosa intenso", en: "Hot pink" },
    { hex: "#d946ef", es: "Fucsia", en: "Fuchsia" },
    { hex: "#a855f7", es: "Violeta", en: "Violet" },
    { hex: "#8b5cf6", es: "Amatista", en: "Amethyst" },
    { hex: "#6366f1", es: "Índigo", en: "Indigo" },
    { hex: "#3b82f6", es: "Azul real", en: "Royal blue" },
    { hex: "#2a7fc1", es: "Azul acero", en: "Steel blue" },
    { hex: "#38bdf8", es: "Azul cielo", en: "Sky blue" },
    { hex: "#2ec4d6", es: "Cian", en: "Cyan" },
    { hex: "#14b8a6", es: "Verde azulado", en: "Teal" },
    { hex: "#10b981", es: "Esmeralda", en: "Emerald" },
    { hex: "#9bcf6a", es: "Verde hoja", en: "Leaf green" },
    { hex: "#84cc16", es: "Lima", en: "Lime" },
    { hex: "#bdbdbd", es: "Plata", en: "Silver" },
  ],
};

// Ready-made palettes: [id, Spanish name, English name, [background, text, accent]].
export const PALETTES: readonly (readonly [string, string, string, readonly string[]])[] = [
  ["pastel", "Pastel", "Pastel", ["#fbf3ec", "#3a2f4a", "#c4628a"]],
  ["wave", "Wave", "Wave", ["#0b2a3c", "#e6f6ff", "#2ec4d6"]],
  ["cyberpunk", "Cyberpunk", "Cyberpunk", ["#0d0221", "#f5f0ff", "#ff2e88"]],
  ["forest", "Bosque", "Forest", ["#1b2a1f", "#e8f0dc", "#9bcf6a"]],
  ["sunset", "Atardecer", "Sunset", ["#2a1830", "#fbe9dc", "#ff8a4c"]],
  ["ice", "Hielo", "Ice", ["#e9f3fa", "#14283a", "#2a7fc1"]],
  ["wine", "Vino", "Wine", ["#2b0f17", "#f7e6e9", "#e07a8a"]],
  ["mono", "Monocromo", "Monochrome", ["#151515", "#f2f2f2", "#bdbdbd"]],
];

const DEFAULT_SKIN: SkinFile = { name: "Mi skin", shape: "redondeada", back: "#1a1626", text: "#f4f0fa", accent: "#f2a65a" };

// The skin being edited. Read from the store on first use and validated like an imported skin.
let skin: SkinFile | undefined;
let col: Colours | null = null;
let undoSnapshot: SkinFile | null = null;
let activePopover: Key | null = null;

/** The skin being edited. */
export function mine(): SkinFile {
  if (skin === undefined) {
    const stored = store.get<SkinFile | null>("skin", null);
    skin = (stored && readSkin(code(stored))) || { ...DEFAULT_SKIN };
  }
  return skin;
}

/** Replaces the skin being edited and keeps it in the browser store. */
export function setMine(s: SkinFile): void {
  skin = { ...s };
  col = null;
  saveMine();
}

/** Saves the skin being edited after an in-place change (name or shape). */
export function saveMine(): void {
  store.set("skin", mine());
}

/** Ensures HSL state matches the current skin colours while keeping hue memory for greys. */
export function ensure(): Colours {
  const m = mine();
  const pick = (k: Key): Hsl => {
    const cur = col?.[k];
    return cur && toHex(cur) === m[k] ? cur : toHsl(m[k], cur?.h ?? 0);
  };
  col = { back: pick("back"), text: pick("text"), accent: pick("accent") };
  return col;
}

/** Currently open popover key, or null when closed. */
export function openKey(): Key | null {
  return activePopover;
}

/** Opens the popover for a colour role (closing any other). */
export function openPopover(k: Key): void {
  activePopover = k;
}

/** Closes the open popover. */
export function closePopover(): void {
  activePopover = null;
}

/** Whether there is a previous skin state available for Undo. */
export function canUndo(): boolean {
  return undoSnapshot !== null;
}

/** Saves a single-step Undo snapshot before applying an edit. */
export function pushUndo(): void {
  undoSnapshot = { ...mine() };
}

/** Restores the previous skin snapshot (one step). Returns false if nothing to undo. */
export function undo(): boolean {
  if (!undoSnapshot) return false;
  skin = { ...undoSnapshot };
  undoSnapshot = null;
  col = null;
  saveMine();
  return true;
}

/** Clears undo history (used in tests or after full reset). */
export function resetPickerState(): void {
  skin = undefined;
  col = null;
  undoSnapshot = null;
  activePopover = null;
}

/** Which contrast pairs currently fail readability rules. */
export function failingPairs(m: SkinFile = mine()): { text: boolean; accent: boolean } {
  const s = build(m);
  return {
    text: contrast(m.text, s.p2) < 4.5 || contrast(m.text, m.back) < 4.5,
    accent: contrast(m.accent, m.back) < 3,
  };
}

/** True when both text and accent are readable against the background. */
export function okPair(m: SkinFile = mine()): boolean {
  const f = failingPairs(m);
  return !f.text && !f.accent;
}

const syncHex = (c: Colours): void => {
  const m = mine();
  for (const k of KEYS) m[k] = toHex(c[k]);
};

// Adjusts only lightness of `k` in direction `dir` (-1 or +1) until predicate `done` passes or bounds hit.
const stepLightnessUntil = (c: Colours, k: Key, dir: number, done: () => boolean): void => {
  for (let i = 0; i < 100 && !done(); i++) {
    const next = clamp01(c[k].l + dir * 0.01);
    if (next === c[k].l) break;
    c[k].l = next;
    mine()[k] = toHex(c[k]);
  }
};

// Resolves failing pairs moving only lightness (hue and saturation are preserved).
const enforceLightness = (c: Colours): void => {
  const m = mine();
  const dir = lum(m.back) > 0.3 ? -1 : 1;
  if (failingPairs(m).text) stepLightnessUntil(c, "text", dir, () => !failingPairs(m).text);
  if (failingPairs(m).accent) stepLightnessUntil(c, "accent", dir, () => !failingPairs(m).accent);
  // If moving foregrounds alone hit 0/1, nudge background in the opposite direction until readable.
  if (!okPair(m)) stepLightnessUntil(c, "back", -dir, () => okPair(m));
  // If still failing on an edge-case hue, try the alternate direction for foregrounds.
  if (failingPairs(m).text) stepLightnessUntil(c, "text", -dir, () => !failingPairs(m).text);
  if (failingPairs(m).accent) stepLightnessUntil(c, "accent", -dir, () => !failingPairs(m).accent);
  syncHex(c);
};

/** Fixes failing contrast pairs by adjusting only lightness. Returns true if anything changed. */
export function fixContrast(): boolean {
  if (okPair()) return false;
  pushUndo();
  const c = ensure();
  enforceLightness(c);
  saveMine();
  paintPicker();
  return true;
}

/** Sets a colour directly from a valid `#rrggbb` hex value. */
export function setColour(k: Key, hex: string, recordUndo = true): boolean {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return false;
  const normalized = `#${match[1].toLowerCase()}`;
  if (mine()[k] === normalized) return true;
  if (recordUndo) pushUndo();
  const c = ensure();
  c[k] = toHsl(normalized, c[k].h);
  mine()[k] = normalized;
  saveMine();
  return true;
}

/** Updates only the lightness (0 to 100) of role `k`, preserving its hue and saturation. */
export function setLightness(k: Key, pct: number): void {
  const c = ensure();
  c[k].l = clamp01(pct / 100);
  mine()[k] = toHex(c[k]);
  saveMine();
  paintPicker();
}

/** Parses a typed hex value (with or without leading #). */
export function typeHex(k: Key, raw: string): boolean {
  return setColour(k, raw, true);
}

/** Applies a 3-colour palette [back, text, accent] and pushes Undo. */
export function applyColours(list: readonly string[]): void {
  pushUndo();
  const c = ensure();
  KEYS.forEach((k, i) => {
    const normalized = list[i].toLowerCase();
    c[k] = toHsl(normalized, c[k].h);
    mine()[k] = normalized;
  });
  saveMine();
  paintPicker();
}

/** Generates three random colours guaranteed to read well together. */
export function randomColours(): void {
  pushUndo();
  const c = ensure();
  const r = Math.random;
  const bl = 0.08 + r() * 0.87;
  c.back = { h: r() * 360, s: 0.1 + r() * 0.5, l: bl };
  c.text = { h: r() * 360, s: 0.05 + r() * 0.3, l: bl < 0.5 ? 0.92 : 0.12 };
  c.accent = { h: r() * 360, s: 0.5 + r() * 0.45, l: 0.35 + r() * 0.3 };
  syncHex(c);
  enforceLightness(c);
  saveMine();
  paintPicker();
}

/** Index of the swatch matching the current colour of role `k`, or -1. */
export function swatchIndex(k: Key): number {
  const target = mine()[k].toLowerCase();
  return SWATCHES[k].findIndex((s) => s.hex.toLowerCase() === target);
}

const PAINT_KEYS = ["b", "p", "p2", "t", "d", "a", "o", "g"] as const;

const contrastMessage = (f: { text: boolean; accent: boolean }): string => {
  if (!f.text && !f.accent) return L("Se lee bien ✓", "Easy to read ✓");
  if (f.text && f.accent)
    return L(
      "Cuesta leer el texto y el acento sobre el fondo.",
      "Text and accent are hard to read on the background.",
    );
  if (f.text)
    return L(
      "Cuesta leer el texto sobre el fondo.",
      "Text is hard to read on the background.",
    );
  return L(
    "Cuesta distinguir el acento sobre el fondo.",
    "Accent is hard to distinguish on the background.",
  );
};

/** Repaints the sample window, markers, open popover controls, reading message and buttons via CSS variables. */
export function paintPicker(): void {
  if (typeof document === "undefined") return;
  const win = $<HTMLElement>("#skinWnd .wnd");
  const m = mine();
  const c = ensure();
  const s = build(m);
  if (win) for (const k of PAINT_KEYS) win.style.setProperty(`--${k}`, s[k]);

  // Update the three window marker dots and expanded states.
  for (const k of KEYS) {
    const btn = $<HTMLButtonElement>(`[data-skmark="${k}"]`);
    if (btn) {
      btn.setAttribute("aria-expanded", String(activePopover === k));
      btn.classList.toggle("open", activePopover === k);
      const dot = btn.querySelector<HTMLElement>(".sk-dot");
      if (dot) dot.style.background = m[k];
    }
  }

  // Soft outline on window zones whose popover is open.
  document.querySelectorAll<HTMLElement>("[data-skzone]").forEach((el) => {
    el.classList.toggle("sk-active", el.dataset.skzone === activePopover);
  });

  // Update open popover contents in place without moving it.
  if (activePopover) {
    const k = activePopover;
    const popDot = $<HTMLElement>("#skPopDot");
    if (popDot) popDot.style.background = m[k];
    const slider = $<HTMLInputElement>("#skL");
    const out = $("#skLv");
    const pct = Math.round(c[k].l * 100);
    if (slider && document.activeElement !== slider) slider.value = String(pct);
    if (out) out.textContent = `${pct} %`;
    const hexField = $<HTMLInputElement>("#skHex");
    if (hexField && document.activeElement !== hexField) {
      hexField.value = m[k];
      hexField.removeAttribute("aria-invalid");
      hexField.classList.remove("bad");
    }
    const nativeField = $<HTMLInputElement>("#skNative");
    if (nativeField && document.activeElement !== nativeField) nativeField.value = m[k];
    const matched = swatchIndex(k);
    document.querySelectorAll<HTMLButtonElement>("#skPop [data-swatch]").forEach((b, i) => {
      const checked = i === matched;
      b.setAttribute("aria-checked", String(checked));
      b.tabIndex = matched >= 0 ? (checked ? 0 : -1) : i === 0 ? 0 : -1;
    });
  }

  // Reading message and Fix it button.
  const fails = failingPairs(m);
  const good = !fails.text && !fails.accent;
  const msg = $<HTMLElement>("#skOk");
  if (msg) {
    msg.className = good ? "good" : "bad";
    msg.textContent = contrastMessage(fails);
  }
  const fixBtn = $<HTMLButtonElement>("#skFix");
  if (fixBtn) fixBtn.hidden = good;

  // Copy & Undo states.
  const copyBtn = $<HTMLButtonElement>('[data-do="skcopy"]');
  if (copyBtn) copyBtn.disabled = !importable({ ...m, name: m.name.trim() || "Agio" });
  const undoBtn = $<HTMLButtonElement>('[data-do="skundo"]');
  if (undoBtn) undoBtn.disabled = !canUndo();
}
