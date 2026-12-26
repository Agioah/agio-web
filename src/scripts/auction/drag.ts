// Live drag-and-drop engine for the Auction page (mouse, touch, and keyboard).
// Features: 6 px mouse threshold, 250 ms touch hold, rAF transform + subtle tilt,
// live gap insertion following pointer, "+1" highlight for duplicates, list reordering,
// drag-out to remove, 500 ms hover over list selector to open target lists,
// edge auto-scroll, fly-to-target drop animation, row flash, total count-up, and Undo.

import { redraw } from "@/scripts/app/redraw";
import { $, esc } from "@/scripts/lib/dom";
import { L, nameIn } from "@/scripts/lib/i18n";
import { icon } from "@/scripts/lib/icons";
import { liveItem } from "@/scripts/data/catalogue";
import { cash } from "@/scripts/data/live";
import { priceOf } from "@/scripts/data/prices";
import type { List } from "@/scripts/lists/codec";
import { cur, lists, saveOrWarn, setCur } from "@/scripts/lists/store";
import { lpShut, panelState } from "@/scripts/lists/panel";
import {
  applyItemDrop,
  applyRemove,
  applyReorder,
  computeDropIndex,
  computeEdgeScroll,
  computeTilt,
  pastThreshold,
  type ListSnapshot,
} from "./drag-logic";
import { cloneQtyMap, getQty, listTotals, loadQtyMap, saveQtyMap, type QtyMap } from "./qty";
import { auction } from "./state";

const MOUSE_THRESHOLD = 6;
const TOUCH_HOLD_MS = 250;
const TOUCH_CANCEL_PX = 10;
const MENU_HOVER_MS = 500;
const FLY_MS = 180;
const COUNT_MS = 280;

type DragSource = "auction" | "list";

interface ActiveDrag {
  source: DragSource;
  id: number;
  originEl: HTMLElement;
  pointerId: number;
  pointerType: string;
  x0: number;
  y0: number;
  x: number;
  y: number;
  lastX: number;
  grabX: number;
  grabY: number;
  started: boolean;
  card: HTMLElement | null;
  holdTimer: ReturnType<typeof setTimeout> | null;
  menuTimer: ReturnType<typeof setTimeout> | null;
  overList: boolean;
  overRemove: boolean;
  targetListIdx: number | null;
  insertIdx: number | null;
  dupRow: HTMLElement | null;
  wasShut: boolean;
  rafId: number;
}

interface KbDrag {
  source: DragSource;
  id: number;
  index: number;
}

let active: ActiveDrag | null = null;
let kbDrag: KbDrag | null = null;
let qtyMap: QtyMap | null = null;
let undoTimer: ReturnType<typeof setTimeout> | null = null;
let countRaf = 0;

export function getQtyMap(): QtyMap {
  if (!qtyMap) qtyMap = loadQtyMap();
  return qtyMap;
}

export function setQtyMap(next: QtyMap): void {
  qtyMap = next;
  saveQtyMap(next);
}

const prefersReducedMotion = (): boolean =>
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function announce(msg: string): void {
  auction.announcement = msg;
  const liveEl = $("#aucLive");
  if (liveEl) {
    liveEl.textContent = "";
    requestAnimationFrame(() => {
      liveEl.textContent = msg;
    });
  }
}

export function showUndo(message: string, snapshot: ListSnapshot): void {
  auction.undo = { message, snapshot };
  clearTimeout(undoTimer ?? undefined);
  undoTimer = setTimeout(() => {
    auction.undo = null;
    const bar = $<HTMLElement>("#aucUndoBar");
    if (bar) bar.hidden = true;
  }, 6000);
}

export function applyUndoNow(): void {
  if (!auction.undo) return;
  const { snapshot } = auction.undo;
  auction.undo = null;
  clearTimeout(undoTimer ?? undefined);
  lists.length = 0;
  for (const l of snapshot.lists) lists.push(l);
  setCur(snapshot.cur);
  setQtyMap(cloneQtyMap(snapshot.qtyMap));
  saveOrWarn();
  announce(L("Acción deshecha.", "Action undone."));
  redraw();
}

