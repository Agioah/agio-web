// The ready-made lists of the Lists page (issue #260): their rows in the left column, and the opened list in the place of an
// own list. Prices are the lowest prices of the house chosen on the page; the copy and save buttons are in page.ts.
//
// Exports: READY (the lists, the cheap dungeon lists first), readyState (the opened list and its DPS variant), readyOf(key),
// readyRow(list, on), readyBox(list), fits(names, parts) and readyNames(list) for the search.

import { money } from "@/scripts/lib/money";
import { esc } from "@/scripts/lib/dom";
import { L, currentLang } from "@/scripts/lib/i18n";
import type { Bilingual } from "@/scripts/lib/types";
import {
  READY_LISTS,
  readyGroups,
  type ReadyGroup,
  type ReadyList,
  type ReadyListItem,
} from "@/data/ready";
import { cash, foldAll, live } from "@/scripts/data/live";
import { priceOf, settled } from "@/scripts/data/prices";
import { item } from "@/scripts/lib/icons";

const nameOf = (o: Bilingual): string => o[currentLang()];

export const READY: readonly ReadyList[] = [...READY_LISTS].sort(
  (x, y) => (y.cheap ? 1 : 0) - (x.cheap ? 1 : 0),
);

export const readyState: { sel: string | null; variant: string } = {
  sel: null,
  variant: "phys",
};

export const readyOf = (key: string | null): ReadyList | null =>
  READY.find((x) => x.key === key) ?? null;

const uniqueIds = (groups: readonly ReadyGroup[]): number[] => [
  ...new Set(groups.flatMap((g) => g.items.map((i) => i.id))),
];

// The unit price of a ready-made item: the lowest price of the chosen house.
const unitOf = (i: ReadyListItem): number | null => priceOf(i.id)?.min ?? null;

// The total of one row: the unit price times the quantity (null while the item has no price).
const rowTotal = (i: ReadyListItem): number | null => {
  const u = unitOf(i);
  return u === null ? null : u * (i.qty || 1);
};

// The sum of groups (an item without a price counts nothing) and how many items have none.
const rSum = (groups: readonly ReadyGroup[]): number =>
  groups.reduce(
    (a, g) =>
      a + g.items.reduce((b, i) => b + (unitOf(i) ?? 0) * (i.qty || 1), 0),
    0,
  );
const rMissing = (groups: readonly ReadyGroup[]): number =>
  groups.reduce(
    (a, g) => a + g.items.filter((i) => unitOf(i) === null).length,
    0,
  );

const readyTotal = (groups: readonly ReadyGroup[]): string =>
  settled(
    `${money(rSum(groups))}${rMissing(groups) ? ` · ${L(`faltan ${rMissing(groups)} precios`, `${rMissing(groups)} prices missing`)}` : ""}`,
  );

// The approximate cost on a row: a dungeon list is all of its groups; the DPS list is a range, Physical or Casters.
export function readyCost(l: ReadyList): string {
  if (live.state !== "ok") return settled("");
  if (l.role !== "dps") return money(rSum(l.groups));
  const a = rSum(readyGroups(l, "phys")),
    b = rSum(readyGroups(l, "magic"));
  return `${money(Math.min(a, b))}–${money(Math.max(a, b))}`;
}

// A search of ";" parts: every part must match one of the names (accents and case ignored, as the examples search).
export const fits = (names: string[], parts: string[]): boolean =>
  parts.every((p) => names.some((n) => foldAll(n).includes(p)));

export const readyNames = (l: ReadyList): string[] => [
  l.name.es,
  l.name.en,
  ...l.groups.flatMap((g) => g.items.flatMap((i) => [i.es, i.en])),
];

/** A row of the left column: the list's name, its approximate cost for the cheap lists, and its number of items. */
export function readyRow(l: ReadyList, on: boolean): string {
  const sub = l.cheap
    ? `<small class="rl-sub">${L("Total", "Total")} ${readyCost(l)}</small>`
    : l.key === "raid_consumes"
      ? `<small class="rl-sub">${L("Ya viene en Agio", "Comes with Agio")}</small>`
      : "";
  return `<button type="button" data-ready="${l.key}" aria-pressed="${on}"><span class="rl-name"><span>${esc(nameOf(l.name))}</span>${sub}</span><small>${uniqueIds(l.groups).length}</small></button>`;
}

const readyGroupBox = (g: ReadyGroup): string =>
  `<div class="rl-group"><div class="rl-gh"><h3>${esc(nameOf(g.name))}</h3><small>${L("Total", "Total")} ${money(rSum([g]))}</small></div>${g.items
    .map(
      (i) =>
        `<div class="rl-row"><span class="it">${item(i)}</span><span class="rl-meta">${i.qty ? `<span>×${i.qty}</span>` : ""}<span>${settled(cash(unitOf(i)))}</span><b>${settled(cash(rowTotal(i)))}</b></span></div>`,
    )
    .join("")}</div>`;

/** The opened ready-made list: read-only, in the place of an own list. Its prices follow the house chosen on the page. */
export function readyBox(l: ReadyList): string {
  const groups = readyGroups(l, readyState.variant);
  const n = uniqueIds(groups).length;
  const variants =
    l.role === "dps"
      ? `<div class="seg" role="group" aria-label="${L("Elige", "Choose")}">${[
          ["phys", L("Físico", "Physical")],
          ["magic", L("Mágico", "Casters")],
        ]
          .map(
            ([k, t]) =>
              `<button type="button" data-rvariant="${k}" aria-pressed="${k === readyState.variant}">${t}</button>`,
          )
          .join("")}</div>`
      : "";
  return `<div class="box rl-box"><div class="list-head"><h2 class="grow rl-title">${esc(nameOf(l.name))}</h2><div class="list-acts"><button class="main" type="button" data-do="rcopy">${L("Copiar para Agio", "Copy for Agio")}</button><button type="button" data-do="rsave">${L("Guardar en mis listas", "Save to my lists")}</button></div></div>
      <div class="rl-tools">${variants}</div>
      <p class="note">${L("En Agio: pestaña Comprar, icono Listas, «Importar como nueva».", "In Agio: Buy tab, Lists icon, «Import as new».")}</p>
      <p class="note">${L(`${n} objetos · total `, `${n} items · total `)}${readyTotal(groups)}</p>
      ${groups.map(readyGroupBox).join("")}
      <div class="rl-back-row"><button class="quiet rl-back" type="button" data-do="rback">← ${L("Listas", "Lists")}</button></div></div>`;
}
