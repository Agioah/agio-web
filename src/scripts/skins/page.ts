// The skins page: its markup (renderSkins), its listeners (initSkins) and the repaint of its colour picker after a draw.
// The page is the editor of the skin in mine(): the sample window, the name, the shape, the picker, the copy and the import
// of the skin text, and the collection of the addon's skins (copy, edit) with the filter by shape.
// Exports: renderSkins(), initSkins(), afterDrawSkins().
import { copy, $, esc, toast } from "@/scripts/lib/dom";
import { L } from "@/scripts/lib/i18n";
import { redraw } from "@/scripts/app/redraw";
import { paintMark } from "@/scripts/app/meta";
import { build, code, fromSkin, importable, isShape, RADIUS, readSkin, vars, type Shape, type Skin } from "./format";
import { ALL, isBuiltIn, isNavPos, menuRow, navPos, setNavPos, wnd } from "./window";
import {
  applyColours,
  colourPicker,
  dotStep,
  ensure,
  isKey,
  linkHot,
  mine,
  paintPicker,
  PALETTES,
  randomColours,
  saveMine,
  selectKey,
  setColMode,
  setLightness,
  setMine,
  typeHex,
  wheelDown,
  wheelMove,
  wheelUp,
} from "./picker";

const SHAPES = Object.keys(RADIUS) as Shape[];
type Filter = "all" | Shape;

// The shape filter of the collection. It starts on all the skins; the page keeps the choice while it is open.
let filter: Filter = "all";

const isFilter = (v: string | undefined): v is Filter => v === "all" || (v !== undefined && isShape(v));

const shapeName = (s: Shape): string =>
  ({ sobria: L("Sobria", "Sober"), recta: L("Recta", "Square"), redondeada: L("Redondeada", "Rounded") })[s];

const card = (x: Skin): string =>
  `<div data-css="${vars(x)}"><div class="mini" data-shape="${x.shape}" aria-hidden="true"><b><i class="lg">A</i>Agio</b><span><i></i><i></i><i></i></span><span><i></i><i class="g"></i><i class="a"></i></span></div><div class="row"><h3 data-css="margin-right:auto">${esc(x.name)}</h3>${isBuiltIn(x) ? `<span class="note">${L("Ya viene en Agio", "Comes with Agio")}</span>` : `<button type="button" data-copyskin="${x.id ?? ""}">${L("Copiar", "Copy")}</button>`}<button class="quiet" type="button" data-edit="${x.id ?? ""}">${L("Editar", "Edit")}</button></div></div>`;

/** The markup of the skins page. Calling it makes the colours of the picker agree with the skin being edited. */
export function renderSkins(): string {
  ensure();
  const m = mine();
  const s = build(m);
  const shown = ALL.filter((x) => importable(fromSkin(x))).filter((x) => filter === "all" || x.shape === filter);
  const inside = shown.filter((x) => isBuiltIn(x));
  const more = shown.filter((x) => !isBuiltIn(x));
  const filters: Filter[] = ["all", ...SHAPES];
  return `<section class="band tool"><div class="head"><div><h1>Skins</h1><p>${L("Elige tres colores y una forma. Copia el texto y pégalo en Configuración > Apariencia.", "Choose three colours and a shape. Copy the text and paste it in Settings > Appearance.")}</p></div></div>
        <div class="cols right"><div class="look"><div id="skinWnd">${wnd(s)}</div><div class="box">${menuRow()}</div></div><div class="box"><label for="skName">${L("Nombre", "Name")}<input id="skName" maxlength="30" value="${esc(m.name)}"></label>
          <div class="shapes" role="group" aria-label="${L("Forma", "Shape")}">${SHAPES.map((k) => `<button type="button" data-shape="${k}" aria-pressed="${k === m.shape}" data-css="${vars({ ...s, shape: k })}"><span class="mini" data-shape="${k}" aria-hidden="true"><b><i class="lg">A</i>Agio</b><span><i></i><i></i></span><span><i class="g"></i><i class="a"></i></span></span>${shapeName(k)}</button>`).join("")}</div>

          ${colourPicker()}
          <p id="skOk"></p>
          <button class="main" type="button" data-do="skcopy"${!importable({ ...m, name: m.name.trim() || "Agio" }) ? " disabled" : ""}>${L("Copiar para Agio", "Copy for Agio")}</button>
          <details><summary>${L("Importar una skin", "Import a skin")}</summary><label for="skText">${L("Pega su texto", "Paste its text")}<textarea id="skText" spellcheck="false"></textarea></label><p><button type="button" data-do="skimport" data-css="margin-top:10px">${L("Importar", "Import")}</button></p></details></div></div></section>
        <section class="band feat"><div class="head"><h2>${L("Colección de Agio", "The Agio collection")}</h2><div class="seg" role="group" aria-label="${L("Forma", "Shape")}">${filters.map((k) => `<button type="button" data-data-css="${k}" aria-pressed="${k === filter}" data-css="padding-inline:10px">${k === "all" ? L("Todas", "All") : shapeName(k)}</button>`).join("")}</div></div>
          <h3>${L("Vienen con el addon", "Included in the addon")}</h3><div class="gal">${inside.map(card).join("")}</div>
          <h3>${L("Para importar", "To import")}</h3><div class="gal">${more.map(card).join("")}</div></section>`;
}

/** After the page is drawn: the picker paints its wheel, fields and lightness. */
export function afterDrawSkins(): void {
  paintPicker();
}

