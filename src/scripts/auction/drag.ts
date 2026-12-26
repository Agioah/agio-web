// Live drag-and-drop engine for the Auction page (mouse, touch, and keyboard).
// Features: 6 px mouse threshold, 250 ms touch hold, rAF transform + subtle tilt,
// instant gap insertion following pointer (hiding the static drop zone while active),
// "+1" highlight for duplicates, list reordering, drag-out to remove, 500 ms hover over
// list selector to open target lists, edge auto-scroll, and fly-to-target drop animation.

import { redraw } from "@/scripts/app/redraw";
import { $, esc } from "@/scripts/lib/dom";
import { L, nameIn } from "@/scripts/lib/i18n";
import { icon } from "@/scripts/lib/icons";
import { liveItem } from "@/scripts/data/catalogue";
import type { List } from "@/scripts/lists/codec";
import { cur, has, lists, saveOrWarn, setCur } from "@/scripts/lists/store";
import { lpShut, panelState } from "@/scripts/lists/panel";
import {
  animateTotalCountUp,
  announce,
  currentTotal,
  defaultListName,
  getQtyMap,
  prefersReducedMotion,
  reloadAuctionQtyMap,
  setQtyMap,
  showNotice,
  showUndo,
  triggerFlash,
} from "./actions";
import {
  applyItemDrop,
  applyRemove,
  applyReorder,
  computeDropIndex,
  computeEdgeScroll,
  computeTilt,
  pastThreshold,
} from "./drag-logic";
import { auction } from "./state";

export {
  applyUndoNow,
  getQtyMap,
  quickAddItem,
  reloadAuctionQtyMap,
  removeListItem,
  singleTotals,
} from "./actions";

const MOUSE_THRESHOLD = 6;
const TOUCH_HOLD_MS = 250;
const TOUCH_CANCEL_PX = 10;
const MENU_HOVER_MS = 500;
const FLY_MS = 180;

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
let suppressClickUntil = 0;

/** Returns true if a click immediately followed a pointer drag and should be ignored. */
export function shouldSuppressClick(): boolean {
  return performance.now() < suppressClickUntil;
}

function createCard(id: number, source: DragSource): HTMLElement {
  const i = liveItem(id);
  const activeList = lists[cur] as List | undefined;
  const isDup = source === "auction" && Boolean(activeList && has(activeList, id));
  const card = document.createElement("div");
  card.className = `auc-drag-card${isDup ? " is-dup" : ""}`;
  card.setAttribute("aria-hidden", "true");
  const dupNote = isDup
    ? `<span class="auc-drag-dup">${L("Ya está en la lista", "Already in the list")}</span>`
    : "";
  card.innerHTML = `<span class="auc-it">${icon(i)}<span class="q${i.q}n">${esc(nameIn(i))}</span></span>${dupNote}`;
  document.body.append(card);
  return card;
}

function clearDropVisuals(): void {
  document
    .querySelectorAll(".auc-drop-hot, .auc-drop-over, .auc-remove-zone, .auc-has-gap")
    .forEach((el) => {
      el.classList.remove("auc-drop-hot", "auc-drop-over", "auc-remove-zone", "auc-has-gap");
    });
  document.querySelectorAll(".auc-dragging, .auc-dup").forEach((el) => {
    el.classList.remove("auc-dragging", "auc-dup");
  });
  document.querySelectorAll<HTMLElement>("[data-lrow]").forEach((el) => {
    el.style.transform = "";
  });
  document.querySelectorAll(".auc-menu-opt.hover").forEach((el) => {
    el.classList.remove("hover");
  });
  $("#aucGap")?.remove();
}

