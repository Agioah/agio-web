// The skins page: its markup (renderSkins), its listeners (initSkins) and the repaint of its colour picker after a draw.
// The page is the editor of the skin in mine(): the sample window, the name, the shape, the picker, the copy and the import
// of the skin text, and the collection of Agio's skins (copy, edit) with search, shape, origin and tone filters.
// Exports: renderSkins(), initSkins(), afterDrawSkins().
import { copy, $, esc, toast } from "@/scripts/lib/dom";
import { L, nameIn } from "@/scripts/lib/i18n";
import { money } from "@/scripts/lib/money";
import { ITEMS } from "@/data/sample";
import { redraw } from "@/scripts/app/redraw";
import { paintMark } from "@/scripts/app/meta";
import { hydrate } from "@/scripts/home/extras";
import { build, code, fromSkin, importable, isShape, readSkin, vars, type Skin, type SkinFile, type Shape } from "./format";
import { ALL, isNavPos, menuRow, minOf, navIcon, navPos, setNavPos, wnd, type NavIcon } from "./window";
import {
  countOptions,
  DEFAULT_FILTER,
  filterSkins,
  isFiltered,
  isOriginFilter,
  isShapeFilter,
  isToneFilter,
  ORIGINS,
  readFilterFromSearch,
  SHAPES,
  skinDisplayName,
  skinOrigin,
  TONE_SWATCH,
  TONES,
  writeFilterToSearch,
  type FilterState,
  type Origin,
  type OriginFilter,
  type ShapeFilter,
  type Tone,
  type ToneFilter,
} from "./catalog";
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

// The collection's active filter state (synced with URL query when in the browser).
let filter: FilterState = { ...DEFAULT_FILTER };
let filterLoaded = false;

// Mobile pagination: show 8 cards initially on small screens, expanding on "Show more".
const MOBILE_PAGE = 8;
let visibleLimit = MOBILE_PAGE;
const isMobile = (): boolean =>
  typeof matchMedia === "function" && matchMedia("(max-width: 640px)").matches;

// When a player clicks Edit on a card, their own previous skin is kept here so they can return in one click.
let previousSkin: SkinFile | null = null;
let loadedName: string | null = null;

function ensureFilter(): FilterState {
  if (!filterLoaded && typeof location !== "undefined") {
    filter = readFilterFromSearch(location.search);
    filterLoaded = true;
  }
  return filter;
}

function syncUrl(): void {
  if (typeof history === "undefined" || typeof location === "undefined") return;
  const next = writeFilterToSearch(filter, location.search);
  const url = `${location.pathname}${next}${location.hash}`;
  history.replaceState(history.state, "", url);
}

const shapeName = (s: Shape): string =>
  ({ sobria: L("Sobria", "Sober"), recta: L("Recta", "Square"), redondeada: L("Redondeada", "Rounded") })[s];

const originName = (o: Origin): string =>
  ({
    builtin: L("Incluida en Agio", "Included in Agio"),
    agio: L("Propia de Agio", "Agio’s own"),
    editor: L("Tema de editor", "Editor theme"),
  })[o];

const originFilterLabel = (o: OriginFilter): string =>
  o === "all"
    ? L("Todas", "All")
    : ({
        builtin: L("Incluidas en Agio", "Included in Agio"),
        agio: L("Propias para importar", "Agio’s own to import"),
        editor: L("Temas de editor", "Editor themes"),
      })[o];

const toneName = (t: Tone): string =>
  ({
    copper: L("Cobre", "Copper"),
    gold: L("Dorado", "Gold"),
    teal: L("Verde azulado", "Teal"),
    blue: L("Azul", "Blue"),
    purple: L("Violeta", "Purple"),
    rose: L("Rosa", "Rose"),
  })[t];

const importableSkins = (): Skin[] => ALL.filter((x) => importable(fromSkin(x)));

const MINI_ICONS: readonly NavIcon[] = ["cart", "tag", "target", "gavel"];
const MINI_ITEM_INDICES: readonly number[] = [0, 2, 5];

