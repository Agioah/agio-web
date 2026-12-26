// Drag and drop of the items of the open list between its groups, as in the addon: the whole group under the pointer lights up
// and takes the item. The mouse drags after a few pixels; a finger holds the row first, so that the page still scrolls.
// Escape or a cancelled pointer drops nothing. Exports initDrag(), which registers the document listeners once.

import { redraw } from "@/scripts/app/redraw";
import { item } from "@/scripts/lib/icons";
import { liveItem } from "@/scripts/data/catalogue";
import { cur, drop, lists, saveOrWarn } from "./store";

interface Drag {
  id: number;
  row: HTMLElement;
  x: number;
  y: number;
  x0: number;
  y0: number;
  pointer: number;
  at: string | null;
  ghost?: HTMLElement;
  timer?: ReturnType<typeof setTimeout>;
}

let drag: Drag | null = null;

// The group containers under the pointer are marked while an item is carried over them.
const mark = (at: string | null): void => {
  document
    .querySelectorAll<HTMLElement>(".lw-grp[data-at]")
    .forEach((x) =>
      x.classList.toggle("drop", at !== null && x.dataset.at === at),
    );
};

const lift = (): void => {
  if (!drag) return;
  window.getSelection()?.removeAllRanges();
  document.body.classList.add("lw-dragging");
  const ghost = document.createElement("div");
  ghost.className = "ghost";
  ghost.innerHTML = item(liveItem(drag.id));
  document.body.append(ghost);
  drag.ghost = ghost;
  drag.row.classList.add("held");
  follow();
};

const follow = (): void => {
  if (!drag?.ghost) return;
  drag.ghost.style.setProperty("translate", `${drag.x + 12}px ${drag.y + 8}px`);
  const at =
    document
      .elementFromPoint(drag.x, drag.y)
      ?.closest<HTMLElement>("[data-at]")?.dataset.at ?? null;
  drag.at = at === drag.row.dataset.at ? null : at;
  mark(drag.at);
};

const letGo = (put: boolean): void => {
  if (!drag) return;
  const { id, at, ghost, row, timer } = drag;
  drag = null;
  clearTimeout(timer);
  document.body.classList.remove("lw-dragging");
  ghost?.remove();
  row.classList.remove("held");
  mark(null);
  if (!put || !ghost || at === null) return;
  const l = lists[cur];
  drop(l, id);
  l.groups[Number(at)].items.push(id);
  saveOrWarn();
  redraw();
};

/** Registers the drag and drop of the list rows. Call it once when the page starts. */
export function initDrag(): void {
  document.addEventListener("pointerdown", (e) => {
    const target = e.target instanceof Element ? e.target : null;
    const row =
      e.button === 0 && target && !target.closest("button, input")
        ? target.closest<HTMLElement>(".lw-row[data-item]")
        : null;
    if (!row || drag) return;
    drag = {
      id: Number(row.dataset.item),
      row,
      x: e.clientX,
      y: e.clientY,
      x0: e.clientX,
      y0: e.clientY,
      pointer: e.pointerId,
      at: null,
    };
    if (e.pointerType !== "mouse") drag.timer = setTimeout(lift, 300);
  });
  document.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.pointer) return;
    drag.x = e.clientX;
    drag.y = e.clientY;
    if (drag.ghost) return follow();
    if (Math.hypot(drag.x - drag.x0, drag.y - drag.y0) < 6) return;
    if (e.pointerType === "mouse") lift();
    else letGo(false);
  });
  document.addEventListener("pointerup", (e) => {
    if (e.pointerId === drag?.pointer) letGo(true);
  });
  document.addEventListener("pointercancel", () => letGo(false));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") letGo(false);
  });
  document.addEventListener(
    "touchmove",
    (e) => {
      if (drag?.ghost) e.preventDefault();
    },
    { passive: false },
  );
  document.addEventListener("contextmenu", (e) => {
    if (drag) e.preventDefault();
  });
}
