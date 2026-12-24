// The colour picker of the skins page: the three colours of a skin kept as hue, saturation and lightness (a wheel with
// three dots, hex fields, a lightness slider and palettes), and the skin being edited ("skin" in the store). Together
// mode keeps the three colours readable; the hue of the greys is kept in "skinHues".
// Exports: Key, KEYS, isKey(v), keyName(k), PALETTES, mine(), setMine(s), saveMine(), ensure(), paintPicker(),
// applyColours(list), randomColours(), typeHex(k, v), setColMode(m), ColMode, selectKey(k), wheelDown(wheel, e, k),
// wheelMove(e) (boolean), wheelUp(e), dotStep(k, dh, ds), setLightness(v), saveSkin(), linkHot(k), colourPicker().
// The painted page is repainted here; the Agio mark in the header is the caller's (app/meta.ts paintMark).
import { $ } from "@/scripts/lib/dom";
import { L } from "@/scripts/lib/i18n";
import { store } from "@/scripts/lib/store";
import { build, clamp01, code, contrast, importable, lum, readSkin, toHex, toHsl, wrap, type Hsl, type SkinFile } from "./format";

export const KEYS = ["back", "text", "accent"] as const;
export type Key = (typeof KEYS)[number];
export type ColMode = "together" | "one";
type Colours = Record<Key, Hsl>;

/** Whether a value is one of the three colour keys. */
export function isKey(v: unknown): v is Key {
  return typeof v === "string" && (KEYS as readonly string[]).includes(v);
}

/** The name of a colour in the current language. */
export const keyName = (k: Key): string =>
  ({ back: L("Fondo", "Background"), text: L("Texto", "Text"), accent: L("Acento", "Accent") })[k];

// The palettes: [id, Spanish name, English name, [background, text, accent]].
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

// The skin being edited. It is read from the store on first use and checked as the addon checks an imported skin.
let skin: SkinFile | undefined;

/** The skin being edited. Its colours are the picker's; the caller changes it only through the functions below. */
export function mine(): SkinFile {
  if (skin === undefined) {
    const stored = store.get<SkinFile | null>("skin", null);
    skin = (stored && readSkin(code(stored))) || { ...DEFAULT_SKIN };
  }
  return skin;
}

/** Replaces the skin being edited (a copy from the list, an import) and keeps it. */
export function setMine(s: SkinFile): void {
  skin = s;
  saveMine();
}

/** Keeps the skin being edited after a change made in place (its name or its shape). */
export function saveMine(): void {
  store.set("skin", mine());
}

// The three colours as hsl, kept while the picker is open: a full turn of the wheel comes back to the same colours.
let col: Colours | null = null;
let hues: Partial<Record<Key, number>> | null = null;
let active: Key = "accent";
let colMode: ColMode = "together";
let wheelDrag: { id: number; wheel: HTMLElement } | null = null;

const rad = (d: number): number => (d * Math.PI) / 180;

// The hue of a colour that has none (a grey): the last one kept for it, else 0.
const savedHue = (k: Key): number => {
  hues ??= store.get<Partial<Record<Key, number>>>("skinHues", {});
  return hues[k] ?? 0;
};

// Takes the colours of the skin being edited (after a load, an import or an edit) and keeps the hue of greys.
// Calling it again changes nothing once the picker agrees with the skin.
export function ensure(): Colours {
  const m = mine();
  const pick = (k: Key): Hsl => {
    const cur = col?.[k];
    return cur && toHex(cur) === m[k] ? cur : toHsl(m[k], cur?.h ?? savedHue(k));
  };
  col = { back: pick("back"), text: pick("text"), accent: pick("accent") };
  sync(col);
  return col;
}

// Writes the colours of the picker into the skin being edited.
const sync = (c: Colours): void => {
  const m = mine();
  for (const k of KEYS) m[k] = toHex(c[k]);
};