// A faithful miniature of the real Agio window: title bar with mark and name, icon sidebar, sparkline chart,
// and three real sample item rows with formatted prices and Buy buttons. Decorative for screen readers.
const miniWindow = (x: Skin): string => {
  const nav = MINI_ICONS.map((ic, i) => `<i${i ? "" : ' class="on"'}>${navIcon(ic)}</i>`).join("");
  const rows = MINI_ITEM_INDICES.map(
    (idx, i) =>
      `<div class="cw-row${i ? "" : " on"}">` +
      `<span class="cw-it">${esc(nameIn(ITEMS[idx]))}</span>` +
      `<span class="cw-pr">${money(minOf(ITEMS[idx]))}</span>` +
      `<span class="cw-bt">${L("Comprar", "Buy")}</span>` +
      `</div>`,
  ).join("");
  return (
    `<div class="mini card-win" data-shape="${x.shape}" aria-hidden="true">` +
    `<b><i class="lg">A</i>Agio</b>` +
    `<div class="cw-body">` +
    `<span class="cw-nav">${nav}</span>` +
    `<div class="cw-main">` +
    `<svg class="cw-chart" viewBox="0 0 120 26" preserveAspectRatio="none"><path d="M0 15 L20 12 L40 16 L60 9 L80 12 L100 6 L120 10 V26 H0 Z" fill="var(--a)" opacity=".14"/><path d="M0 15 L20 12 L40 16 L60 9 L80 12 L100 6 L120 10" fill="none" stroke="var(--a)" stroke-width="1.6"/><path d="M0 21 L24 19 L48 22 L72 17 L96 20 L120 16" fill="none" stroke="var(--g)" stroke-width="1.4"/></svg>` +
    rows +
    `</div></div></div>`
  );
};

const card = (x: Skin): string => {
  const name = skinDisplayName(x);
  const origin = skinOrigin(x);
  const id = x.id ?? "";
  const sub = origin === "builtin" ? shapeName(x.shape) : `${shapeName(x.shape)} · ${originName(origin)}`;
  return (
    `<article class="gal-card" tabindex="-1" data-css="${vars(x)}">` +
    miniWindow(x) +
    `<div class="gal-meta">` +
    `<div class="gal-title"><h3>${esc(name)}</h3>${origin === "builtin" ? `<span class="sk-tag">${L("Incluida", "Included")}</span>` : ""}</div>` +
    `<p class="note gal-sub">${sub}</p>` +
    `<div class="sk-swatches" aria-hidden="true">` +
    `<i data-css="background:${x.b}"></i>` +
    `<i data-css="background:${x.t}"></i>` +
    `<i data-css="background:${x.a}"></i>` +
    `</div></div>` +
    `<div class="gal-acts">` +
    `<button type="button" data-copyskin="${id}">${L("Copiar", "Copy")}</button>` +
    `<button class="quiet" type="button" data-edit="${id}">${L("Editar", "Edit")}</button>` +
    `</div></article>`
  );
};

const countText = (shown: number, total: number): string =>
  L(`Mostrando ${shown} de ${total} skins`, `Showing ${shown} of ${total} skins`);

function renderCollectionBody(list: readonly Skin[], f: FilterState): string {
  const shown = filterSkins(list, f);
  if (!shown.length) {
    return (
      `<div class="sk-empty" role="status">` +
      `<p>${L("No hay skins que coincidan con esos filtros.", "No skins match those filters.")}</p>` +
      `<button type="button" data-do="skclear">${L("Limpiar filtros", "Clear filters")}</button>` +
      `</div>`
    );
  }
  const mobile = isMobile();
  const visible = mobile ? shown.slice(0, visibleLimit) : shown;
  const remaining = shown.length - visible.length;
  const more =
    remaining > 0
      ? `<div class="sk-more-wrap"><button type="button" class="sk-more" data-do="skmore">${L(`Mostrar más (${remaining})`, `Show more (${remaining})`)}</button></div>`
      : "";
  return `<div class="gal">${visible.map(card).join("")}</div>${more}`;
}