// The click keys of the page: shape, nav, colmode, pal, style, copyskin, edit, skcopy, skimport.
function onClick(e: MouseEvent): void {
  const b = e.target instanceof Element ? e.target.closest("button") : null;
  if (!b) return;
  const d = b.dataset;
  if (d.shape && isShape(d.shape)) {
    mine().shape = d.shape;
    saveMine();
    redraw();
  } else if (d.nav && isNavPos(d.nav)) {
    setNavPos(d.nav);
    redraw();
    $<HTMLElement>(`[data-nav="${navPos()}"]`)?.focus();
  } else if (d.colmode) {
    setColMode(d.colmode === "one" ? "one" : "together");
    paintPicker();
  } else if (d.pal) {
    if (d.pal === "random") randomColours();
    else {
      const p = PALETTES.find((x) => x[0] === d.pal);
      if (p) applyColours(p[3]);
    }
    paintMark();
  } else if (d.style && isFilter(d.style)) {
    filter = d.style;
    const y = window.scrollY;
    redraw();
    window.scrollTo(0, y);
  } else if (d.copyskin) {
    const s = ALL.find((x) => x.id === d.copyskin);
    if (s) void copy(code(fromSkin(s)), L(`«${s.name}» copiada. Pégala en Agio.`, `“${s.name}” copied. Paste it into Agio.`));
  } else if (d.edit) {
    const s = ALL.find((x) => x.id === d.edit);
    if (!s) return;
    setMine(fromSkin(s));
    redraw();
    window.scrollTo(0, 0);
  } else if (d.do === "skcopy") {
    const m = mine();
    void copy(code({ ...m, name: m.name.trim() || "Agio" }), L("Skin copiada. Pégala en Agio.", "Skin copied. Paste it into Agio."));
  } else if (d.do === "skimport") {
    const s = readSkin($<HTMLTextAreaElement>("#skText")?.value ?? "");
    if (!s) {
      toast(L("Ese texto no es una skin de Agio.", "That text is not an Agio skin."));
      return;
    }
    setMine(s);
    redraw();
    toast(L("Skin importada.", "Skin imported."));
  }
}

// A hex field that is left shows the colour the skin keeps, and loses its "invalid" mark (the original change listener).
function onChange(e: Event): void {
  const t = e.target;
  if (!(t instanceof HTMLInputElement) || !isKey(t.dataset.hex)) return;
  t.value = mine()[t.dataset.hex];
  t.removeAttribute("aria-invalid");
  t.classList.remove("bad");
}

// The inputs: the name, the lightness slider and the hex fields.
function onInput(e: Event): void {
  const t = e.target;
  if (!(t instanceof HTMLInputElement)) return;
  if (t.id === "skName") {
    mine().name = t.value;
    saveMine();
  } else if (t.id === "skL") {
    setLightness(Number(t.value));
    paintMark();
  } else if (isKey(t.dataset.hex)) {
    if (typeHex(t.dataset.hex, t.value)) {
      t.removeAttribute("aria-invalid");
      t.classList.remove("bad");
      paintPicker();
      paintMark();
    } else {
      t.setAttribute("aria-invalid", "true");
      t.classList.add("bad");
    }
  }
}

// A press on the wheel starts a drag; a press on a dot also chooses that colour.
function onWheelDown(e: PointerEvent): void {
  if (!(e.target instanceof Element)) return;
  const wheel = e.target.closest<HTMLElement>("#wheel");
  if (!wheel || e.button !== 0) return;
  const dot = e.target.closest<HTMLElement>("[data-dot]");
  const v = dot?.dataset.dot;
  if (dot) dot.focus({ preventScroll: true });
  wheelDown(wheel, e, isKey(v) ? v : null);
  paintMark();
}

function onWheelMove(e: PointerEvent): void {
  if (wheelMove(e)) paintMark();
}

// The arrow keys on a dot: left and right turn the hue, up and down change the saturation.
const KEY_STEP: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-5, 0],
  ArrowRight: [5, 0],
  ArrowUp: [0, 0.03],
  ArrowDown: [0, -0.03],
};

function onDotKey(e: KeyboardEvent): void {
  if (!(e.target instanceof Element)) return;
  const dot = e.target.closest<HTMLElement>("[data-dot]");
  const step = KEY_STEP[e.key];
  const v = dot?.dataset.dot;
  if (!dot || !step || !isKey(v)) return;
  e.preventDefault();
  dotStep(v, step[0], step[1]);
  paintMark();
}

// Focus on a dot or a hex field makes its colour the chosen one and lights its hex row.
function onFocusIn(e: FocusEvent): void {
  if (!(e.target instanceof Element)) return;
  const dot = e.target.closest<HTMLElement>("[data-dot]");
  const field = e.target.closest<HTMLElement>("[data-hex]");
  const key = dot ? dot.dataset.dot : field?.dataset.hex;
  if (!dot && !field) return;
  if (isKey(key)) {
    selectKey(key);
    linkHot(key);
  }
}

function onFocusOut(e: FocusEvent): void {
  if (e.target instanceof Element && e.target.closest("[data-dot], [data-hex]")) linkHot(null);
}

function onPointerOver(e: PointerEvent): void {
  const dot = e.target instanceof Element ? e.target.closest<HTMLElement>("[data-dot]") : null;
  const v = dot?.dataset.dot;
  linkHot(isKey(v) ? v : null);
}

/** Registers the listeners of the skins page. Each one handles only its own keys; they run once, at start-up. */
export function initSkins(): void {
  document.addEventListener("click", onClick);
  document.addEventListener("input", onInput);
  document.addEventListener("change", onChange);
  document.addEventListener("pointerdown", onWheelDown);
  document.addEventListener("pointermove", onWheelMove);
  document.addEventListener("pointerup", wheelUp);
  document.addEventListener("pointercancel", wheelUp);
  document.addEventListener("keydown", onDotKey);
  document.addEventListener("focusin", onFocusIn);
  document.addEventListener("focusout", onFocusOut);
  document.addEventListener("pointerover", onPointerOver);
}