function updateGapAndDup(d: ActiveDrag): void {
  const box = $<HTMLElement>("#aucListScroll");
  const panel = $<HTMLElement>("#lists");
  if (!box) return;

  const activeList = lists[cur] as List | undefined;
  const existingRow =
    d.source === "auction" && activeList
      ? box.querySelector<HTMLElement>(`[data-lrow="${d.id}"]`)
      : null;

  if (d.dupRow && d.dupRow !== existingRow) d.dupRow.classList.remove("auc-dup");
  d.dupRow = existingRow;
  if (existingRow) existingRow.classList.toggle("auc-dup", d.overList);

  const rows = [...box.querySelectorAll<HTMLElement>("[data-lrow]")].filter(
    (r) => !(Number(r.dataset.lrow) === d.id && (d.source === "list" || existingRow)),
  );

  const existingGap = $<HTMLElement>("#aucGap");
  if (!d.overList) {
    rows.forEach((r) => {
      r.style.transform = "";
    });
    existingGap?.remove();
    panel?.classList.remove("auc-has-gap");
    d.insertIdx = null;
    return;
  }

  const boxRect = box.getBoundingClientRect();
  const rects = rows.map((r) => ({
    top: r.offsetTop,
    bottom: r.offsetTop + r.offsetHeight,
  }));
  const pointerInBox = d.y - boxRect.top + box.scrollTop;
  const idx = computeDropIndex(pointerInBox, rects);
  d.insertIdx = idx;

  const rowHeight = rows.length ? rows[0].offsetHeight : 40;
  const shift = rowHeight + 4;
  rows.forEach((r, i) => {
    r.style.transform = i >= idx ? `translate3d(0, ${shift}px, 0)` : "";
  });

  let gap = existingGap;
  if (!gap) {
    gap = document.createElement("div");
    gap.id = "aucGap";
    gap.className = "auc-gap";
    gap.setAttribute("aria-hidden", "true");
    gap.textContent = L("Suelta aquí", "Drop here");
    box.append(gap);
  }
  panel?.classList.add("auc-has-gap");
  gap.style.height = `${rowHeight}px`;
  const yTarget =
    idx < rows.length
      ? rows[idx].offsetTop
      : rows.length
        ? rows[rows.length - 1].offsetTop + rows[rows.length - 1].offsetHeight + 4
        : 8;
  gap.style.transform = `translate3d(0, ${Math.round(yTarget)}px, 0)`;
}

function updatePointerTargets(d: ActiveDrag): void {
  const panel = $<HTMLElement>("#lists");
  const isPhone = window.innerWidth <= 720;

  const menuBtn = $<HTMLElement>("#aucListBtn");
  const menuList = $<HTMLElement>("#aucListMenu");
  let overMenuBtn = false;
  if (menuBtn && d.source === "auction") {
    const mb = menuBtn.getBoundingClientRect();
    overMenuBtn = d.x >= mb.left && d.x <= mb.right && d.y >= mb.top && d.y <= mb.bottom;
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

  d.targetListIdx = null;
  if (menuList) {
    menuList.querySelectorAll<HTMLElement>("[data-lswitch]").forEach((opt) => {
      const ob = opt.getBoundingClientRect();
      const inside = d.x >= ob.left && d.x <= ob.right && d.y >= ob.top && d.y <= ob.bottom;
      opt.classList.toggle("hover", inside);
      if (inside) d.targetListIdx = Number(opt.dataset.lswitch);
    });
  }

  if (panel) {
    const pr = panel.getBoundingClientRect();
    const insidePanel = d.x >= pr.left && d.x <= pr.right && d.y >= pr.top && d.y <= pr.bottom;
    d.overList = insidePanel || d.targetListIdx !== null || (isPhone && d.y > window.innerHeight * 0.45);
    d.overRemove = d.source === "list" && !insidePanel;
    panel.classList.toggle("auc-drop-over", d.overList && d.source === "auction");
    panel.classList.toggle("auc-remove-zone", d.overRemove);
  }
}

function stepDragFrame(): void {
  const d = active;
  if (!d || !d.started || !d.card) return;

  const dx = d.x - d.lastX;
  d.lastX = d.x;
  const tilt = computeTilt(dx, prefersReducedMotion());
  d.card.style.transform = `translate3d(${Math.round(d.x - d.grabX)}px, ${Math.round(d.y - d.grabY)}px, 0) rotate(${tilt.toFixed(2)}deg)`;

  updatePointerTargets(d);

  const scrollBox = $<HTMLElement>("#aucListScroll");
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
  d.card = createCard(d.id, d.source);

  d.wasShut = lpShut();
  if (window.innerWidth <= 720) {
    if (!auction.sheetOpen) {
      auction.sheetOpen = true;
      redraw();
    }
  } else if (d.wasShut) {
    panelState().hidden = false;
    redraw();
  }

  $<HTMLElement>("#lists")?.classList.add("auc-drop-hot");
  updatePointerTargets(d);
  updateGapAndDup(d);
  d.rafId = requestAnimationFrame(stepDragFrame);
}

function flyAndFinish(card: HTMLElement | null, toX: number, toY: number, onDone: () => void): void {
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
    const res = applyItemDrop(lists, cur, reloadAuctionQtyMap(), d.id, d.targetListIdx, d.insertIdx, defaultListName());
    lists.length = 0;
    for (const l of res.lists) lists.push(l);
    setCur(res.cur);
    setQtyMap(res.qtyMap);
    saveOrWarn();

    const itemName = nameIn(liveItem(d.id));
    if (res.outcome.action === "already") {
      const msg = L("Ya está en la lista", "Already in the list");
      showNotice(msg, null);
      announce(msg);
      triggerFlash(d.id);
    } else if (res.outcome.action === "reordered") {
      const msg = L(`«${itemName}» movido.`, `“${itemName}” moved.`);
      showUndo(msg, res.outcome.snapshot);
      announce(msg);
      triggerFlash(d.id);
    } else {
      const msg =
        res.outcome.action === "created"
          ? L(`Lista «${res.outcome.listName}» creada con «${itemName}».`, `List “${res.outcome.listName}” created with “${itemName}”.`)
          : L(`«${itemName}» enviado a la lista.`, `“${itemName}” sent to the list.`);
      showUndo(msg, res.outcome.snapshot);
      announce(msg);
      triggerFlash(d.id);
    }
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
    const res = applyRemove(lists, cur, reloadAuctionQtyMap(), d.id);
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
    flyAndFinish(card, panelRect.left + 16, d.y - d.grabY, () => redraw());
    return;
  }

  clearDropVisuals();
  flyAndFinish(card, originRect.left, originRect.top, () => {
    if (d.wasShut && window.innerWidth > 720) panelState().hidden = true;
    auction.listMenuOpen = false;
    redraw();
  });
}

