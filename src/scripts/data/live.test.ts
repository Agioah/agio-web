import { describe, expect, it } from "vitest";
import { catOf, inLiveCat } from "./catalogue";
import { exParts, foldAll, houseOptions, type IndexFile, type LiveItem } from "./live";

const index: IndexFile = {
  items: { file: "items.json" },
  houses: [
    {
      key: "us-normal-alliance",
      region: "us",
      type: "normal",
      faction: "alliance",
      file: "a.json",
      hour: 1,
    },
    {
      key: "us-normal-horde",
      region: "us",
      type: "normal",
      faction: "horde",
      file: "b.json",
      hour: 1,
    },
    {
      key: "eu-pvp-neutral",
      region: "eu",
      type: "pvp",
      faction: "neutral",
      file: "c.json",
      hour: 1,
    },
  ],
};

describe("foldAll and exParts", () => {
  it("ignores case and accents", () => {
    expect(foldAll("Épico")).toBe("epico");
  });

  it("splits the search on ';' and drops empty parts", () => {
    expect(exParts(" Hilo ; Piedra ;; ")).toEqual(["hilo", "piedra"]);
    expect(exParts("")).toEqual([]);
  });
});

describe("houseOptions", () => {
  it("keeps a choice the index has", () => {
    const o = houseOptions(index, {
      region: "us",
      type: "normal",
      faction: "horde",
    });
    expect(o.house?.key).toBe("us-normal-horde");
    expect(o.regions).toEqual(["us", "eu"]);
  });

  it("falls back to the first option of each level when the choice does not exist", () => {
    const o = houseOptions(index, {
      region: "kr",
      type: "pvp",
      faction: "neutral",
    });
    expect(o.region).toBe("us");
    expect(o.type).toBe("normal");
    expect(o.faction).toBe("alliance");
    expect(o.house?.key).toBe("us-normal-alliance");
  });
});

describe("categories", () => {
  const item = (cls: number, sub: number): LiveItem => ({
    id: 1,
    es: "x",
    en: "x",
    q: 1,
    cls,
    sub,
  });

  it("finds the category of an item by its class and subclass", () => {
    // Swords (class 2, subclass 7) is the first subcategory of the first group.
    expect(catOf(item(2, 7))).toBe("0/0");
    expect(catOf(item(99, 99))).toBeNull();
  });

  it("matches a group or a subcategory key", () => {
    expect(inLiveCat(item(2, 7), "0")).toBe(true);
    expect(inLiveCat(item(2, 7), "0/0")).toBe(true);
    expect(inLiveCat(item(2, 7), "0/1")).toBe(false);
    expect(inLiveCat(item(2, 7), "1")).toBe(false);
  });
});
