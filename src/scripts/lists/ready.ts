// The ready-made lists of the Lists page: their grouped rows in the left column, compact multi-column item grid per group
// (icon, name, and right-aligned current unit price with % vs market), missing-price handling, and fixed footer with the
// total of one of each item.
//
// Exports: READY, READY_GROUPS, readyState, readyOf(key), shortReadyName(list), readyTotals(list), readyCost(list),
// unitPriceCell(id), fits(names, parts), readyNames(list), readyRow(list, on), readyBox(list).

import { esc } from "@/scripts/lib/dom";
import { L } from "@/scripts/lib/i18n";
import { item } from "@/scripts/lib/icons";
import { money } from "@/scripts/lib/money";
import type { Bilingual } from "@/scripts/lib/types";
import {
  READY_LISTS,
  type ReadyGroup,
  type ReadyList,
  type ReadyListItem,
} from "@/data/ready";
import { cash, foldAll, live } from "@/scripts/data/live";
import { liveItem } from "@/scripts/data/catalogue";
import { pctPrice, priceOf, settled } from "@/scripts/data/prices";

const nameOf = (o: Bilingual): string => L(o.es, o.en);

export const READY: readonly ReadyList[] = [...READY_LISTS].sort(
  (x, y) => (y.cheap ? 1 : 0) - (x.cheap ? 1 : 0),
);

export interface ReadyCategory {
  key: string;
  label: () => string;
  lists: ReadyList[];
}

export const READY_GROUPS: readonly ReadyCategory[] = [
  {
    key: "dungeon",
    label: () => L("Mazmorra", "Dungeon"),
    lists: READY.filter((l) => l.kind === "dungeon"),
  },
  {
    key: "raid",
    label: () => L("Raid", "Raid"),
    lists: READY.filter((l) => l.kind === "raid"),
  },
  {
    key: "pvp",
    label: () => L("PvP", "PvP"),
    lists: READY.filter((l) => l.kind === "pvp"),
  },
  {
    key: "prof",
    label: () => L("Profesiones y utilidades", "Professions and utilities"),
    lists: READY.filter((l) => l.kind === "prof" || l.kind === "bags"),
  },
].filter((g) => g.lists.length > 0);

export const readyState: { sel: string | null } = {
  sel: null,
};

export const readyOf = (key: string | null): ReadyList | null =>
  READY.find((x) => x.key === key) ?? null;

/** Inside its group, removes the repeated "Mazmorra: " / "Dungeon: " prefix and capitalizes the first letter. */
export function shortReadyName(l: ReadyList): string {
  const full = nameOf(l.name);
  const stripped = full.replace(/^(?:Mazmorra|Dungeon):\s*/i, "");
  return stripped.length
    ? stripped.charAt(0).toUpperCase() + stripped.slice(1)
    : full;
}

const uniqueIds = (groups: readonly ReadyGroup[]): number[] => [
  ...new Set(groups.flatMap((g) => g.items.map((i) => i.id))),
];

const unitOf = (id: number): number | null => priceOf(id)?.min ?? null;

/** Totals for a ready list: one of each unique item at its current price. Items without a price count 0 and increment `missing`. */
export function readyTotals(l: ReadyList): {
  count: number;
  total: number;
  missing: number;
} {
  const ids = uniqueIds(l.groups);
  let total = 0;
  let missing = 0;
  for (const id of ids) {
    const u = unitOf(id);
    if (u === null) missing++;
    else total += u;
  }
  return { count: ids.length, total, missing };
}

/** The approximate cost of one of each item in a ready list. */
export function readyCost(l: ReadyList): string {
  if (live.state !== "ok") return settled("");
  return money(readyTotals(l).total);
}

// A search of ";" parts: every part must match one of the names (accents and case ignored).
export const fits = (names: string[], parts: string[]): boolean =>
  parts.every((p) => names.some((n) => foldAll(n).includes(p)));

export const readyNames = (l: ReadyList): string[] => [
  l.name.es,
  l.name.en,
  ...l.groups.flatMap((g) => g.items.flatMap((i) => [i.es, i.en])),
];

/** A row of the left column: short name, optional "In Agio" tag, and item count pill. */
export function readyRow(l: ReadyList, on: boolean): string {
  const tag =
    l.key === "raid_consumes"
      ? `<span class="lw-tag">${L("En Agio", "In Agio")}</span>`
      : "";
  return `<button type="button" class="lw-item" data-ready="${l.key}" aria-pressed="${on}"><span class="lw-item-main"><span class="lw-item-name">${esc(shortReadyName(l))}</span>${tag}</span><small class="lw-cnt">${uniqueIds(l.groups).length}</small></button>`;
}

const pctTag = (id: number): string => {
  const pct = pctPrice(priceOf(id));
  if (live.state !== "ok" || pct === null || pct === 100) return "";
  return ` <span class="lw-pct ${pct <= 100 ? "good" : "bad"}">${pct}%</span>`;
};

/** Unit price (lowest listing) and optional % vs market, or "—" when missing. */
export function unitPriceCell(id: number): string {
  if (live.state !== "ok") return settled("");
  const p = priceOf(id);
  if (!p) return "—";
  return `${cash(p.min)}${pctTag(id)}`;
}

const readyItemRow = (it: ReadyListItem): string => {
  const shown = liveItem(it.id);
  return `<li class="lw-row"><span class="it">${item(shown)}</span><span class="lw-price">${unitPriceCell(it.id)}</span></li>`;
};

const readyGroupSection = (g: ReadyGroup): string =>
  `<section class="lw-grp"><div class="lw-sec"><h3 class="lw-sec-title">${esc(nameOf(g.name))}</h3><small class="lw-grp-cnt">${g.items.length}</small></div><ul class="lw-items">${g.items.map((it) => readyItemRow(it)).join("")}</ul></section>`;

/** The opened ready-made list with icon, name and unit price rows in a responsive grid and fixed footer. */
export function readyBox(l: ReadyList): string {
  const tot = readyTotals(l);
  const missingNote =
    live.state === "ok" && tot.missing > 0
      ? ` · <span class="lw-miss">${L(`${tot.missing} sin precio`, `${tot.missing} without price`)}</span>`
      : "";
  const countText =
    tot.count === 1
      ? L("1 objeto", "1 item")
      : L(`${tot.count} objetos`, `${tot.count} items`);
  return `<div class="lw-detail" data-ready-box="${l.key}">
    <div class="lw-head">
      <button type="button" class="lw-back quiet" data-do="rback" aria-label="${L("Volver a las listas", "Back to lists")}">← ${L("Listas", "Lists")}</button>
      <h2 class="lw-title">${esc(nameOf(l.name))}</h2>
      <div class="lw-acts">
        <button class="main" type="button" data-do="rcopy">${L("Copiar para Agio", "Copy for Agio")}</button>
        <button type="button" class="quiet" data-do="rsave">${L("Guardar en mis listas", "Save to my lists")}</button>
      </div>
    </div>
    <div class="lw-scroll" data-keep="lists-table">
      ${l.groups.map((g) => readyGroupSection(g)).join("")}
    </div>
    <div class="lw-foot">
      <div class="lw-sum" aria-live="polite">
        <span class="lw-count">${countText}${missingNote}</span>
        <span class="lw-toast" data-lw-toast role="status"></span>
        <span class="lw-grand"><span>${L("Total, uno de cada uno", "Total, one of each")}</span> <b>${settled(money(tot.total))}</b></span>
      </div>
      <button class="main lw-foot-copy" type="button" data-do="rcopy">${L("Copiar para Agio", "Copy for Agio")}</button>
    </div>
  </div>`;
}
