// The skins page: its markup (renderSkins), its listeners (initSkins) and the repaint of the in-window skin editor after a draw.
// One full-width editor panel puts the editable name, shapes, live sample window with three colour markers and an anchored
// popover (or bottom sheet on phones), ready palettes ("Start from"), reading check with "Fix it", compact menu choice,
// Undo, Random, inline Import and Copy for Agio. The collection below keeps its search, shape, origin and tone filters.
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
  canUndo,
  closePopover,
  ensure,
  fixContrast,
  isKey,
  keyName,
  KEYS,
  mine,
  openKey,
  openPopover,
  paintPicker,
  PALETTES,
  pushUndo,
  randomColours,
  saveMine,
  setColour,
  setLightness,
  setMine,
  SWATCHES,
  swatchIndex,
  typeHex,
  undo,
  type Key,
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

// Whether the inline Import panel inside the bottom bar is open.
let importOpen = false;

// Tracks whether an undo snapshot has already been pushed for the current slider drag.
let sliderSnapTaken = false;

// Element to return focus to when closing the popover.
let returnFocusKey: Key | null = null;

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

const PENCIL_ICON =
  '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>';

const CLOSE_ICON =
  '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';

const UNDO_ICON =
  '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14 4 9l5-5"/><path d="M4 9h10a5 5 0 0 1 0 10h-2"/></svg>';

// Popover content rendered for the currently open colour role.
function renderPopoverInner(k: Key): string {
  const m = mine();
  const c = ensure();
  const pct = Math.round(c[k].l * 100);
  const matched = swatchIndex(k);
  const swatches = SWATCHES[k]
    .map((sw, i) => {
      const name = L(sw.es, sw.en);
      const checked = i === matched;
      const tab = matched >= 0 ? (checked ? 0 : -1) : i === 0 ? 0 : -1;
      return `<button type="button" class="sk-sw" role="radio" aria-checked="${checked}" tabindex="${tab}" data-swatch="${sw.hex}" aria-label="${esc(name)}" title="${esc(name)}" data-css="background:${sw.hex}"></button>`;
    })
    .join("");
  return (
    `<div class="sk-pop-head">` +
    `<span class="sk-pop-title"><i id="skPopDot" class="sk-dot" data-css="background:${m[k]}" aria-hidden="true"></i><span id="skPopTitle">${keyName(k)}</span></span>` +
    `<button type="button" class="quiet sk-pop-close" data-do="skpopclose" aria-label="${L("Cerrar", "Close")}">${CLOSE_ICON}</button>` +
    `</div>` +
    `<div class="sk-sw-grid" role="radiogroup" aria-label="${esc(L(`Tonos para ${keyName(k)}`, `Tones for ${keyName(k)}`))}">${swatches}</div>` +
    `<div class="sk-lum">` +
    `<span class="sk-lum-end" aria-hidden="true">${L("osc", "dark")}</span>` +
    `<input id="skL" type="range" min="0" max="100" step="1" value="${pct}" aria-label="${esc(L(`Claridad de ${keyName(k)}`, `Lightness of ${keyName(k)}`))}">` +
    `<span class="sk-lum-end" aria-hidden="true">${L("claro", "light")}</span>` +
    `<output id="skLv">${pct} %</output>` +
    `</div>` +
    `<div class="sk-pop-row">` +
    `<label class="sk-hex-lbl" for="skHex"><span class="sr-only">${L("Código hexadecimal", "Hex code")}</span><input id="skHex" maxlength="7" value="${esc(m[k])}" spellcheck="false" autocomplete="off" placeholder="#000000"></label>` +
    `<label class="sk-native" for="skNative"><span>${L("Otro color", "Other colour")}</span><input id="skNative" type="color" value="${esc(m[k])}"></label>` +
    `</div>`
  );
}

