import { describe, expect, it } from "vitest";
import { L } from "@/scripts/lib/i18n";
import {
  LISTS_MAX,
  NAME_MAX,
  type IsKnown,
  type List,
  decodeShare,
  encodeShare,
  exportList,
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

describe("exportList", () => {
  it("produces the same text as the original site.js", () => {
    expect(exportList(SAMPLE)).toBe(EXPORT_TEXT);
  });

  it("reads back to the same list through readLists", () => {
    const r = readLists(exportList(SAMPLE), knownOnLive);
    expect(r).not.toBeNull();
    expect(r?.skipped).toBe(0);
    expect(r?.out).toEqual([SAMPLE]);
    expect(r && exportList(r.out[0])).toBe(EXPORT_TEXT);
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

  it("flattens nested groups into the groups of the list", () => {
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
    expect(l.groups.map((g) => g.name)).toEqual(["G1", "G2", "G3"]);
    expect(l.groups.map((g) => g.items)).toEqual([[5], [], [6]]);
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

describe("text", () => {
  it("trims and cuts to NAME_MAX, and falls back when nothing is left", () => {
    expect(text("  x".repeat(20), "d")).toHaveLength(30);
    expect(text("   ", "d")).toBe("d");
    expect(text(undefined, "Lista")).toBe("Lista");
  });
});

describe("readLists", () => {
  it("rejects text that is not an agio-lists version 1 document", () => {
    expect(readLists("{", knownOnLive)).toBeNull();
    expect(readLists("0", knownOnLive)).toBeNull();
    expect(
      readLists('{"format":"agio-skin","version":1,"lists":[]}', knownOnLive),
    ).toBeNull();
    expect(
      readLists('{"format":"agio-lists","version":2,"lists":[]}', knownOnLive),
    ).toBeNull();
    expect(
      readLists('{"format":"agio-lists","version":1,"lists":{}}', knownOnLive),
    ).toBeNull();
  });

  it("reads at most LISTS_MAX lists", () => {
    expect(LISTS_MAX).toBe(50);
    const many = Array.from({ length: 51 }, (_, i) => ({
      name: `L${i}`,
      items: [{ id: i + 1 }],
    }));
    const r = readLists(
      JSON.stringify({ format: "agio-lists", version: 1, lists: many }),
      knownOnLive,
    );
    expect(r?.out).toHaveLength(50);
  });

  it("returns the count of refused items", () => {
    const raw = JSON.stringify({
      format: "agio-lists",
      version: 1,
      lists: [{ name: "A", items: [{ id: 1 }, { id: -1 }] }],
    });
    expect(readLists(raw, knownOnLive)?.skipped).toBe(1);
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
