// The items of the public pages: the catalogue by id (names in both languages, quality, class, subclass and icon), the
// item of an unknown id, and the auction categories with their counts. The catalogue is the items file the index names
// (see ./live.ts).
//
// Exports: catalogue(), catalogueLoaded(), itemIdByName(name), liveItem(id), CATS, catOf(item), inLiveCat(item, key),
// catCounts(rows).

import { READY_ITEMS } from "@/data/ready";
import { ITEMS } from "@/data/sample";
import { foldName } from "@/scripts/lists/codec";
import { itemsEntry, live, type LiveItem, type Price } from "./live";

// The catalogue by id: names in both languages, quality, class and subclass, and the icon of its kind.
const TRADE_GLYPH: Record<number, string> = {
  5: "cloth",
  6: "leather",
  7: "metal",
  9: "herb",
  10: "element",
  11: "gem",
  12: "enchant",
};

export function catalogue(): Map<number, LiveItem> | null {
  if (live.catalogue) return live.catalogue;
  const e = itemsEntry();
  if (e.state !== "ok" || !e.value) return null;
  // An items file from before the icon column has 7 fields per row: its icon is 0.
  live.catalogue = new Map(
    e.value.items.map(
      ([id, es, en, q, lvl, cls, sub, fdid]): [number, LiveItem] => [
        id,
        {
          id,
          es,
          en,
          q,
          lvl,
          cls,
          sub,
          icon: fdid || 0,
          cat: cls === 0 ? "potion" : cls === 7 ? TRADE_GLYPH[sub] : undefined,
        },
      ],
    ),
  );
  return live.catalogue;
}

/** Whether the catalogue is loaded: until then no name is known. */
export function catalogueLoaded(): boolean {
  return catalogue() !== null;
}

// The ids already reported as missing from the catalogue: each one is logged once.
const missing = new Set<number>();

/** An item of the public pages. An id with no entry shows its number and a generic icon. An id the loaded catalogue does not
 * have is logged once (its id only) and the page goes on. */
export function liveItem(id: number): LiveItem {
  const cat = catalogue();
  const known = cat?.get(id);
  if (known) return known;
  if (cat && !missing.has(id)) {
    missing.add(id);
    console.warn("agio: item id not in the catalogue", id);
  }
  return (
    READY_ITEMS.get(id) ??
    ITEMS.find((i) => i.id === id) ?? {
      id,
      es: `Objeto ${id}`,
      en: `Item ${id}`,
      q: 1,
      cat: undefined,
      cls: undefined,
      sub: undefined,
    }
  );
}

// The ids by folded name, in both languages, built once for the loaded catalogue (the first id of a name wins).
let names: { of: Map<number, LiveItem> | null; ids: Map<string, number> } = {
  of: null,
  ids: new Map(),
};

/** The item id of an exact name (accents and case ignored) in either language, or null when no item has it or the catalogue
 * is not loaded yet. */
export function itemIdByName(name: string): number | null {
  const cat = catalogue();
  if (!cat) return null;
  if (names.of !== cat) {
    const ids = new Map<string, number>();
    for (const i of cat.values()) {
      for (const n of [i.es, i.en]) {
        const key = foldName(n);
        if (key && !ids.has(key)) ids.set(key, i.id);
      }
    }
    names = { of: cat, ids };
  }
  return names.ids.get(foldName(name)) ?? null;
}