/** The markup of the skins page. */
export function renderSkins(): string {
  ensure();
  const m = mine();
  const s = build(m);
  const list = importableSkins();
  const f = ensureFilter();
  const open = openKey();
  const markers = KEYS.map(
    (k) =>
      `<button type="button" class="sk-mark${open === k ? " open" : ""}" data-skmark="${k}" aria-expanded="${open === k}" aria-controls="skPop">` +
      `<i class="sk-dot" data-css="background:${m[k]}" aria-hidden="true"></i>` +
      `<span>${keyName(k)}</span>` +
      `</button>`,
  ).join("");
  const palChips = PALETTES.map(
    ([id, es, en, cs]) =>
      `<button type="button" class="sk-pal" data-pal="${id}">${cs.map((c) => `<i data-css="background:${c}" aria-hidden="true"></i>`).join("")}<span>${L(es, en)}</span></button>`,
  ).join("");
  const pop = `<div id="skPop" class="sk-pop" role="dialog" aria-labelledby="skPopTitle"${open ? "" : " hidden"}>${open ? renderPopoverInner(open) : ""}</div>`;
  const importBox =
    `<div id="skImportBox" class="sk-import-box"${importOpen ? "" : " hidden"}>` +
    `<label for="skText">${L("Pega el texto de la skin", "Paste the skin text")}<textarea id="skText" spellcheck="false" placeholder='{"format":"agio-skin","version":1,...}'></textarea></label>` +
    `<div class="sk-import-acts">` +
    `<button type="button" class="main" data-do="skimport">${L("Importar", "Import")}</button>` +
    `<button type="button" class="quiet" data-do="skimporttoggle">${L("Cancelar", "Cancel")}</button>` +
    `</div></div>`;

  return (
    `<section class="band tool">` +
    `<div class="head"><div><h1>Skins</h1><p>${L("Elige tres colores y una forma. Copia el texto y pégalo en Configuración > Apariencia.", "Choose three colours and a shape. Copy the text and paste it in Settings > Appearance.")}</p></div></div>` +
    `<div class="sk-ed">` +
    restoreBanner() +
    `<div class="sk-ed-top">` +
    `<label class="sk-title-edit" for="skName"><span class="sr-only">${L("Nombre de la skin", "Skin name")}</span><input id="skName" maxlength="30" value="${esc(m.name)}" placeholder="${esc(L("Mi skin", "My skin"))}">${PENCIL_ICON}</label>` +
    `<div class="seg sk-ed-shapes" role="group" aria-label="${L("Forma", "Shape")}">${SHAPES.map((k) => `<button type="button" data-shape="${k}" aria-pressed="${k === m.shape}">${shapeName(k)}</button>`).join("")}</div>` +
    `</div>` +
    `<div class="sk-ed-stage">` +
    `<div id="skinWnd">${wnd(s)}</div>` +
    `<div class="sk-marks" role="group" aria-label="${L("Colores de la skin", "Skin colours")}">${markers}</div>` +
    pop +
    `</div>` +
    `<div class="sk-ed-pals" role="group" aria-label="${L("Empezar con", "Start from")}">` +
    `<span class="note sk-pals-lbl">${L("Empezar con", "Start from")}</span>` +
    `<div class="sk-pals-row">${palChips}</div>` +
    `</div>` +
    `<div class="sk-ed-bot">` +
    `<div class="sk-ok-wrap"><p id="skOk" role="status" aria-live="polite"></p><button type="button" id="skFix" class="quiet sk-fix" data-do="skfix" hidden>${L("Arreglarlo", "Fix it")}</button></div>` +
    `<div class="sk-bot-menu">${menuRow()}</div>` +
    `<div class="sk-bot-acts">` +
    `<button type="button" class="quiet sk-icon-btn" data-do="skundo" aria-label="${L("Deshacer", "Undo")}" title="${L("Deshacer", "Undo")}"${canUndo() ? "" : " disabled"}>${UNDO_ICON}<span>${L("Deshacer", "Undo")}</span></button>` +
    `<button type="button" class="quiet" data-do="skrandom">${L("Al azar", "Random")}</button>` +
    `<button type="button" class="quiet" data-do="skimporttoggle" aria-expanded="${importOpen}" aria-controls="skImportBox">${L("Importar", "Import")}</button>` +
    `<button class="main" type="button" data-do="skcopy"${!importable({ ...m, name: m.name.trim() || "Agio" }) ? " disabled" : ""}>${L("Copiar para Agio", "Copy for Agio")}</button>` +
    `</div></div>` +
    importBox +
    `</div></section>` +
    `<section class="band feat"><div class="head"><h2>${L("Colección de Agio", "The Agio collection")}</h2></div>` +
    `${renderFilterBar(list, f)}` +
    `<div id="skGalWrap">${renderCollectionBody(list, f)}</div>` +
    `<p class="note gal-credit">${L("Las skins marcadas como «Tema de editor» usan los colores de esos temas; sus nombres pertenecen a sus autores y Agio no está afiliado a ellos.", "Skins marked as “Editor theme” use the colours of those themes; their names belong to their authors and Agio is not affiliated with them.")}</p></section>`
  );
}