function animateTotalCountUp(from: number, to: number): void {
  const el = $("#aucTotalValue");
  if (!el || from === to || prefersReducedMotion()) return;
  cancelAnimationFrame(countRaf);
  const start = performance.now();
  const step = (now: number): void => {
    const t = Math.min(1, (now - start) / COUNT_MS);
    const eased = 1 - (1 - t) * (1 - t);
    const val = Math.round(from + (to - from) * eased);
    el.innerHTML = cash(val);
    if (t < 1) countRaf = requestAnimationFrame(step);
  };
  countRaf = requestAnimationFrame(step);
}

function triggerFlash(id: number): void {
  auction.flashId = id;
  setTimeout(() => {
    if (auction.flashId === id) auction.flashId = null;
    document.querySelectorAll(".auc-flash").forEach((el) => el.classList.remove("auc-flash"));
  }, 650);
}

function currentTotal(): number {
  const l = lists[cur] as List | undefined;
  if (!l) return 0;
  return listTotals(l, getQtyMap(), (id) => priceOf(id)?.min ?? null).sum;
}

function defaultListName(): string {
  return L("Mi lista", "My list");
}

let suppressClickUntil = 0;

/** Returns true if a click immediately followed a pointer drag and should be ignored. */
export function shouldSuppressClick(): boolean {
  return performance.now() < suppressClickUntil;
}

function createCard(id: number): HTMLElement {
  const i = liveItem(id);
  const card = document.createElement("div");
  card.className = "auc-drag-card";
  card.setAttribute("aria-hidden", "true");
  card.innerHTML = `<span class="auc-it">${icon(i)}<span class="q${i.q}n">${esc(nameIn(i))}</span></span>`;
  document.body.append(card);
  return card;
}

function clearDropVisuals(): void {
  document.querySelectorAll(".auc-drop-hot, .auc-drop-over, .auc-remove-zone").forEach((el) => {
    el.classList.remove("auc-drop-hot", "auc-drop-over", "auc-remove-zone");
  });
  document.querySelectorAll(".auc-dragging").forEach((el) => {
    el.classList.remove("auc-dragging");
  });
  document.querySelectorAll(".auc-dup").forEach((el) => {
    el.classList.remove("auc-dup");
  });
  document.querySelectorAll<HTMLElement>("[data-lrow]").forEach((el) => {
    el.style.transform = "";
  });
  document.querySelectorAll(".auc-menu-opt.hover").forEach((el) => {
    el.classList.remove("hover");
  });
  const gap = $("#aucGap");
  if (gap) gap.remove();
}

function updateGapAndDup(d: ActiveDrag): void {
  const box = $<HTMLElement>("#aucListScroll");
  if (!box) return;
  const rows = [...box.querySelectorAll<HTMLElement>("[data-lrow]")].filter(
    (r) => !(d.source === "list" && Number(r.dataset.lrow) === d.id),
  );

  // Check if item already exists in active list.
  const activeList = lists[cur] as List | undefined;
  const existingRow =
    d.source === "auction" && activeList
      ? box.querySelector<HTMLElement>(`[data-lrow="${d.id}"]`)
      : null;

  if (d.dupRow && d.dupRow !== existingRow) {
    d.dupRow.classList.remove("auc-dup");
  }
  d.dupRow = existingRow;

  const existingGap = $<HTMLElement>("#aucGap");
  if (!d.overList || existingRow) {
    if (existingRow && d.overList) existingRow.classList.add("auc-dup");
    else if (existingRow) existingRow.classList.remove("auc-dup");
    rows.forEach((r) => {
      r.style.transform = "";
    });
    if (existingGap) existingGap.remove();
    d.insertIdx = null;
    return;
  }

  const rects = rows.map((r) => {
    const b = r.getBoundingClientRect();
    return { top: b.top, bottom: b.bottom };
  });
  const idx = computeDropIndex(d.y, rects);
  d.insertIdx = idx;

  // Smooth room for the incoming row via transform shifts matching real row height.
  const rowHeight = rows.length ? Math.round(rows[0].getBoundingClientRect().height) : 72;
  const shift = rowHeight + 6;
  rows.forEach((r, i) => {
    r.style.transform = i >= idx ? `translate3d(0, ${shift}px, 0)` : "";
  });

  let gap = existingGap;
  if (!gap) {
    gap = document.createElement("div");
    gap.id = "aucGap";
    gap.className = "auc-gap";
    gap.setAttribute("aria-hidden", "true");
    box.append(gap);
  }
  gap.style.height = `${rowHeight}px`;
  const boxRect = box.getBoundingClientRect();
  const yTarget =
    idx < rows.length
      ? rows[idx].getBoundingClientRect().top - boxRect.top + box.scrollTop
      : rows.length
        ? rows[rows.length - 1].getBoundingClientRect().bottom - boxRect.top + box.scrollTop + 6
        : 8;
  gap.style.transform = `translate3d(0, ${Math.round(yTarget)}px, 0)`;
}