// The auction categories of the public page: the game's item class and subclass numbers (Item.csv), checked against the item
// names. Each subcategory is [es, en, class, subclasses]; an item belongs to the first one that lists its class and subclass.
// Items of none of them are found by search, or under best sellers.
type SubCat = readonly [
  es: string,
  en: string,
  cls: number,
  subs: readonly number[],
];
type Cat = readonly [es: string, en: string, subs: readonly SubCat[]];
export const CATS: readonly Cat[] = [
  [
    "Armas",
    "Weapons",
    [
      ["Espadas", "Swords", 2, [7, 8]],
      ["Hachas", "Axes", 2, [0, 1]],
      ["Mazas", "Maces", 2, [4, 5]],
      ["Dagas", "Daggers", 2, [15]],
      ["Armas de asta y bastones", "Polearms and staves", 2, [6, 10]],
      ["Arcos y armas de fuego", "Bows and guns", 2, [2, 3, 18]],
      ["Varitas", "Wands", 2, [19]],
      ["Otras armas", "Other weapons", 2, [13, 14, 16, 20]],
      ["Munición", "Ammunition", 6, [2, 3]],
    ],
  ],
  [
    "Armaduras",
    "Armor",
    [
      ["Telas", "Cloth", 4, [1]],
      ["Cuero", "Leather", 4, [2]],
      ["Mallas", "Mail", 4, [3]],
      ["Placas", "Plate", 4, [4]],
      ["Escudos y reliquias", "Shields and relics", 4, [6, 7, 8, 9]],
      ["Otras armaduras", "Other armor", 4, [0, 5]],
    ],
  ],
  [
    "Contenedores",
    "Containers",
    [
      ["Bolsas", "Bags", 1, [0]],
      ["Bolsas especiales", "Special bags", 1, [1, 2, 3, 11]],
      ["Carcajes", "Quivers", 11, [2, 3]],
    ],
  ],
  [
    "Consumibles",
    "Consumables",
    [
      ["Pociones", "Potions", 0, [1]],
      ["Elixires", "Elixirs", 0, [2]],
      ["Frascos", "Flasks", 0, [3]],
      ["Pergaminos", "Scrolls", 0, [4]],
      ["Comida y bebida", "Food and drink", 0, [5]],
      ["Potenciadores", "Enhancements", 0, [6]],
      ["Vendas", "Bandages", 0, [7]],
      ["Otros consumibles", "Other consumables", 0, [0, 8, 14]],
    ],
  ],
  [
    "Objetos de comercio",
    "Trade goods",
    [
      ["Piezas y explosivos", "Parts and explosives", 7, [1]],
      ["Telas", "Cloth", 7, [5]],
      ["Cuero", "Leather", 7, [6]],
      ["Metal y piedra", "Metal and stone", 7, [7]],
      ["Carne", "Meat", 7, [8]],
      ["Hierbas", "Herbs", 7, [9]],
      ["Elementales", "Elemental", 7, [10]],
      ["Gemas", "Gems", 7, [11]],
      ["Encantamiento", "Enchanting", 7, [12]],
    ],
  ],
  [
    "Recetas",
    "Recipes",
    [
      ["Peletería", "Leatherworking", 9, [1]],
      ["Sastrería", "Tailoring", 9, [2]],
      ["Ingeniería", "Engineering", 9, [3]],
      ["Herrería", "Blacksmithing", 9, [4]],
      ["Cocina", "Cooking", 9, [5]],
      ["Alquimia", "Alchemy", 9, [6]],
      ["Primeros auxilios", "First aid", 9, [7]],
      ["Encantamiento", "Enchanting", 9, [8]],
      ["Pesca", "Fishing", 9, [9]],
      ["Libros y otras", "Books and others", 9, [0]],
    ],
  ],
  [
    "Misceláneo",
    "Miscellaneous",
    [
      ["Llaves", "Keys", 13, [0]],
      ["Objetos de misión", "Quest items", 12, [0]],
      ["Varios", "Miscellaneous", 15, [0, 1, 2, 3, 4, 5]],
      ["Reactivos", "Reagents", 5, [0]],
    ],
  ],
];
const CAT_AT = new Map<string, string>();
CATS.forEach(([, , subs], g) =>
  subs.forEach(([, , cls, list], s) =>
    list.forEach((sub) => {
      if (!CAT_AT.has(`${cls}/${sub}`))
        CAT_AT.set(`${cls}/${sub}`, `${g}/${s}`);
    }),
  ),
);

/** The category key ("group" or "group/sub") of an item, or null when it has none. */
export const catOf = (i: LiveItem): string | null =>
  CAT_AT.get(`${i.cls}/${i.sub}`) ?? null;

/** Whether an item is in a category key ("group" or "group/sub"). */
export function inLiveCat(i: LiveItem, key: string): boolean {
  const k = catOf(i);
  return (
    k !== null && (key.includes("/") ? k === key : k.startsWith(`${key}/`))
  );
}

/** Items on sale in the house per category: the groups and the subcategories. */
export function catCounts(m: Map<number, Price>): Map<string, number> {
  const n = new Map<string, number>();
  for (const id of m.keys()) {
    const k = catOf(liveItem(id));
    if (k === null) continue;
    const g = k.split("/")[0];
    n.set(g, (n.get(g) ?? 0) + 1);
    n.set(k, (n.get(k) ?? 0) + 1);
  }
  return n;
}
