import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { L, renderIn } from "@/scripts/lib/i18n";
import {
  BYTES_MAX,
  GROUPS_MAX,
  ITEMS_MAX,
  LISTS_MAX,
  NAME_MAX,
  type IsKnown,
  type List,
  type Resolve,
  cleanName,
  decodeShare,
  encodeShare,
  exportList,
  foldName,
  knownOnLive,
  newGroup,
  readLists,
  shareHash,
  text,
  tidy,
} from "./codec";

// Expected values were produced by running the original site.js formulas (git commit 0d1c65a) on the same input.
const SAMPLE: List = {
  name: "Gemas ñandú",
  groups: [
    { name: "Piedras", items: [12361, 12364] },
    { name: "Encantamiento", items: [12363] },
  ],
};
const EXPORT_TEXT =
  '{"format":"agio-lists","version":1,"lists":[{"name":"Gemas ñandú","items":[],"groups":[{"name":"Piedras","items":[{"id":12361},{"id":12364}]},{"name":"Encantamiento","items":[{"id":12363}]}]}]}';
const SHARE_HASH =
  "eyJmb3JtYXQiOiJhZ2lvLWxpc3RzIiwidmVyc2lvbiI6MSwibGlzdHMiOlt7Im5hbWUiOiJHZW1hcyDDsWFuZMO6IiwiaXRlbXMiOltdLCJncm91cHMiOlt7Im5hbWUiOiJQaWVkcmFzIiwiaXRlbXMiOlt7ImlkIjoxMjM2MX0seyJpZCI6MTIzNjR9XX0seyJuYW1lIjoiRW5jYW50YW1pZW50byIsIml0ZW1zIjpbeyJpZCI6MTIzNjN9XX1dfV19";

const never: IsKnown = (id): id is number => typeof id === "number" && id > 0;
const alwaysLoaded = () => true;
const nothing: Resolve = () => null;

// The item names of the catalogue, as the site resolves them (folded, either language, first id wins).
const catalogue: { items: [number, string, string][] } = JSON.parse(
  readFileSync(
    new URL("../../../scripts/catalogue/catalogue.json", import.meta.url),
    "utf8",
  ),
);
const byName = new Map<string, number>();
for (const [id, es, en] of catalogue.items) {
  for (const n of [es, en]) {
    const key = foldName(n);
    if (key && !byName.has(key)) byName.set(key, id);
  }
}
const fromCatalogue: Resolve = (name) => byName.get(foldName(name)) ?? null;

const doc = (lists: unknown[]): string =>
  JSON.stringify({ format: "agio-lists", version: 1, lists });

describe("exportList", () => {
  it("produces the same text as the original site.js", () => {
    expect(exportList(SAMPLE)).toBe(EXPORT_TEXT);
  });

  it("reads back to the same list through readLists", () => {
    const r = readLists(exportList(SAMPLE), knownOnLive, nothing, alwaysLoaded);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.skipped).toEqual([]);
    expect(r.out).toEqual([SAMPLE]);
    expect(exportList(r.out[0])).toBe(EXPORT_TEXT);
  });

  it("writes no names for a list saved from a ready-made list (it is an own list then)", () => {
    const saved = tidy(
      {
        name: "Consumibles",
        names: { es: "Consumibles", en: "Consumables" },
        items: [],
        groups: [
          {
            name: "Frascos",
            names: { es: "Frascos", en: "Flasks" },
            items: [{ id: 13510 }],
          },
        ],
      },
      { n: 0 },
      knownOnLive,
    );
    expect(exportList(saved)).toBe(
      '{"format":"agio-lists","version":1,"lists":[{"name":"Consumibles","items":[],"groups":[{"name":"Frascos","items":[{"id":13510}]}]}]}',
    );
  });
});

describe("readLists with names", () => {
  it("reads a text whose lists and groups carry names, and keeps only the name, the groups and the items", () => {
    const text = doc([
      {
        name: "Consumibles",
        names: { es: "Consumibles", en: "Consumables" },
        items: [],
        groups: [
          {
            name: "Frascos",
            names: { es: "Frascos", en: "Flasks" },
            items: [{ id: 13510 }],
          },
        ],
      },
    ]);
    expect(readLists(text, knownOnLive, nothing, alwaysLoaded)).toEqual({
      ok: true,
      out: [
        {
          name: "Consumibles",
          groups: [{ name: "Frascos", items: [13510] }],
        },
      ],
      skipped: [],
      shortened: 0,
      qtys: [{}],
    });
  });
});

