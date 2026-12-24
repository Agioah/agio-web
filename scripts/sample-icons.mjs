// The icons of the prototype's sample data: the home page's example items and the ready-made lists. Their ids are read by
// running the prototype's sample files in an empty sandbox; their icon FileDataIDs come from scripts/catalogue.json. The build
// bakes this small map into the page, so the page never downloads the catalogue just to show these few icons.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { runInNewContext } from "node:vm";

/**
 * Returns the item ids of the sample data in prototype/data.js and prototype/ready-data.js.
 * @param {string} prototypeDir
 * @returns {number[]}
 */
export function sampleItemIds(prototypeDir) {
  const source = ["data.js", "ready-data.js"]
    .map((name) => readFileSync(join(prototypeDir, name), "utf8"))
    .join("\n");
  const ids = runInNewContext(
    `${source}\n;[...ITEMS.map((i) => i.id), ...READY_LISTS.flatMap((l) => l.groups.flatMap((g) => g.items.map((i) => i.id)))]`,
    {},
  );
  return [...new Set(ids)]
    .filter((id) => Number.isInteger(id) && id > 0)
    .sort((a, b) => a - b);
}

/**
 * Maps each of the given item ids to its icon FileDataID in the catalogue. Ids without an icon, or missing from the catalogue, are left out.
 * @param {unknown[][]} catalogueRows rows of scripts/catalogue.json: [id, es, en, quality, level, class, subclass, icon]
 * @param {number[]} ids
 * @returns {Map<number, number>}
 */
export function sampleIcons(catalogueRows, ids) {
  const wanted = new Set(ids);
  const icons = new Map();
  for (const row of catalogueRows) {
    const [id, , , , , , , icon] = row;
    if (wanted.has(id) && Number.isInteger(icon) && icon > 0)
      icons.set(id, icon);
  }
  return icons;
}
