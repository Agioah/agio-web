import { afterEach, describe, expect, it } from "vitest";
import { renderIn } from "@/scripts/lib/i18n";
import { live } from "@/scripts/data/live";
import {
  READY_GROUPS,
  clearAllReadyOverrides,
  fits,
  isReadyModified,
  readyBox,
  readyOf,
  readyQty,
  readyRow,
  readyTotals,
  restoreReady,
  setReadyQty,
  shortReadyName,
} from "./ready";

afterEach(() => {
  clearAllReadyOverrides();
  live.rows.clear();
  live.house = null;
  live.state = "loading";
});

describe("ready lists", () => {
  it("groups lists in Dungeon, Raid, PvP, and Professions & utilities order", () => {
    expect(READY_GROUPS.map((g) => g.key)).toEqual([
      "dungeon",
      "raid",
      "pvp",
      "prof",
    ]);
    const allKeys = READY_GROUPS.flatMap((g) => g.lists.map((l) => l.key));
    expect(allKeys).toContain("dungeon_healer");
    expect(allKeys).toContain("raid_consumes");
    expect(allKeys).toContain("pvp_consumes");
    expect(allKeys).toContain("enchant_mats");
    expect(allKeys).toContain("craft_mats");
    expect(allKeys).toContain("bags_utils");
  });

  it("strips repeated Dungeon prefix inside the group", () => {
    const healer = readyOf("dungeon_healer")!;
    expect(renderIn("es", () => shortReadyName(healer))).toBe("Sanador");
    expect(renderIn("en", () => shortReadyName(healer))).toBe("Healer");
  });

  it("shows In Agio tag on raid consumables row", () => {
    const raid = readyOf("raid_consumes")!;
    const html = renderIn("es", () => readyRow(raid, true));
    expect(html).toContain("En Agio");
    expect(html).toContain('aria-pressed="true"');
    const healer = readyOf("dungeon_healer")!;
    expect(renderIn("es", () => readyRow(healer, false))).not.toContain(
      "En Agio",
    );
  });

  it("supports in-memory quantity overrides, save/restore detection, and clamping", () => {
    const healer = readyOf("dungeon_healer")!;
    const first = healer.groups[0].items[0];
    const base = first.qty ?? 1;
    expect(readyQty(healer.key, first)).toBe(base);
    expect(isReadyModified(healer.key)).toBe(false);

    setReadyQty(healer.key, first.id, base + 3, base);
    expect(readyQty(healer.key, first)).toBe(base + 3);
    expect(isReadyModified(healer.key)).toBe(true);

    setReadyQty(healer.key, first.id, 0, base);
    expect(readyQty(healer.key, first)).toBe(1);

    restoreReady(healer.key);
    expect(readyQty(healer.key, first)).toBe(base);
    expect(isReadyModified(healer.key)).toBe(false);
  });

  it("computes totals and tracks missing prices without breaking the sum", () => {
    const healer = readyOf("dungeon_healer")!;
    const first = healer.groups[0].items[0];
    const house = {
      key: "us-normal-alliance",
      region: "us",
      type: "normal",
      faction: "alliance",
      file: "us.json",
      hour: 1000,
    };
    const prices = new Map([[first.id, { min: 1000, mkt: 1000, listings: 5, sales: 1, asOf: 1000 }]]);
    live.house = house;
    live.state = "ok";
    live.rows.set(house.key, prices);

    const t1 = readyTotals(healer);
    expect(t1.total).toBe(1000 * readyQty(healer.key, first));
    expect(t1.missing).toBeGreaterThan(0);

    setReadyQty(healer.key, first.id, 10, first.qty ?? 1);
    const t2 = readyTotals(healer);
    expect(t2.total).toBe(10000);

    const html = renderIn("es", () => readyBox(healer));
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain("Sin precio");
    expect(html).toContain("Restaurar");
    expect(html).toContain("Guardar en mis listas");
    expect(html).toContain("Las cantidades son para calcular el total. En Agio entran los objetos.");
  });

  it("uses catalogue item data so ready list items render their real icon when loaded", () => {
    const healer = readyOf("dungeon_healer")!;
    const potion = healer.groups
      .flatMap((g) => g.items)
      .find((i) => i.id === 13446);
    if (!potion) return;
    live.catalogue = new Map([
      [
        13446,
        {
          id: 13446,
          es: potion.es,
          en: potion.en,
          q: 1,
          lvl: 0,
          cls: 0,
          sub: 1,
          icon: 134833,
          cat: "potion",
        },
      ],
    ]);
    const html = renderIn("es", () => readyBox(healer));
    live.catalogue = null;
    expect(html).toContain('class="ic real');
  });

  it("matches search with accents and case folded", () => {
    expect(fits(["Poción de maná excelente"], ["pocion", "mana"])).toBe(true);
    expect(fits(["Flask of the Titans"], ["titans"])).toBe(true);
    expect(fits(["Flask of the Titans"], ["mongoose"])).toBe(false);
  });
});