function stepDragFrame(): void {
  const d = active;
  if (!d || !d.started || !d.card) return;

  const dx = d.x - d.lastX;
  d.lastX = d.x;
  const tilt = computeTilt(dx, prefersReducedMotion());
  const tx = Math.round(d.x - d.grabX);
  const ty = Math.round(d.y - d.grabY);
  d.card.style.transform = `translate3d(${tx}px, ${ty}px, 0) rotate(${tilt.toFixed(2)}deg)`;

  const panel = $<HTMLElement>("#lists");
  const scrollBox = $<HTMLElement>("#aucListScroll");
  const isPhone = window.innerWidth <= 720;

  // Check hover over list selector button (500 ms opens other lists as targets).
  const menuBtn = $<HTMLElement>("#aucListBtn");
  const menuList = $<HTMLElement>("#aucListMenu");
  let overMenuBtn = false;
  if (menuBtn && d.source === "auction") {
    const mb = menuBtn.getBoundingClientRect();
    overMenuBtn =
      d.x >= mb.left && d.x <= mb.right && d.y >= mb.top && d.y <= mb.bottom;
  }
  if (overMenuBtn && !auction.listMenuOpen && !d.menuTimer) {
    d.menuTimer = setTimeout(() => {
      if (!active) return;
      auction.listMenuOpen = true;
      redraw();
    }, MENU_HOVER_MS);
  } else if (!overMenuBtn && d.menuTimer) {
    clearTimeout(d.menuTimer);
    d.menuTimer = null;
  }

  // Check hover over an open list menu option.
  d.targetListIdx = null;
  if (menuList) {
    menuList.querySelectorAll<HTMLElement>("[data-lswitch]").forEach((opt) => {
      const ob = opt.getBoundingClientRect();
      const inside =
        d.x >= ob.left && d.x <= ob.right && d.y >= ob.top && d.y <= ob.bottom;
      opt.classList.toggle("hover", inside);
      if (inside) d.targetListIdx = Number(opt.dataset.lswitch);
    });
  }

  if (panel) {
    const pr = panel.getBoundingClientRect();
    const insidePanel =
      d.x >= pr.left && d.x <= pr.right && d.y >= pr.top && d.y <= pr.bottom;
    d.overList = insidePanel || d.targetListIdx !== null || (isPhone && d.y > window.innerHeight * 0.45);
    d.overRemove = d.source === "list" && !insidePanel;
    panel.classList.toggle("auc-drop-over", d.overList && d.source === "auction");
    panel.classList.toggle("auc-remove-zone", d.overRemove);
  }

  // Edge auto-scroll inside list box or main items list.
  if (scrollBox && d.overList) {
    const sb = scrollBox.getBoundingClientRect();
    const delta = computeEdgeScroll(d.y, sb.top, sb.bottom, 48, 14);
    if (delta !== 0) scrollBox.scrollTop += delta;
  }
  const mainList = $<HTMLElement>("#aucItemsScroll");
  if (mainList && !d.overList) {
    const ml = mainList.getBoundingClientRect();
    const delta = computeEdgeScroll(d.y, ml.top, ml.bottom, 48, 14);
    if (delta !== 0) mainList.scrollTop += delta;
  }

  updateGapAndDup(d);
  d.rafId = requestAnimationFrame(stepDragFrame);
}

function startDrag(d: ActiveDrag): void {
  if (d.started) return;
  d.started = true;
  document.body.classList.add("auc-dragging-body");
  d.originEl.classList.add("auc-dragging");

  const r = d.originEl.getBoundingClientRect();
  d.grabX = Math.max(12, Math.min(180, d.x0 - r.left));
  d.grabY = Math.max(12, Math.min(36, d.y0 - r.top));
  d.card = createCard(d.id);

  // Auto-open folded list panel (or phone tray) as soon as drag starts.
  d.wasShut = lpShut();
  if (window.innerWidth <= 720) {
    if (!auction.sheetOpen) {
      auction.sheetOpen = true;
      redraw();
    }
  } else if (d.wasShut) {
    const ps = panelState();
    ps.hidden = false;
    redraw();
  }

  $<HTMLElement>("#lists")?.classList.add("auc-drop-hot");
  d.rafId = requestAnimationFrame(stepDragFrame);
}