const okPair = (): boolean => {
  const m = mine();
  return contrast(m.text, build(m).p2) >= 4.5 && contrast(m.accent, m.back) >= 3;
};

const nudge = (c: Colours, k: Key, d: number): void => {
  c[k].l = clamp01(c[k].l + d);
  mine()[k] = toHex(c[k]);
};

// Together mode: when a pair fails, the text (then the accent) moves away from the background; if that is not enough,
// the background moves the other way. Colours that already pass are not touched.
const enforce = (c: Colours): void => {
  if (okPair()) return;
  const m = mine();
  const dir = lum(m.back) > 0.3 ? -1 : 1;
  for (let i = 0; i < 100 && contrast(m.text, build(m).p2) < 4.5; i++) nudge(c, "text", dir * 0.01);
  for (let i = 0; i < 100 && contrast(m.accent, m.back) < 3; i++) nudge(c, "accent", dir * 0.01);
  for (let i = 0; i < 100 && !okPair(); i++) nudge(c, "back", -dir * 0.01);
};

// Moves the colour k to hue h and saturation s. Together: the other two turn by the same angle and their saturations
// scale by the same factor. keepHue: a pointer at the centre does not change the hue.
const moveTo = (c: Colours, k: Key, h: number, s: number, keepHue: boolean): void => {
  const a = c[k];
  const target = clamp01(s);
  const h2 = keepHue && target < 0.02 ? a.h : wrap(h);
  const together = colMode === "together";
  const dh = wrap(h2 - a.h + 180) - 180;
  const f = a.s > 0.02 ? target / a.s : null;
  if (together)
    for (const q of KEYS)
      if (q !== k) {
        c[q].h = wrap(c[q].h + dh);
        c[q].s = clamp01(f !== null ? c[q].s * f : c[q].s + (target - a.s));
      }
  a.h = h2;
  a.s = target;
  sync(c);
  if (together) enforce(c);
  sync(c);
};

// The position of a pointer on the wheel: the angle is the hue, the distance from the centre the saturation.
const pointToHs = (wheel: HTMLElement, e: MouseEvent): { h: number; s: number } => {
  const r = wheel.getBoundingClientRect();
  const x = e.clientX - (r.left + r.width / 2);
  const y = e.clientY - (r.top + r.height / 2);
  return { h: wrap((Math.atan2(x, -y) * 180) / Math.PI), s: clamp01(Math.hypot(x, y) / (r.width * 0.42)) };
};

// The place of a dot on the wheel, in percent of its box.
const dotAt = (c: Colours, k: Key): { x: number; y: number } => ({
  x: 50 + 42 * c[k].s * Math.sin(rad(c[k].h)),
  y: 50 - 42 * c[k].s * Math.cos(rad(c[k].h)),
});

/** Stores the colours of the picker (as the skin and as the hue of the greys). */
export function saveSkin(): void {
  const c = ensure();
  hues = { back: c.back.h, text: c.text.h, accent: c.accent.h };
  saveMine();
  store.set("skinHues", hues);
}

const PAINT_KEYS = ["b", "p", "p2", "t", "d", "a", "o", "g"] as const;

