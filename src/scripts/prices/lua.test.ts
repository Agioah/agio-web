import { describe, expect, it } from "vitest";
import {
  TOC_INTERFACE,
  houseFilenames,
  luaString,
  newestAsOfHour,
  parseHistoryBundle,
  parsePricebook,
  parsePricebookLua,
  reduceDailyHistory,
  renderHouseLuaFromJson,
  renderToc,
  renderWebPricesLua,
} from "./lua";

describe("luaString", () => {
  it("escapes quotes, backslashes, whitespace and control characters", () => {
    expect(luaString('a"b\\c\nd\re\tf')).toBe('"a\\"b\\\\c\\nd\\re\\tf"');
    expect(luaString("\x00\x07\x7f")).toBe('"\\000\\007\\127"');
    expect(luaString("\u0080\u009f")).toBe('"\\194\\128\\194\\159"');
  });
});

describe("renderToc", () => {
  it("uses TOC_INTERFACE and lists all 48 fixed house files", () => {
    const toc = renderToc();
    const files = houseFilenames();
    expect(files).toHaveLength(4 * 4 * 3);
    expect(toc).toContain(`## Interface: ${TOC_INTERFACE}\n`);
    expect(toc).toContain("## Title: Agio Web Prices\n");
    expect(toc).toContain("## Dependencies: Agio\n");
    expect(toc).toContain("us-normal-horde.lua\n");
    expect(toc).toContain("tw-roleplay_pvp-neutral.lua\n");
  });
});

describe("reduceDailyHistory", () => {
  it("drops hourly points, keeps at most 30 daily points, one per day", () => {
    const hourly = "497000,100,120,3;497001,110,125,4";
    const dailyParts: string[] = [];
    for (let d = 1; d <= 35; d++) {
      dailyParts.push(`${d},${100 + d},${200 + d},${d}`);
    }
    dailyParts.push("35.5,99,250,9");
    dailyParts.push("bad,entry");
    dailyParts.push("36,0,0,");

    const reduced = reduceDailyHistory(`${hourly}|${dailyParts.join(";")}`);
    expect(reduced.startsWith("|")).toBe(true);
    const points = reduced.slice(1).split(";");
    expect(points).toHaveLength(30);
    expect(points[0]).toBe("6,106,206,6");
    expect(points[points.length - 1]).toBe("35.5,99,250,9");
  });

  it("returns empty string when separator is missing or no valid daily points exist", () => {
    expect(reduceDailyHistory("1,2,3,4")).toBe("");
    expect(reduceDailyHistory("497000,10,20,1|bad;0,0,0,")).toBe("");
  });
});

describe("newestAsOfHour", () => {
  it("picks the newest asOfHour across all rows, including suffix variants", () => {
    const book = parsePricebook({
      schema: "agio_vault.pricebook",
      schema_version: 2,
      series: {
        region: "eu",
        ruleset: "normal",
        faction: "horde",
        external_key: "blizzard:1:4242",
        label: null,
      },
      as_of_date: "2026-12-20",
      no_value: 0,
      items: {
        columns: [
          "lowest",
          "typical",
          "longTerm",
          "salesPerDay",
          "listings",
          "asOfDay",
          "recent",
          "asOfHour",
        ],
        data: {
          "25": [77000, 569869, 539713, 1.1, 4, 20807, 88000, 499381],
          "101:1234": [0, 70000, 70000, 2.5, 5, 20807, 70000, 499385],
        },
      },
    });
    expect(newestAsOfHour(book)).toBe(499385);
  });

  it("falls back to as_of_date when asOfHour column is absent or all zero", () => {
    const book = parsePricebook({
      schema: "agio_vault.pricebook",
      schema_version: 2,
      series: {
        region: "us",
        ruleset: "normal",
        faction: "horde",
        external_key: "forever_ah:5",
        label: null,
      },
      as_of_date: "2026-12-20",
      no_value: 0,
      items: {
        columns: ["lowest", "typical"],
        data: { "2589": [1234, 1300] },
      },
    });
    expect(newestAsOfHour(book)).toBe(
      Math.floor(Date.parse("2026-12-20T00:00:00Z") / 3_600_000),
    );
  });
});

