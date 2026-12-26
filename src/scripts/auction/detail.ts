// In-place item detail rendered directly underneath the clicked Auction row.
// Shows real snapshot figures and (on demand) one unified full-width house comparison table.
// Zero inline style attributes so strict CSP passes cleanly.

import { pageHref } from "@/scripts/app/view";
import { esc } from "@/scripts/lib/dom";
import { L, nameIn } from "@/scripts/lib/i18n";
import { icon } from "@/scripts/lib/icons";
import { liveItem } from "@/scripts/data/catalogue";
import { cash, hoursAgo, locale, num } from "@/scripts/data/live";
import { pctCell, priceOf, settled } from "@/scripts/data/prices";
import type { List } from "@/scripts/lists/codec";
import { cur, has, lists } from "@/scripts/lists/store";
import { compareTable } from "./compare";
import { auction } from "./state";

function formatAsOf(hour: number): string {
  const ago = hoursAgo(hour);
  const when = new Date(hour * 36e5).toLocaleString(locale(), {
    dateStyle: "medium",
    timeStyle: "short",
  });
  const short = L(`hace ${ago} h`, `${ago} h ago`);
  const full = esc(`${short} (${when})`);
  return `<span class="auc-asof" title="${full}" aria-label="${full}">${esc(short)}</span>`;
}

/** Renders the expanded detail panel for an item inside the Auction rows list. */
export function renderDetail(id: number): string {
  const i = liveItem(id);
  const p = priceOf(id);
  const l = (lists[cur] as List | undefined) ?? null;
  const inList = Boolean(l && has(l, id));
  const nm = esc(nameIn(i));
  const ln = esc(l?.name ?? "");
  const addText = inList
    ? `${L(`En «${ln}»`, `In “${ln}”`)}<span class="auc-sr">${L(", quitar", ", remove")}</span>`
    : l
      ? L(`Agregar a «${ln}»`, `Add to “${ln}”`)
      : L("Agregar a una lista", "Add to a list");

  const facts: [string, string][] = [
    [L("Mínimo actual", "Current lowest"), settled(cash(p?.min))],
    [L("Mercado", "Market"), settled(cash(p?.mkt))],
    [L("% del mercado", "% of market"), settled(pctCell(p))],
    [L("Ofertas", "Offers"), settled(num(p?.listings, 0))],
    [L("Ventas por día", "Sales per day"), settled(num(p?.sales, 0))],
    [
      L("Dato", "Data"),
      settled(
        p
          ? formatAsOf(p.asOf)
          : L("sin precio en esta casa", "no price in this house"),
      ),
    ],
  ];

  const other = auction.compareOn
    ? compareTable(id)
    : `<button type="button" class="auc-cmp-btn" data-do="compare">${L("Comparar con las otras casas de la región", "Compare with the other houses of the region")}</button>`;

  return `<div class="auc-detail" id="detail" role="region" aria-label="${nm}">
    <div class="auc-detail-head">
      <div class="auc-detail-it">${icon(i)}<h2 class="q${i.q}n">${nm}</h2></div>
      <div class="auc-detail-actions">
        <button class="main auc-detail-add" type="button" data-tolist="${id}">${addText}</button>
        <button type="button" class="quiet auc-detail-close" data-close-detail="1" aria-label="${L("Cerrar detalle", "Close details")}">×</button>
      </div>
    </div>
    <dl class="auc-facts">${facts.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join("")}</dl>
    <div class="auc-detail-cmp">
      <div class="auc-detail-cmp-head">
        <h3>${L("Otras casas de la región", "Other houses of the region")}</h3>
        <a class="btn auc-detail-link" href="${pageHref("listas")}">${L("Abrir listas de compra", "Open buy lists")}</a>
      </div>
      ${other}
    </div>
  </div>`;
}