/** Repaints the wheel, the hex fields, the lightness and the sample window with CSS variables, without a full redraw. */
export function paintPicker(): void {
  const wheel = $<HTMLElement>("#wheel");
  if (!wheel) return;
  const c = ensure();
  const m = mine();
  const s = build(m);
  const win = $<HTMLElement>("#skinWnd .wnd");
  if (win) for (const k of PAINT_KEYS) win.style.setProperty(`--${k}`, s[k]);
  for (const k of KEYS) {
    const d = wheel.querySelector<HTMLElement>(`[data-dot="${k}"]`);
    if (!d) continue;
    const p = dotAt(c, k);
    d.style.left = `${p.x}%`;
    d.style.top = `${p.y}%`;
    d.style.background = m[k];
    d.style.color = contrast(m[k], "#111111") >= contrast(m[k], "#ffffff") ? "#111111" : "#ffffff";
    d.classList.toggle("on", k === active);
    d.setAttribute("aria-valuenow", String(Math.round(c[k].h)));
    d.setAttribute(
      "aria-valuetext",
      L(
        `Tono ${Math.round(c[k].h)}°, saturación ${Math.round(c[k].s * 100)} %`,
        `Hue ${Math.round(c[k].h)}°, saturation ${Math.round(c[k].s * 100)}%`,
      ),
    );
    const field = $<HTMLInputElement>(`[data-hex="${k}"]`);
    if (field && document.activeElement !== field) field.value = m[k];
  }
  // The three links of the wheel join the dots (the svg is 2.3 times the wheel's percent box).
  const pts = KEYS.map((k) => dotAt(c, k));
  const pairs: readonly (readonly [number, number])[] = [
    [0, 1],
    [1, 2],
    [2, 0],
  ];
  wheel.querySelectorAll("line").forEach((ln, i) => {
    const [a, b] = pairs[i];
    ln.setAttribute("x1", String(pts[a].x * 2.3));
    ln.setAttribute("y1", String(pts[a].y * 2.3));
    ln.setAttribute("x2", String(pts[b].x * 2.3));
    ln.setAttribute("y2", String(pts[b].y * 2.3));
  });
  const slider = $<HTMLInputElement>("#skL");
  const out = $("#skLv");
  const pct = Math.round(c[active].l * 100);
  if (slider && document.activeElement !== slider) slider.value = String(pct);
  if (out) out.textContent = `${pct} %`;
  document.querySelectorAll<HTMLElement>("[data-colmode]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.colmode === colMode)));
  const copyBtn = $<HTMLButtonElement>('[data-do="skcopy"]');
  if (copyBtn) copyBtn.disabled = !importable({ ...m, name: m.name.trim() || "Agio" });
  const good = okPair();
  const msg = $<HTMLElement>("#skOk");
  if (msg) {
    msg.className = good ? "good" : "bad";
    msg.textContent = good
      ? L("Se lee bien.", "Easy to read.")
      : L(
          "Cuesta leerla: separa más el fondo del texto o del acento.",
          "Hard to read: move the background away from the text or the accent.",
        );
  }
}

/** The hex field of a colour is highlighted while its dot is under the pointer or focused (null: none). */
export function linkHot(k: Key | null): void {
  document.querySelectorAll<HTMLElement>("[data-hexrow]").forEach((x) => x.classList.toggle("hot", x.dataset.hexrow === k));
}

/** Makes k the colour the slider and the keys change, and repaints when it changes. */
export function selectKey(k: Key): void {
  if (active === k) return;
  active = k;
  paintPicker();
}

/** Chooses how the three colours move together ("together") or one by one ("one"). */
export function setColMode(m: ColMode): void {
  colMode = m;
}

/** A press on the wheel: the dot k (when a dot was pressed) takes the pointer's hue and saturation. */
export function wheelDown(wheel: HTMLElement, e: PointerEvent, k: Key | null): void {
  if (k) active = k;
  const c = ensure();
  wheelDrag = { id: e.pointerId, wheel };
  try {
    wheel.setPointerCapture(e.pointerId);
  } catch {
    // A synthetic pointer cannot be captured; the drag still follows the page.
  }
  const p = pointToHs(wheel, e);
  moveTo(c, active, p.h, p.s, true);
  paintPicker();
}

/** A move during a wheel drag: only repaints; the colours are kept when the drag ends. Returns false when no drag runs. */
export function wheelMove(e: PointerEvent): boolean {
  if (!wheelDrag || e.pointerId !== wheelDrag.id) return false;
  const c = ensure();
  const p = pointToHs(wheelDrag.wheel, e);
  moveTo(c, active, p.h, p.s, true);
  paintPicker();
  return true;
}

/** The end of a wheel drag (pointer up or cancel): the colours are saved. */
export function wheelUp(e: PointerEvent): void {
  if (wheelDrag && e.pointerId === wheelDrag.id) {
    wheelDrag = null;
    saveSkin();
  }
}

/** The keys on a dot: left and right turn the hue, up and down change the saturation. */
export function dotStep(k: Key, dh: number, ds: number): void {
  const c = ensure();
  active = k;
  const a = c[k];
  moveTo(c, k, a.h + dh, clamp01(a.s + ds), false);
  saveSkin();
  paintPicker();
}

/** The lightness slider of the chosen colour, 0 to 100. */
export function setLightness(v: number): void {
  const c = ensure();
  c[active].l = v / 100;
  sync(c);
  if (colMode === "together") enforce(c);
  sync(c);
  paintPicker();
}

/** A colour typed as #rrggbb (the # is optional). An invalid value changes nothing and returns false. */
export function typeHex(k: Key, v: string): boolean {
  const m = /^#?([0-9a-f]{6})$/i.exec(v.trim());
  if (!m) return false;
  const c = ensure();
  c[k] = toHsl(`#${m[1].toLowerCase()}`, c[k].h);
  sync(c);
  saveSkin();
  return true;
}

/** Three random colours, made to read together. */
export function randomColours(): void {
  const c = ensure();
  const r = Math.random;
  const bl = 0.08 + r() * 0.87;
  c.back = { h: r() * 360, s: 0.1 + r() * 0.5, l: bl };
  c.text = { h: r() * 360, s: 0.05 + r() * 0.3, l: bl < 0.5 ? 0.92 : 0.12 };
  c.accent = { h: r() * 360, s: 0.5 + r() * 0.45, l: 0.35 + r() * 0.3 };
  sync(c);
  enforce(c);
  sync(c);
  saveSkin();
  paintPicker();
}

/** A palette: its three colours, background, text and accent, in that order. */
export function applyColours(list: readonly string[]): void {
  const c = ensure();
  KEYS.forEach((k, i) => {
    c[k] = toHsl(list[i], c[k].h);
  });
  sync(c);
  saveSkin();
  paintPicker();
}

/** The colour picker (HTML): the wheel with its dots, the hex fields, the modes, the lightness and the palettes. */
export function colourPicker(): string {
  return `<div class="pk">
          <div class="pk-top">
            <div class="wheel" id="wheel">
              <svg class="links" viewBox="0 0 230 230" aria-hidden="true"><line/><line/><line/></svg>
              ${KEYS.map((k) => `<div class="pin${k === "accent" ? " pin-accent" : ""}" data-dot="${k}" data-letter="${keyName(k)[0]}" role="slider" tabindex="0" aria-label="${keyName(k)}" aria-valuemin="0" aria-valuemax="360"></div>`).join("")}
            </div>
            <div class="pk-side">
              <div class="hexes">${KEYS.map((k) => `<label class="hx" data-hexrow="${k}">${keyName(k)}<input data-hex="${k}" maxlength="7" spellcheck="false" autocomplete="off"></label>`).join("")}</div>
            </div>
          </div>
          <div class="seg wide" role="group" aria-label="${L("Modo", "Mode")}"><button type="button" data-colmode="together" aria-pressed="true">${L("Juntos", "Together")}</button><button type="button" data-colmode="one" aria-pressed="false">${L("Uno a uno", "One by one")}</button></div>
          <label class="lum">${L("Claridad", "Lightness")}<input id="skL" type="range" min="0" max="100" step="1" aria-label="${L("Claridad del color elegido", "Lightness of the chosen colour")}"><output id="skLv"></output></label>
          <div class="pals" role="group" aria-label="${L("Paletas", "Palettes")}">${PALETTES.map(([id, es, en, cs]) => `<button type="button" class="pal" data-pal="${id}">${cs.map((c) => `<i data-css="background:${c}"></i>`).join("")}${L(es, en)}</button>`).join("")}<button type="button" class="pal" data-pal="random">${L("Al azar", "Random")}</button></div>
        </div>`;
}