describe("real JSON shapes to Lua", () => {
  it("converts real PricebookOut (with variant keys) and real HistoryBundle into Lua", () => {
    const realPricebookJson = JSON.stringify({
      schema: "agio_vault.pricebook",
      schema_version: 2,
      series: {
        region: "eu",
        ruleset: "normal",
        faction: "horde",
        external_key: "blizzard:1:4242",
        label: "Horde \"Main\" House",
      },
      as_of_date: "2026-12-20",
      no_value: 0,
      items: {
        columns: [
          "lowest",
          "typical",
          "longTerm",
          "salesPerDay",
          "listings",
          "asOfDay",
          "recent",
          "asOfHour",
        ],
        data: {
          "101:1234": [0, 70000, 70000, 2.5, 5, 20807, 70000, 499379],
          "101:-7": [60000, 61500, 61500, 2.5, 2, 20807, 0, 499378],
          "25": [77000, 569869, 539713, 1.1, 4, 20807, 88000, 499381],
          "9": [806669, 527092, 522292, 0.0, 54, 20807, 0, 499378],
          "bad\";evil": [1, 2, 3, 4, 5, 6, 7, 8],
        },
      },
    });

    const realHistoryBundleJson = JSON.stringify({
      schema: "agio_vault.pricebook_history_bundle",
      schema_version: 1,
      built_utc_day: "2026-12-20",
      history: {
        schema: "agio_vault.history",
        schema_version: 1,
        series: {
          region: "eu",
          ruleset: "normal",
          faction: "horde",
          external_key: "blizzard:1:4242",
        },
        as_of_date: "2026-12-20",
        points: {
          "25": "499380,77000,569000,4|20806,75000,560000,3;20807,77000,569869,4",
          "9": "|20807,806669,527092,54",
        },
        missing: [101],
      },
    });

    const book = parsePricebook(JSON.parse(realPricebookJson));
    const bundle = parseHistoryBundle(JSON.parse(realHistoryBundleJson));
    const lua = renderHouseLuaFromJson("eu", "normal", "horde", book, bundle);

    expect(lua).toContain('local web = _G.Agio and _G.Agio.WebPrices');
    expect(lua).toContain('schema = "agio.web_prices", schema_version = 1,');
    expect(lua).toContain('region = "eu", ruleset = "normal", faction = "horde",');
    expect(lua).toContain("as_of_hour = 499381,");
    expect(lua).toContain(
      'columns = { "lowest", "typical", "longTerm", "salesPerDay", "listings", "asOfDay", "recent", "asOfHour" }, packed = true,',
    );

    const idx9 = lua.indexOf('[9] = "806669,527092,522292,0,54,20807,0,499378",');
    const idx25 = lua.indexOf('[25] = "77000,569869,539713,1.1,4,20807,88000,499381",');
    const idxNeg = lua.indexOf('["101:-7"] = "60000,61500,61500,2.5,2,20807,0,499378",');
    const idxPos = lua.indexOf('["101:1234"] = "0,70000,70000,2.5,5,20807,70000,499379",');
    expect(idx9).toBeGreaterThan(-1);
    expect(idx25).toBeGreaterThan(idx9);
    expect(idxNeg).toBeGreaterThan(idx25);
    expect(idxPos).toBeGreaterThan(idxNeg);
    expect(lua).not.toContain("evil");

    // History points from bundle.history.points, daily-only
    expect(lua).toContain('[9] = "|20807,806669,527092,54",');
    expect(lua).toContain('[25] = "|20806,75000,560000,3;20807,77000,569869,4",');
    expect(lua).not.toContain("499380,77000");
  });

  it("rejects wrong history bundle schema and unexpected region/ruleset/faction", () => {
    expect(() =>
      parseHistoryBundle({ schema: "wrong", schema_version: 1, history: { points: {} } }),
    ).toThrow(/Unexpected history bundle schema/);

    expect(() =>
      renderWebPricesLua({
        region: 'us"\n--pwn' as "us",
        ruleset: "normal",
        faction: "horde",
        asOfHour: 1,
        columns: [],
        items: {},
      }),
    ).toThrow(/Invalid region/);
  });
});

describe("parsePricebookLua", () => {
  it("parses deterministic agio-sync pricebook Lua exports with numeric and variant keys", () => {
    const sample = `-- Generated by agio-sync. Deterministic export; do not edit manually.
local _, ns = ...
local book = {
  schema = "agio_vault.pricebook",
  schema_version = 2,
  as_of_date = "2026-12-26",
  no_value = 0,
  series = {
    region = "us",
    ruleset = "pvp",
    faction = "alliance",
    external_key = "blizzard:1:110",
    label = "Alliance Auction House",
  },
  items = {
    packed = true,
    columns = { "lowest", "typical", "longTerm", "salesPerDay", "listings", "asOfDay", "recent", "asOfHour" },
    data = {
      [25] = "2420,2462,1977,1.4,4,20813,2424,499516",
      ["9974:14315"] = "105000,,105000,0.8,4,20813,105000,499515",
    },
  },
}
if type(ns) == "table" then
  ns.PricebookData = book
end
return book
`;
    const parsed = parsePricebookLua(sample);
    expect(parsed.schema).toBe("agio_vault.pricebook");
    expect(parsed.schema_version).toBe(2);
    expect(parsed.as_of_date).toBe("2026-12-26");
    expect(parsed.series.external_key).toBe("blizzard:1:110");
    expect(parsed.items.columns).toHaveLength(8);
    expect(parsed.items.data["25"]).toEqual([
      2420, 2462, 1977, 1.4, 4, 20813, 2424, 499516,
    ]);
    expect(parsed.items.data["9974:14315"]).toEqual([
      105000, null, 105000, 0.8, 4, 20813, 105000, 499515,
    ]);
    expect(newestAsOfHour(parsed)).toBe(499516);
  });

  it("rejects wrong schema or malformed Lua pricebook", () => {
    expect(() =>
      parsePricebookLua('local book = { schema = "other", items = { columns = {}, data = {} } }'),
    ).toThrow(/Unexpected pricebook schema/);
    expect(() =>
      parsePricebookLua('local book = { schema = "agio_vault.pricebook" }'),
    ).toThrow(/missing items\.columns/);
  });
});
