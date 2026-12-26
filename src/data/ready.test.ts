// The ready-made lists (src/data/ready.ts) against the item catalogue (scripts/catalogue/catalogue.json): every id is in the
// catalogue, its two names are the catalogue's, the list and group names are at most 30 characters, the quantities are whole
// and positive. Each problem is one line of the failure message. Also the Copy for Agio text (readyDocument): the names in
// both languages, and that it reads back through the codec.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  cleanName,
  knownOnLive,
  readLists,
  type Resolve,
} from "@/scripts/lists/codec";
import {
  READY_ITEMS,
  READY_LISTS,
  readyDocument,
  type ReadyGroup,
  type ReadyList,
} from "./ready";

type Row = [number, string, string, ...unknown[]];
const catalogue: { items: Row[] } = JSON.parse(
  readFileSync(
    new URL("../../scripts/catalogue/catalogue.json", import.meta.url),
    "utf8",
  ),
);
const byId = new Map(catalogue.items.map((r) => [r[0], r]));

const NAME_LIMIT = 30;
const length = (s: string): number => [...s].length;

function problems(lists: readonly ReadyList[]): string[] {
  const out: string[] = [];
  for (const list of lists) {
    const where = `${list.key}`;
    for (const [lang, name] of Object.entries(list.name)) {
      if (length(name) > NAME_LIMIT)
        out.push(`${where}: list name "${name}" (${lang}) is longer than ${NAME_LIMIT} characters`);
    }
    for (const group of list.groups as readonly ReadyGroup[]) {
      for (const [lang, name] of Object.entries(group.name)) {
        if (length(name) > NAME_LIMIT)
          out.push(`${where}: group name "${name}" (${lang}) is longer than ${NAME_LIMIT} characters`);
      }
      for (const item of group.items) {
        const at = `${where} / ${group.name.en} / id ${item.id}`;
        const row = byId.get(item.id);
        if (!row) {
          out.push(`${at}: not in scripts/catalogue/catalogue.json`);
          continue;
        }
        const [, es, en] = row;
        if (item.es !== es)
          out.push(`${at}: es "${item.es}" is not the catalogue's "${es}"`);
        if (item.en !== en)
          out.push(`${at}: en "${item.en}" is not the catalogue's "${en}"`);
        if (item.qty !== undefined && (!Number.isInteger(item.qty) || item.qty <= 0))
          out.push(`${at}: qty ${item.qty} is not a whole positive number`);
      }
    }
  }
  return out;
}

describe("ready-made lists", () => {
  it("match the catalogue: ids, names, name lengths and quantities", () => {
    expect(problems(READY_LISTS)).toEqual([]);
  });

  it("have every name as cleanName leaves it, at most 30 characters in both languages", () => {
    const bad = READY_LISTS.flatMap((list) =>
      [list.name, ...list.groups.map((g) => g.name)].flatMap((n) =>
        (["es", "en"] as const)
          .filter((lang) => cleanName(n[lang]) !== n[lang] || length(n[lang]) > NAME_LIMIT)
          .map((lang) => `${list.key}: "${n[lang]}" (${lang})`),
      ),
    );
    expect(bad).toEqual([]);
  });
});

const sample: ReadyList = {
  key: "sample",
  kind: "raid",
  name: { es: "Consumibles", en: "Consumables" },
  groups: [
    {
      name: { es: "Frascos", en: "Flasks" },
      items: [
        { id: 13510, es: "Frasco de los Titanes", en: "Flask of the Titans", q: 1, cat: "potion", ref: 240764 },
      ],
    },
    {
      name: { es: "Mágico", en: "Casters" },
      items: [
        { id: 9155, es: "Elixir Arcano", en: "Arcane Elixir", q: 1, cat: "potion", ref: 4846, qty: 2 },
      ],
    },
    {
      name: { es: "Emergencia", en: "Emergency" },
      items: [
        { id: 13446, es: "Poción de curación sublime", en: "Major Healing Potion", q: 1, cat: "potion", ref: 2943, qty: 5 },
      ],
    },
  ],
};

const nothing: Resolve = () => null;
const loaded = () => true;