function flyAndFinish(
  card: HTMLElement | null,
  toX: number,
  toY: number,
  onDone: () => void,
): void {
  if (!card || prefersReducedMotion()) {
    card?.remove();
    onDone();
    return;
  }
  card.classList.add("auc-flying");
  card.style.transform = `translate3d(${Math.round(toX)}px, ${Math.round(toY)}px, 0) scale(0.92)`;
  card.style.opacity = "0";
  setTimeout(() => {
    card.remove();
    onDone();
  }, FLY_MS);
}

function finishDrag(commit: boolean): void {
  const d = active;
  if (!d) return;
  active = null;
  if (d.holdTimer) clearTimeout(d.holdTimer);
  if (d.menuTimer) clearTimeout(d.menuTimer);
  cancelAnimationFrame(d.rafId);
  document.body.classList.remove("auc-dragging-body");

  if (!d.started) {
    clearDropVisuals();
    return;
  }

  suppressClickUntil = performance.now() + 180;
  const originRect = d.originEl.getBoundingClientRect();
  const card = d.card;

  if (commit && d.source === "auction" && (d.overList || d.targetListIdx !== null)) {
    const prevTotal = currentTotal();
    const res = applyItemDrop(
      lists,
      cur,
      getQtyMap(),
      d.id,
      d.targetListIdx,
      d.insertIdx,
      defaultListName(),
    );
    lists.length = 0;
    for (const l of res.lists) lists.push(l);
    setCur(res.cur);
    setQtyMap(res.qtyMap);
    saveOrWarn();

    const itemName = nameIn(liveItem(d.id));
    const msg =
      res.outcome.action === "bumped"
        ? L(
            `«${itemName}» ahora tiene ×${res.outcome.newQty}.`,
            `“${itemName}” is now ×${res.outcome.newQty}.`,
          )
        : res.outcome.action === "created"
          ? L(
              `Lista «${res.outcome.listName}» creada con «${itemName}».`,
              `List “${res.outcome.listName}” created with “${itemName}”.`,
            )
          : L(
              `«${itemName}» agregado a «${res.outcome.listName}».`,
              `“${itemName}” added to “${res.outcome.listName}”.`,
            );

    showUndo(msg, res.outcome.snapshot);
    announce(msg);
    triggerFlash(d.id);
    auction.listMenuOpen = false;

    const panelRect = ($<HTMLElement>("#lists") ?? d.originEl).getBoundingClientRect();
    const gapRect = $("#aucGap")?.getBoundingClientRect();
    const tx = gapRect ? gapRect.left : panelRect.left + 16;
    const ty = gapRect ? gapRect.top : panelRect.top + 60;

    clearDropVisuals();
    flyAndFinish(card, tx, ty, () => {
      redraw();
      animateTotalCountUp(prevTotal, currentTotal());
    });
    return;
  }

  if (commit && d.source === "list" && d.overRemove) {
    const prevTotal = currentTotal();
    const res = applyRemove(lists, cur, getQtyMap(), d.id);
    if (res.outcome.changed) {
      lists.length = 0;
      for (const l of res.lists) lists.push(l);
      setCur(res.cur);
      setQtyMap(res.qtyMap);
      saveOrWarn();
      const itemName = nameIn(liveItem(d.id));
      const msg = L(`«${itemName}» quitado.`, `“${itemName}” removed.`);
      showUndo(msg, res.outcome.snapshot);
      announce(msg);
    }
    clearDropVisuals();
    flyAndFinish(card, d.x - d.grabX, d.y - d.grabY - 12, () => {
      redraw();
      animateTotalCountUp(prevTotal, currentTotal());
    });
    return;
  }

  if (commit && d.source === "list" && d.overList && d.insertIdx !== null) {
    const res = applyReorder(lists, cur, getQtyMap(), d.id, d.insertIdx);
    if (res.outcome.changed) {
      lists.length = 0;
      for (const l of res.lists) lists.push(l);
      setCur(res.cur);
      saveOrWarn();
      const itemName = nameIn(liveItem(d.id));
      showUndo(L(`«${itemName}» movido.`, `“${itemName}” moved.`), res.outcome.snapshot);
      triggerFlash(d.id);
    }
    clearDropVisuals();
    const panelRect = ($<HTMLElement>("#lists") ?? d.originEl).getBoundingClientRect();
    flyAndFinish(card, panelRect.left + 16, d.y - d.grabY, () => {
      redraw();
    });
    return;
  }

  // Cancel / outside drop: fly card back to origin.
  clearDropVisuals();
  flyAndFinish(card, originRect.left, originRect.top, () => {
    if (d.wasShut && window.innerWidth > 720) {
      panelState().hidden = true;
    }
    auction.listMenuOpen = false;
    redraw();
  });
}