describe("shared link", () => {
  it("encodes the export exactly as the original link did", () => {
    expect(encodeShare(EXPORT_TEXT)).toBe(SHARE_HASH);
    expect(shareHash(SAMPLE)).toBe(SHARE_HASH);
  });

  it("decodes a link back to the same export text", () => {
    expect(decodeShare(SHARE_HASH)).toBe(EXPORT_TEXT);
    expect(decodeShare(shareHash(SAMPLE))).toBe(EXPORT_TEXT);
  });

  it("rejects a fragment that is not UTF-8", () => {
    expect(() => decodeShare(btoa(String.fromCharCode(0xff, 0xfe)))).toThrow();
  });

  it("rejects a fragment that is not base64", () => {
    expect(() => decodeShare("@@@")).toThrow();
  });
});

describe("tidy", () => {
  it("trims the name, drops duplicates and counts the unknown items", () => {
    const miss = { n: 0 };
    const l = tidy(
      { name: "  Gemas  ", items: [1, 1, 2, "x", -3, 0, { id: 7 }] },
      miss,
      knownOnLive,
    );
    expect(l.name).toBe("Gemas");
    expect(l.groups).toHaveLength(1);
    expect(l.groups[0].items).toEqual([1, 2, 7]);
    expect(miss.n).toBe(3);
  });

  it("does not count a duplicate as unknown", () => {
    const miss = { n: 0 };
    const l = tidy(
      { items: [1], groups: [{ items: [1, 3] }] },
      miss,
      knownOnLive,
    );
    expect(l.groups).toEqual([
      newGroup([1]),
      { name: L("Grupo", "Group"), items: [3] },
    ]);
    expect(miss.n).toBe(0);
  });

  it("refuses the items that the injected rule refuses", () => {
    const miss = { n: 0 };
    const l = tidy({ items: [1, 2] }, miss, (id): id is number => id === 2);
    expect(l.groups[0].items).toEqual([2]);
    expect(miss.n).toBe(1);
  });

  it("flattens the groups nested in a group into that group, as the addon does", () => {
    const l = tidy(
      {
        name: "A",
        groups: [
          { name: "G1", items: [5] },
          { name: "G2", groups: [{ name: "G3", items: [6] }] },
        ],
      },
      { n: 0 },
      knownOnLive,
    );
    expect(l.groups.map((g) => g.name)).toEqual(["G1", "G2"]);
    expect(l.groups.map((g) => g.items)).toEqual([[5], [6]]);
  });

  it("gives an empty list one empty group and the default name", () => {
    const l = tidy({}, { n: 0 }, never);
    expect(l).toEqual({ name: L("Lista", "List"), groups: [newGroup([])] });
  });

  it("limits the name to NAME_MAX characters", () => {
    expect(NAME_MAX).toBe(30);
    expect(tidy({ name: "a".repeat(40) }, { n: 0 }, never).name).toHaveLength(
      30,
    );
  });
});

describe("text and cleanName", () => {
  it("trims and cuts to NAME_MAX, and falls back when nothing is left", () => {
    expect(text("x".repeat(40), "d")).toHaveLength(30);
    expect(text("   ", "d")).toBe("d");
    expect(text(undefined, "Lista")).toBe("Lista");
  });

  it("removes every pipe, as the addon does", () => {
    expect(cleanName("Telas|Lino|")).toBe("TelasLino");
    expect(text("a|b", "d")).toBe("ab");
  });

  it("turns control characters into spaces and trims them", () => {
    expect(cleanName("\u0007Telas\tLino\n")).toBe("Telas Lino");
  });

  it("cuts by characters, never by half a character", () => {
    expect(cleanName("ñ".repeat(31), 30)).toBe("ñ".repeat(30));
    expect(cleanName("😀".repeat(31), 30)).toBe("😀".repeat(30));
  });

  it("folds accents and case for matching", () => {
    expect(foldName("  Ñandú ")).toBe("nandu");
    expect(foldName("ELIXIR superior")).toBe("elixir superior");
  });
});

