// Reusable server picker: one compact button ("US · Normal · Alianza ▾") that opens a popover with region, server type
// and faction. Uses the same stored choice as houseBar (agio-web.house via setHouse in ./live.ts), so prices update
// without a jump and Auction or Prices can adopt it later.
//
// Exports: serverLabel(opt), isServerPickerOpen(), setServerPickerOpen(open), serverPicker(opt), initServerPicker().

import { redraw } from "@/scripts/app/redraw";
import { $, esc } from "@/scripts/lib/dom";
import { L } from "@/scripts/lib/i18n";
import {
  FACTIONS,
  TYPES,
  setHouse,
  type Choice,
  type HouseChoice,
  type HouseOptions,
} from "./live";

let open = false;
let started = false;

const labelIn = (list: readonly Choice[], key: string | undefined): string => {
  if (!key) return "";
  const hit = list.find(([k]) => k === key);
  return hit ? L(hit[1], hit[2]) : key;
};

/** The compact label shown on the trigger button (e.g. "US · Normal · Alianza"). */
export function serverLabel(opt: HouseOptions | null): string {
  if (!opt) return "—";
  const parts = [
    opt.region ? opt.region.toUpperCase() : "",
    labelIn(TYPES, opt.type),
    labelIn(FACTIONS, opt.faction),
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : "—";
}

export const isServerPickerOpen = (): boolean => open;

export function setServerPickerOpen(next: boolean): void {
  open = next;
}

const chevron =
  '<svg class="sp-chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';

const groupMarkup = (
  title: string,
  key: keyof HouseChoice,
  choices: readonly Choice[],
  current: string | undefined,
): string =>
  `<div class="sp-group"><span class="sp-lbl">${esc(title)}</span><div class="sp-seg" role="group" aria-label="${esc(title)}">${choices
    .map(
      ([k, es, en]) =>
        `<button type="button" id="sp-${key}-${esc(k)}" data-sp-pick="${key}:${esc(k)}" aria-pressed="${k === current}">${key === "region" ? esc(en) : L(es, en)}</button>`,
    )
    .join("")}</div></div>`;

/** Renders the single server picker button and (when open) its popover panel. */
export function serverPicker(opt: HouseOptions | null): string {
  if (!opt) return "";
  const regions: Choice[] = opt.regions.map(
    (r): Choice => [r, r.toUpperCase(), r.toUpperCase()],
  );
  const pop = open
    ? `<div class="sp-pop" id="sp-pop" role="dialog" aria-label="${L("Elegir servidor", "Choose server")}">${groupMarkup(L("Región", "Region"), "region", regions, opt.region)}${groupMarkup(L("Tipo de servidor", "Server type"), "type", opt.types, opt.type)}${groupMarkup(L("Casa", "House"), "faction", opt.factions, opt.faction)}</div>`
    : "";
  return `<div class="sp-wrap"><button type="button" id="sp-toggle" class="sp-btn" data-sp-toggle aria-expanded="${open}" aria-controls="sp-pop" aria-label="${L("Servidor", "Server")}: ${esc(serverLabel(opt))}"><span>${esc(serverLabel(opt))}</span>${chevron}</button>${pop}</div>`;
}

/** Registers global click and Escape listeners for the server picker popover. Safe to call once per session. */
export function initServerPicker(): void {
  if (started) return;
  started = true;
  document.addEventListener("click", (e) => {
    const target = e.target instanceof Element ? e.target : null;
    const toggle = target?.closest<HTMLButtonElement>("[data-sp-toggle]");
    if (toggle) {
      open = !open;
      redraw(true);
      if (open) {
        const first =
          $<HTMLButtonElement>('#sp-pop [aria-pressed="true"]') ??
          $<HTMLButtonElement>("#sp-pop button");
        first?.focus({ preventScroll: true });
      } else {
        $<HTMLButtonElement>("[data-sp-toggle]")?.focus({
          preventScroll: true,
        });
      }
      return;
    }
    const pick = target?.closest<HTMLButtonElement>("[data-sp-pick]");
    if (pick) {
      const raw = pick.dataset.spPick ?? "";
      const sep = raw.indexOf(":");
      if (sep > 0) {
        const key = raw.slice(0, sep) as keyof HouseChoice;
        const val = raw.slice(sep + 1);
        setHouse(key, val);
      }
      return;
    }
    if (open && !target?.closest(".sp-wrap")) {
      open = false;
      redraw(true);
    }
  });
  document.addEventListener("keydown", (e) => {
    if (!open || e.key !== "Escape") return;
    open = false;
    redraw(true);
    $<HTMLButtonElement>("[data-sp-toggle]")?.focus({ preventScroll: true });
  });
}