function renderFilterBar(list: readonly Skin[], f: FilterState): string {
  const counts = countOptions(list, f);
  const shownCount = filterSkins(list, f).length;
  const shapes: ShapeFilter[] = ["all", ...SHAPES];
  const origins: OriginFilter[] = ["all", ...ORIGINS];
  const tones: ToneFilter[] = ["all", ...TONES];
  const clearHidden = isFiltered(f) ? "" : " hidden";

  return `<div class="sk-filters" role="region" aria-label="${L("Filtrar colección", "Filter collection")}">` +
    `<div class="sk-fbar-top">` +
    `<label class="sk-search" for="skSearch"><span class="sr-only">${L("Buscar por nombre", "Search by name")}</span><input id="skSearch" type="search" value="${esc(f.q)}" placeholder="${esc(L("Buscar por nombre…", "Search by name…"))}" autocomplete="off" spellcheck="false"></label>` +
    `<p id="skCount" class="note sk-count" aria-live="polite">${countText(shownCount, list.length)}</p>` +
    `<button id="skClear" class="quiet sk-clear" type="button" data-do="skclear"${clearHidden}>${L("Limpiar filtros", "Clear filters")}</button>` +
    `</div>` +
    `<div class="sk-fbar-groups">` +
    `<div class="sk-fgroup"><span class="note">${L("Forma", "Shape")}</span><div class="seg sk-seg" role="group" aria-label="${L("Forma", "Shape")}">${shapes.map((k) => `<button type="button" data-fshape="${k}" aria-pressed="${k === f.shape}">${k === "all" ? L("Todas", "All") : shapeName(k)} <span class="cnt">${counts.shape[k]}</span></button>`).join("")}</div></div>` +
    `<div class="sk-fgroup"><span class="note">${L("Origen", "Origin")}</span><div class="seg sk-seg" role="group" aria-label="${L("Origen", "Origin")}">${origins.map((k) => `<button type="button" data-forigin="${k}" aria-pressed="${k === f.origin}">${originFilterLabel(k)} <span class="cnt">${counts.origin[k]}</span></button>`).join("")}</div></div>` +
    `<div class="sk-fgroup"><span class="note">${L("Tono", "Tone")}</span><div class="sk-tones" role="group" aria-label="${L("Tono", "Tone")}">${tones.map((k) => `<button type="button" class="sk-tone" data-ftone="${k}" aria-pressed="${k === f.tone}" title="${esc(k === "all" ? L("Todos", "All") : toneName(k))}">${k === "all" ? L("Todos", "All") : `<i data-css="background:${TONE_SWATCH[k]}" aria-hidden="true"></i><span class="sr-only">${toneName(k)}</span>`} <span class="cnt">${counts.tone[k]}</span></button>`).join("")}</div></div>` +
    `</div></div>`;
}

// Updates only the collection, the counter, the filter button states/counts and the Clear button without redrawing the page.
function updateCollection(): void {
  const list = importableSkins();
  const f = ensureFilter();
  const counts = countOptions(list, f);
  const shown = filterSkins(list, f);

  const wrap = $("#skGalWrap");
  if (wrap) {
    wrap.innerHTML = renderCollectionBody(list, f);
    hydrate(wrap);
  }
  const countEl = $("#skCount");
  if (countEl) countEl.textContent = countText(shown.length, list.length);

  const clearBtn = $<HTMLButtonElement>("#skClear");
  if (clearBtn) clearBtn.hidden = !isFiltered(f);

  document.querySelectorAll<HTMLButtonElement>("[data-fshape]").forEach((b) => {
    const k = b.dataset.fshape;
    if (!isShapeFilter(k)) return;
    b.setAttribute("aria-pressed", String(k === f.shape));
    const cnt = b.querySelector(".cnt");
    if (cnt) cnt.textContent = String(counts.shape[k]);
  });
  document.querySelectorAll<HTMLButtonElement>("[data-forigin]").forEach((b) => {
    const k = b.dataset.forigin;
    if (!isOriginFilter(k)) return;
    b.setAttribute("aria-pressed", String(k === f.origin));
    const cnt = b.querySelector(".cnt");
    if (cnt) cnt.textContent = String(counts.origin[k]);
  });
  document.querySelectorAll<HTMLButtonElement>("[data-ftone]").forEach((b) => {
    const k = b.dataset.ftone;
    if (!isToneFilter(k)) return;
    b.setAttribute("aria-pressed", String(k === f.tone));
    const cnt = b.querySelector(".cnt");
    if (cnt) cnt.textContent = String(counts.tone[k]);
  });
  syncUrl();
}