describe("readLists", () => {
  it("refuses text that is not an agio-lists version 1 document", () => {
    expect(readLists("{", knownOnLive, nothing, alwaysLoaded)).toEqual({
      ok: false,
      reason: "invalid_json",
    });
    expect(readLists("0", knownOnLive, nothing, alwaysLoaded)).toEqual({
      ok: false,
      reason: "not_agio_lists",
    });
    expect(
      readLists(
        '{"format":"agio-skin","version":1,"lists":[]}',
        knownOnLive,
        nothing,
        alwaysLoaded,
      ),
    ).toEqual({ ok: false, reason: "not_agio_lists" });
    expect(
      readLists(
        '{"format":"agio-lists","version":2,"lists":[]}',
        knownOnLive,
        nothing,
        alwaysLoaded,
      ),
    ).toEqual({ ok: false, reason: "unsupported_version" });
    expect(
      readLists(
        '{"format":"agio-lists","version":1,"lists":{}}',
        knownOnLive,
        nothing,
        alwaysLoaded,
      ),
    ).toEqual({ ok: false, reason: "missing_lists" });
  });

  it("refuses a whole text over LISTS_MAX lists, and keeps exactly LISTS_MAX", () => {
    expect(LISTS_MAX).toBe(100);
    const lists = (n: number) =>
      Array.from({ length: n }, (_, i) => ({
        name: `L${i}`,
        items: [{ id: i + 1 }],
      }));
    expect(readLists(doc(lists(101)), knownOnLive, nothing, alwaysLoaded)).toEqual({
      ok: false,
      reason: "too_many_lists",
    });
    const r = readLists(doc(lists(100)), knownOnLive, nothing, alwaysLoaded);
    expect(r.ok && r.out).toHaveLength(100);
  });

  it("refuses a text over GROUPS_MAX groups or ITEMS_MAX items, at any depth", () => {
    const groups = Array.from({ length: GROUPS_MAX + 1 }, (_, i) => ({
      name: `G${i}`,
      items: [],
    }));
    expect(
      readLists(doc([{ name: "A", groups }]), knownOnLive, nothing, alwaysLoaded),
    ).toEqual({ ok: false, reason: "too_many_groups" });
    const items = Array.from({ length: ITEMS_MAX + 1 }, (_, i) => ({ id: i + 1 }));
    expect(
      readLists(
        doc([{ name: "A", groups: [{ name: "G", items }] }]),
        knownOnLive,
        nothing,
        alwaysLoaded,
      ),
    ).toEqual({ ok: false, reason: "too_many_items" });
  });

  it("refuses a text over BYTES_MAX bytes before reading it", () => {
    expect(BYTES_MAX).toBe(1000000);
    const big = doc([{ name: "A", items: [{ name: "x".repeat(BYTES_MAX) }] }]);
    expect(readLists(big, knownOnLive, nothing, alwaysLoaded)).toEqual({
      ok: false,
      reason: "too_large",
    });
  });

  it("counts the names it cut to NAME_MAX", () => {
    const r = readLists(
      doc([{ name: "n".repeat(NAME_MAX + 5), items: [{ id: 1 }] }]),
      knownOnLive,
      nothing,
      alwaysLoaded,
    );
    expect(r.ok && r.shortened).toBe(1);
    expect(r.ok && r.out[0].name).toHaveLength(NAME_MAX);
  });

  it("names the name-only entries that match no item, in order", () => {
    const r = readLists(
      doc([
        {
          name: "A",
          items: [{ name: "Nada uno" }, { id: 14047 }, { name: "Nada dos" }],
        },
      ]),
      knownOnLive,
      fromCatalogue,
      alwaysLoaded,
    );
    expect(r.ok && r.skipped).toEqual(["Nada uno", "Nada dos"]);
  });

  it("resolves a name-only entry with the injected lookup", () => {
    const r = readLists(
      doc([{ name: "A", items: [{ name: "Frasco de los Titanes" }] }]),
      knownOnLive,
      fromCatalogue,
      alwaysLoaded,
    );
    expect(r.ok && r.out[0].groups[0].items).toEqual([13510]);
  });

  it("asks the player to wait while the names are not loaded", () => {
    const r = readLists(
      doc([{ name: "A", items: [{ name: "Frasco de los Titanes" }] }]),
      knownOnLive,
      fromCatalogue,
      () => false,
    );
    expect(r).toEqual({ ok: false, reason: "catalogue_loading" });
  });

  it("does not need the names for a text of ids", () => {
    const r = readLists(
      doc([{ name: "A", items: [{ id: 14047 }] }]),
      knownOnLive,
      fromCatalogue,
      () => false,
    );
    expect(r.ok).toBe(true);
  });

  it("counts a refused item with no name as '?'", () => {
    const raw = JSON.stringify({
      format: "agio-lists",
      version: 1,
      lists: [{ name: "A", items: [{ id: 1 }, { id: -1 }] }],
    });
    const r = readLists(raw, knownOnLive, nothing, alwaysLoaded);
    expect(r.ok && r.skipped).toEqual(["?"]);
  });
});