// Tags clickable areas inside the sample window on /skins without modifying Home's wnd() markup.
function tagWindowZones(): void {
  const win = $<HTMLElement>("#skinWnd .wnd");
  if (!win) return;
  win.querySelector<HTMLElement>(":scope > b")?.setAttribute("data-skzone", "back");
  win.querySelectorAll<HTMLElement>(".wnav").forEach((el) => el.setAttribute("data-skzone", "back"));
  win.querySelector<HTMLElement>(".pn:first-child")?.setAttribute("data-skzone", "text");
  win.querySelectorAll<HTMLElement>(".bt, .wchart").forEach((el) => el.setAttribute("data-skzone", "accent"));
}

// Positions the three markers cleanly inside dedicated reserved slots on desktop; clears inline styles on mobile.
function placeMarkers(): void {
  const stage = $<HTMLElement>(".sk-ed-stage");
  const win = $<HTMLElement>("#skinWnd .wnd");
  if (!stage || !win) return;
  const mobile = isMobile();
  for (const k of KEYS) {
    const btn = stage.querySelector<HTMLElement>(`[data-skmark="${k}"]`);
    if (!btn) continue;
    if (mobile) {
      btn.style.removeProperty("left");
      btn.style.removeProperty("top");
      btn.style.removeProperty("right");
      btn.style.removeProperty("bottom");
      continue;
    }
    const sr = stage.getBoundingClientRect();
    if (k === "back") {
      const title = win.querySelector<HTMLElement>(":scope > b");
      if (title) {
        const tr = title.getBoundingClientRect();
        btn.style.removeProperty("left");
        btn.style.removeProperty("bottom");
        btn.style.right = `${Math.max(8, Math.round(sr.right - tr.right + 8))}px`;
        btn.style.top = `${Math.round(tr.top - sr.top + (tr.height - btn.offsetHeight) / 2)}px`;
      }
    } else if (k === "text") {
      const pn1 = win.querySelector<HTMLElement>(".pn:first-child");
      if (pn1) {
        const pr = pn1.getBoundingClientRect();
        btn.style.removeProperty("right");
        btn.style.removeProperty("bottom");
        btn.style.left = `${Math.round(pr.left - sr.left + 10)}px`;
        btn.style.top = `${Math.round(pr.bottom - sr.top - btn.offsetHeight - 8)}px`;
      }
    } else {
      const pn2 = win.querySelector<HTMLElement>(".pn:nth-child(2)");
      if (pn2) {
        const pr = pn2.getBoundingClientRect();
        btn.style.removeProperty("left");
        btn.style.removeProperty("bottom");
        btn.style.right = `${Math.max(8, Math.round(sr.right - pr.right + 10))}px`;
        btn.style.top = `${Math.round(pr.bottom - sr.top - btn.offsetHeight - 8)}px`;
      }
    }
  }
}

