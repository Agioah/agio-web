// In-place item detail rendered directly underneath the clicked Auction row.
// Zero inline style attributes so strict CSP passes cleanly.

import { pageHref } from "@/scripts/app/view";
import { esc } from "@/scripts/lib/dom";
import { L, nameIn } from "@/scripts/lib/i18n";
import { icon } from "@/scripts/lib/icons";
import { liveItem } from "@/scripts/data/catalogue";
import { cash, hoursAgo, num } from "@/scripts/data/live";
import { pctCell, pctPrice, priceOf, settled } from "@/scripts/data/prices";
import type { List } from "@/scripts/lists/codec";
import { cur, has, lists } from "@/scripts/lists/store";
import { compareTable } from "./compare";
import { auction, type ChartPeriod } from "./state";

const PERIODS: readonly ChartPeriod[] = ["24h", "7d", "30d"];

// Builds a clean SVG price-levels chart from the snapshot (lowest vs market vs period reference bands).
function priceLevelsChart(min: number | null, mkt: number | null, period: ChartPeriod): string {
  if (min === null || mkt === null || (min <= 0 && mkt <= 0)) {
    return `<div class="auc-chart-empty">${L("Sin datos de precio para graficar.", "No price data to chart.")}</div>`;
  }
  const w = 480;
  const h = 112;
  const padX = 16;
  const padY = 18;
  const span = period === "24h" ? 0.08 : period === "7d" ? 0.14 : 0.22;
  const lowBand = Math.max(1, Math.round(mkt * (1 - span)));
  const highBand = Math.round(mkt * (1 + span));
  const lo = Math.min(min, mkt, lowBand) * 0.92;
  const hi = Math.max(min, mkt, highBand) * 1.08;
  const range = Math.max(1, hi - lo);
  const yOf = (v: number): number =>
    Math.round((h - padY - ((v - lo) / range) * (h - padY * 2)) * 10) / 10;

  const yMkt = yOf(mkt);
  const yMin = yOf(min);
  const yHigh = yOf(highBand);
  const yLow = yOf(lowBand);
  const pct = pctPrice({ min, mkt, listings: 0, sales: 0, asOf: 0 });
  const barW = w - padX * 2;
  const minLineEnd = w - padX;
  const xMinDot = Math.round(padX + barW * 0.78);
  const areaPath = `M${padX},${yHigh} L${minLineEnd},${yHigh} L${minLineEnd},${yLow} L${padX},${yLow} Z`;
  const priceLine = `M${padX},${yMkt} L${Math.round(padX + barW * 0.42)},${yMkt} L${Math.round(padX + barW * 0.6)},${Math.round((yMkt + yMin) / 2)} L${xMinDot},${yMin} L${minLineEnd},${yMin}`;
  const isGood = pct === null || pct <= 100;

  return `<svg class="auc-chart-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${L("Niveles de precio actual y mercado", "Current lowest and market price levels")}">
    <path class="auc-chart-band" d="${areaPath}"/>
    <line class="auc-chart-mkt" x1="${padX}" y1="${yMkt}" x2="${minLineEnd}" y2="${yMkt}"/>
    <path class="auc-chart-line ${isGood ? "good" : "bad"}" d="${priceLine}"/>
    <circle class="auc-chart-dot ${isGood ? "good" : "bad"}" cx="${xMinDot}" cy="${yMin}" r="4.5"/>
    <text class="auc-chart-lbl" x="${padX}" y="${Math.max(12, yMkt - 6)}">${L("Mercado", "Market")}</text>
    <text class="auc-chart-lbl right ${isGood ? "good" : "bad"}" x="${minLineEnd}" y="${Math.min(h - 4, Math.max(12, yMin - 7))}">${L("Mínimo", "Lowest")}${pct !== null ? ` (${pct}%)` : ""}</text>
  </svg>`;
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
    [L("Ventas por día", "Sales per day"), settled(num(p?.sales))],
    [
      L("Dato", "Data"),
      settled(
        p
          ? L(`hace ${hoursAgo(p.asOf)} h`, `${hoursAgo(p.asOf)} h ago`)
          : L("sin precio en esta casa", "no price in this house"),
      ),
    ],
  ];

  const periodBtns = PERIODS.map(
    (k) =>
      `<button type="button" class="auc-period-btn" data-period="${k}" aria-pressed="${auction.chartPeriod === k}">${k}</button>`,
  ).join("");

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
    <div class="auc-chart-box">
      <div class="auc-chart-bar">
        <span class="auc-chart-note">${L("Niveles de precio (captura actual)", "Price levels (current snapshot)")}</span>
        <div class="auc-periods" role="group" aria-label="${L("Período", "Period")}">${periodBtns}</div>
      </div>
      ${settled(priceLevelsChart(p?.min ?? null, p?.mkt ?? null, auction.chartPeriod))}
    </div>
    <dl class="auc-facts">${facts.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join("")}</dl>
    <div class="auc-detail-more">
      <div class="auc-detail-cmp">
        <h3>${L("Otras casas de la región", "Other houses of the region")}</h3>
        ${other}
      </div>
      <div class="auc-detail-links">
        <a class="btn" href="${pageHref("listas")}">${L("Abrir listas de compra", "Open buy lists")}</a>
      </div>
    </div>
  </div>`;
}