describe("knownOnLive", () => {
  it("knows any positive integer id only", () => {
    expect(knownOnLive(12361)).toBe(true);
    expect(knownOnLive(0)).toBe(false);
    expect(knownOnLive(-3)).toBe(false);
    expect(knownOnLive(1.5)).toBe(false);
    expect(knownOnLive("12")).toBe(false);
    expect(knownOnLive(null)).toBe(false);
  });
});

describe("the shared cases (tests/fixtures/agio-lists.json)", () => {
  type Case = {
    name: string;
    text: string;
    expect: {
      ok: boolean;
      reason?: string;
      lists?: { name: string; groups: { name: string; items: number[] }[] }[];
      skipped?: string[];
    };
  };
  const fixture: { cases: Case[] } = JSON.parse(
    readFileSync(
      new URL("../../../tests/fixtures/agio-lists.json", import.meta.url),
      "utf8",
    ),
  );

  it("has the cases the format needs", () => {
    expect(fixture.cases.length).toBeGreaterThanOrEqual(16);
  });

  it.each(fixture.cases.map((c) => [c.name, c] as const))("%s", (_, c) => {
    const r = renderIn("es", () =>
      readLists(c.text, knownOnLive, fromCatalogue, alwaysLoaded),
    );
    if (!c.expect.ok) {
      expect(r).toEqual({ ok: false, reason: c.expect.reason });
      return;
    }
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.out).toEqual(c.expect.lists);
    expect(r.skipped).toEqual(c.expect.skipped ?? []);
  });
});

describe("optional qty in agio-lists v1", () => {
  it("exports qty right after id only when it is an integer from 2 to 9999", () => {
    const l = {
      name: "Raid",
      groups: [{ name: "Pots", items: [13443, 13444, 13446] }],
    };
    expect(exportList(l)).toBe(
      '{"format":"agio-lists","version":1,"lists":[{"name":"Raid","items":[],"groups":[{"name":"Pots","items":[{"id":13443},{"id":13444},{"id":13446}]}]}]}',
    );
    expect(
      exportList(l, { "13443": 5, "13444": 1, "13446": 10000 }),
    ).toBe(
      '{"format":"agio-lists","version":1,"lists":[{"name":"Raid","items":[],"groups":[{"name":"Pots","items":[{"id":13443,"qty":5},{"id":13444},{"id":13446}]}]}]}',
    );
  });

  it("keeps valid qty on import, drops invalid qty while keeping the item, and round-trips", () => {
    const raw = JSON.stringify({
      format: "agio-lists",
      version: 1,
      lists: [
        {
          name: "Consumibles",
          items: [{ id: 13443, qty: 5 }],
          groups: [
            {
              name: "Invalid",
              items: [
                { id: 13444, qty: 0 },
                { id: 13445, qty: 1 },
                { id: 13446, qty: -2 },
                { id: 13510, qty: 2.5 },
                { id: 13511, qty: "5" },
                { id: 13512, qty: null },
                { id: 13513, qty: 10000 },
              ],
            },
          ],
        },
      ],
    });
    const r = renderIn("es", () =>
      readLists(raw, knownOnLive, nothing, alwaysLoaded),
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.qtys).toEqual([{ "13443": 5 }]);
    expect(r.out[0].groups[1].items).toEqual([
      13444, 13445, 13446, 13510, 13511, 13512, 13513,
    ]);
    expect(exportList(r.out[0], r.qtys[0])).toContain('{"id":13443,"qty":5}');
  });
});
