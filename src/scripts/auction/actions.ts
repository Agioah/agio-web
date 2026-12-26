// Shared Auction list actions: hidden quantity storage sync ("listQty"), undo bar (5 s),
// screen-reader announcements, row flash, animated total count-up (sum of ONE of each item),
// quick-add (never adds a quantity), and remove.

import { redraw } from "@/scripts/app/redraw";
import { $, esc } from "@/scripts/lib/dom";
import { L, nameIn } from "@/scripts/lib/i18n";
import { liveItem } from "@/scripts/data/catalogue";
import { cash } from "@/scripts/data/live";
import { priceOf } from "@/scripts/data/prices";
import type { List } from "@/scripts/lists/codec";
import { cur, lists, saveOrWarn, setCur } from "@/scripts/lists/store";
import { applyItemDrop, applyRemove, type ListSnapshot } from "./drag-logic";
import { cloneQtyMap, loadQtyMap, saveQtyMap, type QtyMap } from "./qty";
import { auction } from "./state";

const UNDO_MS = 5000;
const COUNT_MS = 280;

let qtyMap: QtyMap | null = null;
let undoTimer: ReturnType<typeof setTimeout> | null = null;
let countRaf = 0;

export function getQtyMap(): QtyMap {
  if (!qtyMap) qtyMap = loadQtyMap();
  return qtyMap;
}

export function reloadAuctionQtyMap(): QtyMap {
  qtyMap = loadQtyMap();
  return qtyMap;
}

export function setQtyMap(next: QtyMap): void {
  qtyMap = next;
  saveQtyMap(next);
}

export const prefersReducedMotion = (): boolean =>
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function defaultListName(): string {
  return L("Mi lista", "My list");
}

/** Sums ONE of each item in the list at the given price lookup. */
export function singleTotals(
  l: List,
  lookup: (id: number) => number | null,
): { sum: number; missing: number } {
  let sum = 0;
  let missing = 0;
  for (const g of l.groups) {
    for (const id of g.items) {
      const p = lookup(id);
      if (p === null) missing++;
      else sum += p;
    }
  }
  return { sum, missing };
}

export function currentTotal(): number {
  const l = lists[cur] as List | undefined;
  if (!l) return 0;
  return singleTotals(l, (id) => priceOf(id)?.min ?? null).sum;
}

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

export function showNotice(message: string, snapshot: ListSnapshot | null): void {
  auction.undo = { message, snapshot };
  clearTimeout(undoTimer ?? undefined);
  undoTimer = setTimeout(() => {
    auction.undo = null;
    document.querySelectorAll<HTMLElement>(".auc-undo").forEach((el) => {
      el.hidden = true;
    });
  }, UNDO_MS);
}

/** Renders the undo/status bar for desktop (inside the list panel) or phone (fixed). */
export function renderUndoBar(variant: "desk" | "phone"): string {
  const u = auction.undo;
  const cls =
    variant === "phone"
      ? `auc-undo auc-undo-phone${auction.sheetOpen ? " sheet-open" : ""}`
      : "auc-undo auc-undo-desk";
  const undoBtn = u?.snapshot
    ? `<button type="button" class="auc-undo-btn" data-auc-undo="1">${L("Deshacer", "Undo")}</button>`
    : "";
  return `<div class="${cls}" role="status" aria-live="polite"${u ? "" : " hidden"}>
    <span class="auc-undo-msg">${u ? esc(u.message) : ""}</span>
    ${undoBtn}
  </div>`;
}

export function showUndo(message: string, snapshot: ListSnapshot): void {
  showNotice(message, snapshot);
}

export function applyUndoNow(): void {
  if (!auction.undo?.snapshot) return;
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

export function animateTotalCountUp(from: number, to: number): void {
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

export function triggerFlash(id: number): void {
  auction.flashId = id;
  setTimeout(() => {
    if (auction.flashId === id) auction.flashId = null;
    document.querySelectorAll(".auc-flash").forEach((el) => el.classList.remove("auc-flash"));
  }, 650);
}

/** Quick add via "+" button on a row (creates "Mi lista" when none exists; never adds quantity). */
export function quickAddItem(id: number): void {
  const prevTotal = currentTotal();
  const res = applyItemDrop(lists, cur, reloadAuctionQtyMap(), id, null, null, defaultListName());
  if (res.outcome.action === "already") {
    const msg = L("Ya está en la lista", "Already in the list");
    showNotice(msg, null);
    announce(msg);
    triggerFlash(id);
    redraw();
    return;
  }
  lists.length = 0;
  for (const l of res.lists) lists.push(l);
  setCur(res.cur);
  setQtyMap(res.qtyMap);
  saveOrWarn();
  const itemName = nameIn(liveItem(id));
  const msg = L(
    `«${itemName}» agregado a «${res.outcome.listName}».`,
    `“${itemName}” added to “${res.outcome.listName}”.`,
  );
  showUndo(msg, res.outcome.snapshot);
  announce(msg);
  triggerFlash(id);
  redraw();
  animateTotalCountUp(prevTotal, currentTotal());
}

/** Removes an item from the active list and clears its stored quantity, with Undo restoring both. */
export function removeListItem(id: number): void {
  const prevTotal = currentTotal();
  const res = applyRemove(lists, cur, reloadAuctionQtyMap(), id);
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