// Positions the popover beside its marker on desktop, never leaving the stage or viewport.
// On phone (<= 640px) CSS docks it as a bottom sheet and clears desktop coordinates.
function positionPopover(): void {
  const pop = $<HTMLElement>("#skPop");
  const stage = $<HTMLElement>(".sk-ed-stage");
  const k = openKey();
  if (!pop || !stage || !k || pop.hidden) return;
  if (isMobile()) {
    pop.removeAttribute("data-side");
    pop.style.removeProperty("left");
    pop.style.removeProperty("top");
    pop.style.removeProperty("--arrow-x");
    pop.style.removeProperty("--arrow-y");
    return;
  }
  const marker = stage.querySelector<HTMLElement>(`[data-skmark="${k}"]`);
  if (!marker) return;
  const sr = stage.getBoundingClientRect();
  const mr = marker.getBoundingClientRect();
  const pw = pop.offsetWidth || 280;
  const ph = pop.offsetHeight || 260;
  const gap = 12;

  let side: "below" | "left" | "right" = "below";
  let left = mr.left - sr.left + mr.width / 2 - pw / 2;
  let top = mr.bottom - sr.top + gap;

  if (k === "back") {
    side = "below";
    left = mr.right - sr.left - pw;
    top = mr.bottom - sr.top + gap;
  } else if (k === "text") {
    side = "right";
    left = mr.right - sr.left + gap;
    top = mr.bottom - sr.top - ph + 12;
  } else {
    side = "left";
    left = mr.left - sr.left - pw - gap;
    top = mr.bottom - sr.top - ph + 12;
  }

  // Clamp strictly inside the stage horizontally (and keep within viewport too).
  const minLeft = 8;
  const maxLeft = Math.max(minLeft, sr.width - pw - 8);
  left = Math.min(maxLeft, Math.max(minLeft, left));

  // Clamp vertically so it never rises above the stage or past bottom of stage.
  const minTop = 8;
  const maxTop = Math.max(minTop, sr.height - ph - 8);
  top = Math.min(maxTop, Math.max(minTop, top));

  pop.setAttribute("data-side", side);
  pop.style.left = `${Math.round(left)}px`;
  pop.style.top = `${Math.round(top)}px`;

  // Aim pointer arrow toward marker center.
  if (side === "below") {
    const ax = Math.min(pw - 20, Math.max(20, mr.left - sr.left + mr.width / 2 - left));
    pop.style.setProperty("--arrow-x", `${Math.round(ax)}px`);
  } else {
    const ay = Math.min(ph - 20, Math.max(20, mr.top - sr.top + mr.height / 2 - top));
    pop.style.setProperty("--arrow-y", `${Math.round(ay)}px`);
  }
}

function showPopover(k: Key, focusInside: boolean): void {
  const pop = $<HTMLElement>("#skPop");
  if (!pop) return;
  returnFocusKey = k;
  openPopover(k);
  pop.innerHTML = renderPopoverInner(k);
  hydrate(pop);
  pop.hidden = false;
  paintPicker();
  positionPopover();
  if (focusInside) {
    const target =
      pop.querySelector<HTMLElement>('[data-swatch][aria-checked="true"]') ??
      pop.querySelector<HTMLElement>("[data-swatch]");
    target?.focus({ preventScroll: true });
  }
  if (isMobile()) {
    const win = $<HTMLElement>("#skinWnd");
    win?.scrollIntoView({ behavior: "auto", block: "start" });
  }
}

function hidePopover(restoreFocus: boolean): void {
  const pop = $<HTMLElement>("#skPop");
  const prev = returnFocusKey ?? openKey();
  closePopover();
  if (pop) pop.hidden = true;
  paintPicker();
  if (restoreFocus && prev) {
    $<HTMLButtonElement>(`[data-skmark="${prev}"]`)?.focus({ preventScroll: true });
  }
  returnFocusKey = null;
}

/** After the page is drawn: tag clickable zones, place markers, paint state, and sync popover/search. */
export function afterDrawSkins(): void {
  tagWindowZones();
  paintPicker();
  placeMarkers();
  if (openKey()) positionPopover();
  if (filterLoaded && typeof location !== "undefined" && location.pathname.includes("skin")) {
    const searchInput = $<HTMLInputElement>("#skSearch");
    if (searchInput && searchInput.value !== filter.q) searchInput.value = filter.q;
  }
}