function restoreBanner(): string {
  if (!previousSkin || !loadedName) return "";
  const prev = previousSkin.name.trim() || L("Mi skin", "My skin");
  return `<div class="sk-restore" role="status">` +
    `<span>${L(`Editando «${esc(loadedName)}»`, `Editing “${esc(loadedName)}”`)}</span>` +
    `<button class="quiet" type="button" data-do="skrestore">${L(`Volver a «${esc(prev)}»`, `Back to “${esc(prev)}”`)}</button>` +
    `</div>`;
}

/** The markup of the skins page. Calling it makes the colours of the picker agree with the skin being edited. */
export function renderSkins(): string {
  ensure();
  const m = mine();
  const s = build(m);
  const list = importableSkins();
  const f = ensureFilter();
  return `<section class="band tool"><div class="head"><div><h1>Skins</h1><p>${L("Elige tres colores y una forma. Copia el texto y pégalo en Configuración > Apariencia.", "Choose three colours and a shape. Copy the text and paste it in Settings > Appearance.")}</p></div></div>
        <div class="cols right"><div class="look"><div id="skinWnd">${wnd(s)}</div><div class="box">${menuRow()}</div></div><div class="box">${restoreBanner()}<label for="skName">${L("Nombre", "Name")}<input id="skName" maxlength="30" value="${esc(m.name)}"></label>
          <div class="shapes" role="group" aria-label="${L("Forma", "Shape")}">${SHAPES.map((k) => `<button type="button" data-shape="${k}" aria-pressed="${k === m.shape}" data-css="${vars({ ...s, shape: k })}"><span class="mini" data-shape="${k}" aria-hidden="true"><b><i class="lg">A</i>Agio</b><span><i></i><i></i></span><span><i class="g"></i><i class="a"></i></span></span>${shapeName(k)}</button>`).join("")}</div>

          ${colourPicker()}
          <p id="skOk"></p>
          <button class="main" type="button" data-do="skcopy"${!importable({ ...m, name: m.name.trim() || "Agio" }) ? " disabled" : ""}>${L("Copiar para Agio", "Copy for Agio")}</button>
          <details><summary>${L("Importar una skin", "Import a skin")}</summary><label for="skText">${L("Pega su texto", "Paste its text")}<textarea id="skText" spellcheck="false"></textarea></label><p><button type="button" data-do="skimport" data-css="margin-top:10px">${L("Importar", "Import")}</button></p></details></div></div></section>
        <section class="band feat"><div class="head"><h2>${L("Colección de Agio", "The Agio collection")}</h2></div>
          ${renderFilterBar(list, f)}
          <div id="skGalWrap">${renderCollectionBody(list, f)}</div>
          <p class="note gal-credit">${L("Las skins marcadas como «Tema de editor» usan los colores de esos temas; sus nombres pertenecen a sus autores y Agio no está afiliado a ellos.", "Skins marked as “Editor theme” use the colours of those themes; their names belong to their authors and Agio is not affiliated with them.")}</p></section>`;
}