function handleKbDragKey(e: KeyboardEvent): void {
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
      const res = applyItemDrop(lists, cur, reloadAuctionQtyMap(), job.id, null, job.index, defaultListName());
      lists.length = 0;
      for (const item of res.lists) lists.push(item);
      setCur(res.cur);
      setQtyMap(res.qtyMap);
      saveOrWarn();
      const itemName = nameIn(liveItem(job.id));
      if (res.outcome.action === "already") {
        announce(L("Ya está en la lista", "Already in the list"));
      } else {
        const msg = L(`«${itemName}» enviado a la lista.`, `“${itemName}” sent to the list.`);
        showUndo(msg, res.outcome.snapshot);
        announce(msg);
      }
    } else {
      const res = applyReorder(lists, cur, getQtyMap(), job.id, job.index);
      if (res.outcome.changed) {
        lists.length = 0;
        for (const item of res.lists) lists.push(item);
        setCur(res.cur);
        saveOrWarn();
      }
      announce(L("Soltado en la lista.", "Dropped in list."));
    }
    triggerFlash(job.id);
    redraw();
  }
}

/** Registers pointer & keyboard drag listeners and cross-tab listQty sync once for the Auction page. */
export function initAuctionDrag(): void {
  reloadAuctionQtyMap();

  window.addEventListener("storage", (e) => {
    if (e.key !== "agio-web.listQty" && e.key !== null) return;
    reloadAuctionQtyMap();
    redraw(true);
  });

  document.addEventListener("selectstart", (e) => {
    if (active) e.preventDefault();
  });

  document.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || active) return;
    const target = e.target instanceof Element ? e.target : null;
    if (!target) return;
    if (target.closest("input, select, textarea, a, [data-ladd], [data-qty], [data-lpdel], [data-tolist], [data-close-detail], [data-do]")) {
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
    if (!d.started) {
      if (d.pointerType === "mouse") {
        if (pastThreshold(d.x0, d.y0, d.x, d.y, MOUSE_THRESHOLD)) startDrag(d);
      } else if (pastThreshold(d.x0, d.y0, d.x, d.y, TOUCH_CANCEL_PX)) {
        finishDrag(false);
      }
      return;
    }
    updatePointerTargets(d);
    updateGapAndDup(d);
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

  document.addEventListener("keydown", handleKbDragKey);
}