// Click handler for editor controls, markers, swatches, zones, and collection.
function onClick(e: MouseEvent): void {
  const target = e.target instanceof Element ? e.target : null;
  if (!target) return;

  // Clicking a swatch inside the popover.
  const swatch = target.closest<HTMLButtonElement>("#skPop [data-swatch]");
  if (swatch && swatch.dataset.swatch) {
    const k = openKey();
    if (!k) return;
    setColour(k, swatch.dataset.swatch, true);
    paintPicker();
    paintMark();
    return;
  }

  // Clicking one of the three colour markers toggles its popover.
  const marker = target.closest<HTMLButtonElement>("[data-skmark]");
  if (marker && isKey(marker.dataset.skmark)) {
    const k = marker.dataset.skmark;
    if (openKey() === k) hidePopover(true);
    else showPopover(k, true);
    return;
  }

  const b = target.closest("button");
  if (b) {
    const d = b.dataset;
    if (d.do === "skpopclose") {
      hidePopover(true);
      return;
    }
    if (d.shape && isShape(d.shape)) {
      if (mine().shape !== d.shape) {
        pushUndo();
        mine().shape = d.shape;
        saveMine();
      }
      redraw();
      return;
    }
    if (d.nav && isNavPos(d.nav)) {
      setNavPos(d.nav);
      redraw();
      $<HTMLElement>(`[data-nav="${navPos()}"]`)?.focus();
      return;
    }
    if (d.pal) {
      const p = PALETTES.find((x) => x[0] === d.pal);
      if (p) applyColours(p[3]);
      paintMark();
      return;
    }
    if (d.do === "skrandom") {
      randomColours();
      paintMark();
      return;
    }
    if (d.do === "skfix") {
      if (fixContrast()) paintMark();
      return;
    }
    if (d.do === "skundo") {
      if (undo()) {
        redraw();
        paintMark();
        toast(L("Cambio deshecho.", "Change undone."));
      }
      return;
    }
    if (d.do === "skimporttoggle") {
      importOpen = !importOpen;
      const box = $<HTMLElement>("#skImportBox");
      if (box) box.hidden = !importOpen;
      document.querySelectorAll<HTMLButtonElement>('[data-do="skimporttoggle"]').forEach((btn) => {
        if (btn.hasAttribute("aria-expanded")) btn.setAttribute("aria-expanded", String(importOpen));
      });
      if (importOpen) $<HTMLTextAreaElement>("#skText")?.focus({ preventScroll: true });
      return;
    }
    if (d.fshape && isShapeFilter(d.fshape)) {
      ensureFilter().shape = d.fshape;
      visibleLimit = MOBILE_PAGE;
      updateCollection();
      return;
    }
    if (d.forigin && isOriginFilter(d.forigin)) {
      ensureFilter().origin = d.forigin;
      visibleLimit = MOBILE_PAGE;
      updateCollection();
      return;
    }
    if (d.ftone && isToneFilter(d.ftone)) {
      ensureFilter().tone = d.ftone;
      visibleLimit = MOBILE_PAGE;
      updateCollection();
      return;
    }
    if (d.do === "skmore") {
      const firstNew = visibleLimit;
      visibleLimit += MOBILE_PAGE;
      updateCollection();
      const cards = document.querySelectorAll<HTMLElement>("#skGalWrap .gal-card");
      cards[firstNew]?.focus();
      return;
    }
    if (d.do === "skclear") {
      filter = { ...DEFAULT_FILTER };
      filterLoaded = true;
      visibleLimit = MOBILE_PAGE;
      const input = $<HTMLInputElement>("#skSearch");
      if (input) input.value = "";
      updateCollection();
      input?.focus({ preventScroll: true });
      return;
    }
    if (d.copyskin) {
      const s = ALL.find((x) => x.id === d.copyskin);
      if (!s) return;
      const name = skinDisplayName(s);
      const file: SkinFile = { ...fromSkin(s), name };
      void copy(code(file), L(`«${name}» copiada. Pégala en Agio.`, `“${name}” copied. Paste it into Agio.`));
      return;
    }
    if (d.edit) {
      const s = ALL.find((x) => x.id === d.edit);
      if (!s) return;
      const name = skinDisplayName(s);
      if (!previousSkin) previousSkin = { ...mine() };
      loadedName = name;
      setMine({ ...fromSkin(s), name });
      closePopover();
      redraw();
      window.scrollTo({ top: 0, behavior: "auto" });
      return;
    }
    if (d.do === "skrestore") {
      if (!previousSkin) return;
      setMine(previousSkin);
      previousSkin = null;
      loadedName = null;
      closePopover();
      redraw();
      toast(L("Volviste a tu skin.", "Back to your skin."));
      return;
    }
    if (d.do === "skcopy") {
      const m = mine();
      void copy(code({ ...m, name: m.name.trim() || "Agio" }), L("Skin copiada. Pégala en Agio.", "Skin copied. Paste it into Agio."));
      return;
    }
    if (d.do === "skimport") {
      const s = readSkin($<HTMLTextAreaElement>("#skText")?.value ?? "");
      if (!s) {
        toast(L("Ese texto no es una skin de Agio.", "That text is not an Agio skin."));
        return;
      }
      pushUndo();
      previousSkin = null;
      loadedName = null;
      importOpen = false;
      setMine(s);
      closePopover();
      redraw();
      toast(L("Skin importada.", "Skin imported."));
      return;
    }
  }

  // Clicking a matching zone inside the sample window opens that colour's popover.
  const zone = target.closest<HTMLElement>("#skinWnd [data-skzone]");
  if (zone && isKey(zone.dataset.skzone)) {
    const k = zone.dataset.skzone;
    if (openKey() === k) hidePopover(true);
    else showPopover(k, false);
    return;
  }

  // Clicking outside the popover closes it without stealing focus from whatever was clicked.
  if (openKey() && !target.closest("#skPop")) {
    hidePopover(false);
  }
}

