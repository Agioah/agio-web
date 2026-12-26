// Unified full-width house comparison table for the Auction page: one item across every house
// of the chosen region. The visible house comes first and is marked, the cheapest loaded house
// is marked as well, and each row includes a proportional SVG bar (zero inline style attributes).

import { esc } from "@/scripts/lib/dom";
import { L } from "@/scripts/lib/i18n";
import { FACTIONS, TYPES, cash, houseEntry, houseName, indexEntry, live, type House } from "@/scripts/data/live";
import { WAIT, pctCell, rowsOf } from "@/scripts/data/prices";

function regionHouses(): { houses: House[]; here: House } | null {
  const ix = indexEntry().value;
  const here = live.house;
  if (!ix || !here) return null;
  const at = (x: House): number =>
    TYPES.findIndex(([k]) => k === x.type) * 10 +
    FACTIONS.findIndex(([k]) => k === x.faction);
  const houses = ix.houses
    .filter((x) => x.region === here.region)
    .sort((a, b) => {
      if (a.key === here.key) return -1;
      if (b.key === here.key) return 1;
      return at(a) - at(b);
    });
  return { houses, here };
}

/** Proportional SVG bar width (0–100) for a lowest price relative to the maximum in the table. */
export function compareBarWidth(min: number, maxMin: number): number {
  if (min <= 0 || maxMin <= 0) return 0;
  return Math.max(4, Math.min(100, Math.round((min / maxMin) * 100)));
}

/** Unified full-width table comparing one item across every house in the chosen region. */
export function compareTable(id: number): string {
  const ctx = regionHouses();
  if (!ctx) return "";

  const loadedMins = ctx.houses
    .map((x) => {
      const e = houseEntry(x);
      const p = e.state === "ok" ? rowsOf(x)?.get(id) ?? null : null;
      return p && p.min > 0 ? p.min : null;
    })
    .filter((v): v is number => v !== null);

  const maxMin = loadedMins.length ? Math.max(...loadedMins) : 0;
  const bestMin = loadedMins.length >= 2 ? Math.min(...loadedMins) : 0;

  const lblLowest = L("Mínimo", "Lowest");
  const lblMarket = L("Mercado", "Market");
  const lblPct = L("% mercado", "% market");

  const rows = ctx.houses
    .map((x) => {
      const e = houseEntry(x);
      const m = e.state === "ok" ? rowsOf(x) : null;
      const p = m ? m.get(id) ?? null : null;
      const isHere = x.key === ctx.here.key;
      const isBest = Boolean(bestMin > 0 && p && p.min === bestMin);
      const rowCls = [isHere ? "is-now" : "", isBest ? "is-best" : ""].filter(Boolean).join(" ");

      const badges = [
        isHere ? `<span class="auc-cmp-tag is-now">${L("Actual", "Current")}</span>` : "",
        isBest ? `<span class="auc-cmp-tag is-best">${L("Más barata", "Cheapest")}</span>` : "",
      ]
        .filter(Boolean)
        .join("");

      const barW = p ? compareBarWidth(p.min, maxMin) : 0;
      const barSvg = `<svg class="auc-cmp-bar" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true"><rect class="auc-cmp-track" width="100" height="8" rx="4"/>${barW > 0 ? `<rect class="auc-cmp-fill" width="${barW}" height="8" rx="4"/>` : ""}</svg>`;

      let dataCells: string;
      if (e.state === "error") {
        dataCells = `<td colspan="4" class="auc-cmp-err bad">${L("No se pudo cargar", "Could not load")}</td>`;
      } else if (!m) {
        dataCells = `<td class="auc-cmp-bar-cell">${barSvg}</td><td class="auc-cmp-num"><span class="auc-cmp-lbl">${lblLowest}</span>${WAIT}</td><td class="auc-cmp-num"><span class="auc-cmp-lbl">${lblMarket}</span>${WAIT}</td><td class="auc-cmp-num"><span class="auc-cmp-lbl">${lblPct}</span>${WAIT}</td>`;
      } else {
        dataCells = `<td class="auc-cmp-bar-cell">${barSvg}</td><td class="auc-cmp-num"><span class="auc-cmp-lbl">${lblLowest}</span>${cash(p?.min)}</td><td class="auc-cmp-num"><span class="auc-cmp-lbl">${lblMarket}</span>${cash(p?.mkt)}</td><td class="auc-cmp-num"><span class="auc-cmp-lbl">${lblPct}</span>${pctCell(p)}</td>`;
      }

      return `<tr${rowCls ? ` class="${rowCls}"` : ""}${isHere ? ' aria-current="true"' : ""}>
        <th scope="row" class="auc-cmp-house"><span class="auc-cmp-name">${esc(houseName(x))}</span>${badges ? `<span class="auc-cmp-tags">${badges}</span>` : ""}</th>
        ${dataCells}
      </tr>`;
    })
    .join("");

  return `<table class="auc-cmp-table">
    <thead>
      <tr>
        <th scope="col">${L("Casa", "House")}</th>
        <th scope="col" class="auc-cmp-bar-col"><span class="auc-sr">${L("Comparación visual", "Visual comparison")}</span></th>
        <th scope="col" class="auc-cmp-num">${lblLowest}</th>
        <th scope="col" class="auc-cmp-num">${lblMarket}</th>
        <th scope="col" class="auc-cmp-num">${lblPct}</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>`;
}