/** Quick add via the "+" button on a row (creates "Mi lista" when none exists, or increments qty). */
export function quickAddItem(id: number): void {
  const prevTotal = currentTotal();
  const res = applyItemDrop(lists, cur, getQtyMap(), id, null, null, defaultListName());
  lists.length = 0;
  for (const l of res.lists) lists.push(l);
  setCur(res.cur);
  setQtyMap(res.qtyMap);
  saveOrWarn();
  const itemName = nameIn(liveItem(id));
  const msg =
    res.outcome.action === "bumped"
      ? L(`«${itemName}» ×${res.outcome.newQty}.`, `“${itemName}” ×${res.outcome.newQty}.`)
      : L(
          `«${itemName}» agregado a «${res.outcome.listName}».`,
          `“${itemName}” added to “${res.outcome.listName}”.`,
        );
  showUndo(msg, res.outcome.snapshot);
  announce(msg);
  triggerFlash(id);
  redraw();
  animateTotalCountUp(prevTotal, currentTotal());
}

/** Removes an item from the active list with Undo. */
export function removeListItem(id: number): void {
  const prevTotal = currentTotal();
  const res = applyRemove(lists, cur, getQtyMap(), id);
  if (!res.outcome.changed) return;
  lists.length = 0;
  for (const l of res.lists) lists.push(l);
  setCur(res.cur);
  setQtyMap(res.qtyMap);
  saveOrWarn();
  const itemName = nameIn(liveItem(id));
  const msg = L(`«${itemName}» quitado.`, `“${itemName}” removed.`);
  showUndo(msg, res.outcome.snapshot);
  announce(msg);
  redraw();
  animateTotalCountUp(prevTotal, currentTotal());
}

/** Adjusts item quantity in the active list by delta (+1 / -1) with animated total. */
export function changeListQty(id: number, delta: number): void {
  const l = lists[cur] as List | undefined;
  if (!l) return;
  const prevTotal = currentTotal();
  const current = getQty(getQtyMap(), l.name, id);
  const nextQty = Math.max(1, current + delta);
  if (nextQty === current) return;
  const updated = { ...getQtyMap() };
  const entry = { ...(updated[l.name] ?? {}) };
  if (nextQty <= 1) delete entry[String(id)];
  else entry[String(id)] = nextQty;
  if (Object.keys(entry).length) updated[l.name] = entry;
  else delete updated[l.name];
  setQtyMap(updated);
  redraw();
  animateTotalCountUp(prevTotal, currentTotal());
}