function onChange(e: Event): void {
  const t = e.target;
  if (!(t instanceof HTMLInputElement)) return;
  if (t.id === "skHex") {
    const k = openKey();
    if (!k) return;
    t.value = mine()[k];
    t.removeAttribute("aria-invalid");
    t.classList.remove("bad");
  } else if (t.id === "skL") {
    sliderSnapTaken = false;
  }
}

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
    const k = openKey();
    if (!k) return;
    if (!sliderSnapTaken) {
      pushUndo();
      sliderSnapTaken = true;
    }
    setLightness(k, Number(t.value));
    paintMark();
  } else if (t.id === "skHex") {
    const k = openKey();
    if (!k) return;
    if (typeHex(k, t.value)) {
      t.removeAttribute("aria-invalid");
      t.classList.remove("bad");
      paintPicker();
      paintMark();
    } else {
      t.setAttribute("aria-invalid", "true");
      t.classList.add("bad");
    }
  } else if (t.id === "skNative") {
    const k = openKey();
    if (!k) return;
    if (setColour(k, t.value, true)) {
      paintPicker();
      paintMark();
    }
  }
}

function onPointerDown(e: PointerEvent): void {
  if (e.target instanceof HTMLInputElement && e.target.id === "skL") {
    sliderSnapTaken = false;
  }
}

// Keyboard: Escape closes popover; arrows/Home/End move between the 24 swatches (radio group).
function onKeyDown(e: KeyboardEvent): void {
  if (e.key === "Escape" && openKey()) {
    e.preventDefault();
    hidePopover(true);
    return;
  }
  const target = e.target instanceof Element ? e.target : null;
  if (!target) return;
  const sw = target.closest<HTMLButtonElement>("#skPop [data-swatch]");
  if (!sw) return;
  const k = openKey();
  if (!k) return;
  const items = Array.from(document.querySelectorAll<HTMLButtonElement>("#skPop [data-swatch]"));
  const idx = items.indexOf(sw);
  if (idx < 0) return;

  const cols = isMobile() ? 6 : 6;
  let next = -1;
  switch (e.key) {
    case "ArrowRight":
      next = (idx + 1) % items.length;
      break;
    case "ArrowLeft":
      next = (idx - 1 + items.length) % items.length;
      break;
    case "ArrowDown":
      next = (idx + cols) % items.length;
      break;
    case "ArrowUp":
      next = (idx - cols + items.length) % items.length;
      break;
    case "Home":
      next = 0;
      break;
    case "End":
      next = items.length - 1;
      break;
    default:
      return;
  }
  e.preventDefault();
  const nextBtn = items[next];
  if (nextBtn?.dataset.swatch) {
    setColour(k, nextBtn.dataset.swatch, true);
    paintPicker();
    paintMark();
    nextBtn.focus({ preventScroll: true });
  }
}

function onResize(): void {
  if (!$(".sk-ed-stage")) return;
  placeMarkers();
  if (openKey()) positionPopover();
}

/** Registers the listeners of the skins page once at start-up. */
export function initSkins(): void {
  document.addEventListener("click", onClick);
  document.addEventListener("input", onInput);
  document.addEventListener("change", onChange);
  document.addEventListener("pointerdown", onPointerDown);
  document.addEventListener("keydown", onKeyDown);
  window.addEventListener("resize", onResize);
  if (typeof matchMedia === "function") {
    matchMedia("(max-width: 640px)").addEventListener("change", () => {
      if ($("#skGalWrap")) updateCollection();
      onResize();
    });
  }
}