/** After the page is drawn: the picker paints its wheel, fields and lightness. */
export function afterDrawSkins(): void {
  paintPicker();
  // Ensure the URL reflects any valid query state read at load.
  if (filterLoaded && typeof location !== "undefined" && location.pathname.includes("skin")) {
    const searchInput = $<HTMLInputElement>("#skSearch");
    if (searchInput && searchInput.value !== filter.q) searchInput.value = filter.q;
  }
}

// The click keys of the page.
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
  } else if (d.fshape && isShapeFilter(d.fshape)) {
    ensureFilter().shape = d.fshape;
    visibleLimit = MOBILE_PAGE;
    updateCollection();
  } else if (d.forigin && isOriginFilter(d.forigin)) {
    ensureFilter().origin = d.forigin;
    visibleLimit = MOBILE_PAGE;
    updateCollection();
  } else if (d.ftone && isToneFilter(d.ftone)) {
    ensureFilter().tone = d.ftone;
    visibleLimit = MOBILE_PAGE;
    updateCollection();
  } else if (d.do === "skmore") {
    const firstNew = visibleLimit;
    visibleLimit += MOBILE_PAGE;
    updateCollection();
    const cards = document.querySelectorAll<HTMLElement>("#skGalWrap .gal-card");
    cards[firstNew]?.focus();
  } else if (d.do === "skclear") {
    filter = { ...DEFAULT_FILTER };
    filterLoaded = true;
    visibleLimit = MOBILE_PAGE;
    const input = $<HTMLInputElement>("#skSearch");
    if (input) input.value = "";
    updateCollection();
    input?.focus({ preventScroll: true });
  } else if (d.copyskin) {
    const s = ALL.find((x) => x.id === d.copyskin);
    if (!s) return;
    const name = skinDisplayName(s);
    const file: SkinFile = { ...fromSkin(s), name };
    void copy(code(file), L(`«${name}» copiada. Pégala en Agio.`, `“${name}” copied. Paste it into Agio.`));
  } else if (d.edit) {
    const s = ALL.find((x) => x.id === d.edit);
    if (!s) return;
    const name = skinDisplayName(s);
    if (!previousSkin) previousSkin = { ...mine() };
    loadedName = name;
    setMine({ ...fromSkin(s), name });
    redraw();
    window.scrollTo({ top: 0, behavior: "auto" });
  } else if (d.do === "skrestore") {
    if (!previousSkin) return;
    setMine(previousSkin);
    previousSkin = null;
    loadedName = null;
    redraw();
    toast(L("Volviste a tu skin.", "Back to your skin."));
  } else if (d.do === "skcopy") {
    const m = mine();
    void copy(code({ ...m, name: m.name.trim() || "Agio" }), L("Skin copiada. Pégala en Agio.", "Skin copied. Paste it into Agio."));
  } else if (d.do === "skimport") {
    const s = readSkin($<HTMLTextAreaElement>("#skText")?.value ?? "");
    if (!s) {
      toast(L("Ese texto no es una skin de Agio.", "That text is not an Agio skin."));
      return;
    }
    previousSkin = null;
    loadedName = null;
    setMine(s);
    redraw();
    toast(L("Skin importada.", "Skin imported."));
  }
}

// A hex field that is left shows the colour the skin keeps, and loses its "invalid" mark.
function onChange(e: Event): void {
  const t = e.target;
  if (!(t instanceof HTMLInputElement) || !isKey(t.dataset.hex)) return;
  t.value = mine()[t.dataset.hex];
  t.removeAttribute("aria-invalid");
  t.classList.remove("bad");
}

// The inputs: the search box, the name, the lightness slider and the hex fields.
function onInput(e: Event): void {
  const t = e.target;
  if (!(t instanceof HTMLInputElement)) return;
  if (t.id === "skSearch") {
    ensureFilter().q = t.value;
    visibleLimit = MOBILE_PAGE;
    updateCollection();
  } else if (t.id === "skName") {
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
  if (typeof matchMedia === "function") {
    matchMedia("(max-width: 640px)").addEventListener("change", () => {
      if ($("#skGalWrap")) updateCollection();
    });
  }
}