/** Registers pointer & keyboard drag listeners once for the Auction page. */
export function initAuctionDrag(): void {
  document.addEventListener("selectstart", (e) => {
    if (active) e.preventDefault();
  });

  document.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || active) return;
    const target = e.target instanceof Element ? e.target : null;
    if (!target) return;
    // Never start dragging from interactive controls (except the dedicated grip button).
    if (target.closest("input, select, textarea, a, [data-ladd], [data-qty], [data-lpdel], [data-tolist], [data-close-detail], [data-period], [data-do]")) {
      return;
    }
    const aucRow = target.closest<HTMLElement>("[data-auc-row]");
    const listRow = target.closest<HTMLElement>("[data-lrow]");
    const source: DragSource | null = listRow ? "list" : aucRow ? "auction" : null;
    const el = listRow ?? aucRow;
    if (!source || !el) return;
    const id = Number(source === "list" ? el.dataset.lrow : el.dataset.aucRow);
    if (!Number.isInteger(id) || id <= 0) return;

    const d: ActiveDrag = {
      source,
      id,
      originEl: el,
      pointerId: e.pointerId,
      pointerType: e.pointerType,
      x0: e.clientX,
      y0: e.clientY,
      x: e.clientX,
      y: e.clientY,
      lastX: e.clientX,
      grabX: 24,
      grabY: 20,
      started: false,
      card: null,
      holdTimer: null,
      menuTimer: null,
      overList: false,
      overRemove: false,
      targetListIdx: null,
      insertIdx: null,
      dupRow: null,
      wasShut: false,
      rafId: 0,
    };
    active = d;
    if (e.pointerType !== "mouse") {
      d.holdTimer = setTimeout(() => {
        if (active === d) startDrag(d);
      }, TOUCH_HOLD_MS);
    }
  });

  document.addEventListener("pointermove", (e) => {
    const d = active;
    if (!d || e.pointerId !== d.pointerId) return;
    d.x = e.clientX;
    d.y = e.clientY;
    if (d.started) return;
    if (d.pointerType === "mouse") {
      if (pastThreshold(d.x0, d.y0, d.x, d.y, MOUSE_THRESHOLD)) startDrag(d);
    } else if (pastThreshold(d.x0, d.y0, d.x, d.y, TOUCH_CANCEL_PX)) {
      finishDrag(false);
    }
  });

  document.addEventListener("pointerup", (e) => {
    if (active && e.pointerId === active.pointerId) finishDrag(true);
  });

  document.addEventListener("pointercancel", (e) => {
    if (active && e.pointerId === active.pointerId) finishDrag(false);
  });

  document.addEventListener(
    "touchmove",
    (e) => {
      if (active?.started) e.preventDefault();
    },
    { passive: false },
  );

  // Keyboard drag-and-drop on grip buttons ([data-kb-grip]).
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (active) {
        e.preventDefault();
        finishDrag(false);
      } else if (kbDrag) {
        e.preventDefault();
        kbDrag = null;
        announce(L("Movimiento cancelado.", "Move cancelled."));
      } else if (auction.listMenuOpen) {
        auction.listMenuOpen = false;
        redraw();
      }
      return;
    }

    const target = e.target instanceof HTMLElement ? e.target : null;
    const grip = target?.closest<HTMLElement>("[data-kb-grip]");
    if (!kbDrag) {
      if (grip && (e.key === " " || e.key === "Enter")) {
        e.preventDefault();
        const source = (grip.dataset.kbSource as DragSource) ?? "auction";
        const id = Number(grip.dataset.kbGrip);
        const l = lists[cur] as List | undefined;
        const flat = l ? l.groups.flatMap((g) => g.items) : [];
        const index = source === "list" ? Math.max(0, flat.indexOf(id)) : flat.length;
        kbDrag = { source, id, index };
        announce(
          L(
            `Tomaste «${nameIn(liveItem(id))}». Usa flechas para mover, Enter para soltar o Escape para cancelar.`,
            `Picked up “${nameIn(liveItem(id))}”. Use arrows to move, Enter to drop, or Escape to cancel.`,
          ),
        );
      }
      return;
    }

    const l = lists[cur] as List | undefined;
    const maxLen = l ? l.groups.reduce((n, g) => n + g.items.length, 0) : 0;
    if (e.key === "ArrowUp") {
      e.preventDefault();
      kbDrag.index = Math.max(0, kbDrag.index - 1);
      announce(L(`Posición ${kbDrag.index + 1}.`, `Position ${kbDrag.index + 1}.`));
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      kbDrag.index = Math.min(maxLen, kbDrag.index + 1);
      announce(L(`Posición ${kbDrag.index + 1}.`, `Position ${kbDrag.index + 1}.`));
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      const job = kbDrag;
      kbDrag = null;
      if (job.source === "auction") {
        const res = applyItemDrop(lists, cur, getQtyMap(), job.id, null, job.index, defaultListName());
        lists.length = 0;
        for (const item of res.lists) lists.push(item);
        setCur(res.cur);
        setQtyMap(res.qtyMap);
        saveOrWarn();
        showUndo(L(`«${nameIn(liveItem(job.id))}» agregado.`, `“${nameIn(liveItem(job.id))}” added.`), res.outcome.snapshot);
      } else {
        const res = applyReorder(lists, cur, getQtyMap(), job.id, job.index);
        if (res.outcome.changed) {
          lists.length = 0;
          for (const item of res.lists) lists.push(item);
          setCur(res.cur);
          saveOrWarn();
        }
      }
      announce(L("Soltado en la lista.", "Dropped in list."));
      triggerFlash(job.id);
      redraw();
    }
  });
}
