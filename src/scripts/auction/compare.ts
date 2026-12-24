// The house comparison of the Auction page: one item in every house of the chosen region. Each other house is downloaded
// here, when the visitor asks for the comparison (the table keeps the order of the house bar, so no row moves).

import { esc } from "@/scripts/lib/dom";
import { L } from "@/scripts/lib/i18n";
import { FACTIONS, TYPES, cash, houseEntry, houseName, indexEntry, live, type House } from "@/scripts/data/live";
import { WAIT, pctCell, rowsOf } from "@/scripts/data/prices";

/** The table of one item in the other houses of the chosen region, or "" while the index or the chosen house is missing. */
export function compareTable(id: number): string {
  const ix = indexEntry().value;
  const here = live.house;
  if (!ix || !here) return "";
  const at = (x: House): number =>
    TYPES.findIndex(([k]) => k === x.type) * 10 +
    FACTIONS.findIndex(([k]) => k === x.faction);
  const rows = ix.houses
    .filter((x) => x.region === here.region)
    .sort((a, b) => at(a) - at(b))
    .map((x) => {
      const e = houseEntry(x);
      const m = e.state === "ok" ? rowsOf(x) : null;
      let cells = `<td>${WAIT}</td>`.repeat(3);
      if (e.state === "error")
        cells = `<td colspan="3" class="bad">${L("No se pudo cargar", "Could not load")}</td>`;
      else if (m) {
        const p = m.get(id) ?? null;
        cells = `<td>${cash(p?.min)}</td><td>${cash(p?.mkt)}</td><td>${pctCell(p)}</td>`;
      }
      return `<tr${x.key === here.key ? ' class="now" aria-current="true"' : ""}><th>${esc(houseName(x))}</th>${cells}</tr>`;
    })
    .join("");
  return `<table class="cmp"><thead><tr><th>${L("Casa", "House")}</th><th>${L("Mínimo", "Lowest")}</th><th>${L("Mercado", "Market")}</th><th>${L("% mercado", "% market")}</th></tr></thead><tbody>${rows}</tbody></table>`;
}