describe("readyDocument (the Copy for Agio text)", () => {
  it("carries the list and group names in both languages, right after name, on a Spanish page", () => {
    expect(readyDocument(sample, "es")).toBe(
      [
        "{",
        '  "format": "agio-lists",',
        '  "version": 1,',
        '  "lists": [',
        "    {",
        '      "name": "Consumibles",',
        '      "names": {',
        '        "es": "Consumibles",',
        '        "en": "Consumables"',
        "      },",
        '      "items": [],',
        '      "groups": [',
        "        {",
        '          "name": "Frascos",',
        '          "names": {',
        '            "es": "Frascos",',
        '            "en": "Flasks"',
        "          },",
        '          "items": [',
        "            {",
        '              "id": 13510',
        "            }",
        "          ]",
        "        },",
        "        {",
        '          "name": "Mágico",',
        '          "names": {',
        '            "es": "Mágico",',
        '            "en": "Casters"',
        "          },",
        '          "items": [',
        "            {",
        '              "id": 9155,',
        '              "qty": 2',
        "            }",
        "          ]",
        "        },",
        "        {",
        '          "name": "Emergencia",',
        '          "names": {',
        '            "es": "Emergencia",',
        '            "en": "Emergency"',
        "          },",
        '          "items": [',
        "            {",
        '              "id": 13446,',
        '              "qty": 5',
        "            }",
        "          ]",
        "        }",
        "      ]",
        "    }",
        "  ]",
        "}",
      ].join("\n"),
    );
  });

  it("on an English page, name is the English name, names still has both, and every group comes", () => {
    const text = readyDocument(sample, "en");
    expect(text).toContain(
      '      "name": "Consumables",\n      "names": {\n        "es": "Consumibles",\n        "en": "Consumables"\n      },\n',
    );
    const list = JSON.parse(text).lists[0];
    expect(Object.keys(list)).toEqual(["name", "names", "items", "groups"]);
    expect(list.groups.map((g: { name: string }) => g.name)).toEqual(["Flasks", "Casters", "Emergency"]);
    expect(list.groups[1].names).toEqual({ es: "Mágico", en: "Casters" });
    expect(list.groups[1].items).toEqual([{ id: 9155, qty: 2 }]);
  });

  it("reads back through readLists with the names ignored", () => {
    const r = readLists(readyDocument(sample, "es"), knownOnLive, nothing, loaded);
    expect(r).toEqual({
      ok: true,
      out: [
        {
          name: "Consumibles",
          groups: [
            { name: "Frascos", items: [13510] },
            { name: "Mágico", items: [9155] },
            { name: "Emergencia", items: [13446] },
          ],
        },
      ],
      skipped: [],
      shortened: 0,
      qtys: [{ "9155": 2, "13446": 5 }],
    });
  });
});

describe("dungeon lists (one per role, the addon's items)", () => {
  const dungeon = READY_LISTS.filter((l) => l.kind === "dungeon");
  const ids = (l: ReadyList): number[] =>
    l.groups.flatMap((g) => g.items.map((i) => i.id)).sort((a, b) => a - b);

  it("are five, one per role, with the addon's items, the emergency group last", () => {
    expect(dungeon.map((l) => [l.key, ids(l)])).toEqual([
      ["dungeon_healer", [3928, 6149, 9179, 13443, 13931, 14530, 20747]],
      ["dungeon_tank", [3928, 12404, 12643, 13445, 13927, 14530, 250334]],
      ["dungeon_caster", [3928, 9155, 13443, 13931, 14530, 20746]],
      ["dungeon_ranged", [3928, 6149, 9187, 13928, 14530, 15997, 18042]],
      ["dungeon_melee", [3928, 9187, 9206, 12404, 12643, 14530, 20452]],
    ]);
    for (const l of dungeon) {
      expect(l.groups.at(-1)?.name.en, l.key).toBe("Emergency");
      expect(l.groups.at(-1)?.items.map((i) => i.id), l.key).toEqual([3928, 14530]);
    }
  });

  it("copy and read back with every item, in both languages", () => {
    for (const l of READY_LISTS)
      for (const lang of ["es", "en"] as const) {
        const r = readLists(readyDocument(l, lang), knownOnLive, nothing, loaded);
        expect(r.ok, `${l.key} ${lang}`).toBe(true);
        if (r.ok) {
          expect(r.skipped, `${l.key} ${lang}`).toEqual([]);
          expect(r.out[0].groups.flatMap((g) => g.items).length, `${l.key} ${lang}`).toBe(
            l.groups.reduce((n, g) => n + g.items.length, 0),
          );
        }
      }
  });

  it("an item the repo has no reference for has its names and no price", () => {
    const item = READY_ITEMS.get(9206);
    expect(item).toMatchObject({ es: "Elixir de fuerza superior", en: "Elixir of Greater Strength", q: 1, cat: "potion" });
    expect(item).not.toHaveProperty("mkt");
    expect(item).not.toHaveProperty("min");
    expect(READY_ITEMS.get(18042)?.cat).toBeUndefined();
  });
});
