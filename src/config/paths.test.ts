import { describe, expect, it } from "vitest";
import * as paths from "./paths";
import { LANGS, langOf, pageOf, pathOf, PAGE_KEYS } from "./paths";

describe("langOf", () => {
  it("reads Spanish from the /es prefix and English from every other address", () => {
    expect(langOf("/")).toBe("en");
    expect(langOf("/lists")).toBe("en");
    expect(langOf("/es")).toBe("es");
    expect(langOf("/es/")).toBe("es");
    expect(langOf("/es/listas")).toBe("es");
    expect(langOf("/es/listas.html")).toBe("es");
    expect(langOf("/es/index.html")).toBe("es");
  });

  it("reads each translated language from its own code", () => {
    expect(langOf("/de")).toBe("de");
    expect(langOf("/de/lists")).toBe("de");
    expect(langOf("/pt/prices")).toBe("pt");
    expect(langOf("/zh-cn/prices")).toBe("zh-cn");
    expect(langOf("/zh-tw")).toBe("zh-tw");
  });

  it("does not take a word that only starts with a language code for the prefix", () => {
    expect(langOf("/eslistas")).toBe("en");
    expect(langOf("/espanol")).toBe("en");
    expect(langOf("/deutsch/lists")).toBe("en");
    expect(langOf("/fra")).toBe("en");
  });

  it("ignores the query and the hash", () => {
    expect(langOf("/es/listas?x=1#abc")).toBe("es");
    expect(langOf("/lists?lang=es")).toBe("en");
  });
});

describe("pageOf", () => {
  it("opens the home on the root address and on the unknown ones", () => {
    expect(pageOf("/")).toBe("inicio");
    expect(pageOf("")).toBe("inicio");
    expect(pageOf("/unknown")).toBe("inicio");
    expect(pageOf("/index.html")).toBe("inicio");
    expect(pageOf("/lists/extra")).toBe("inicio");
  });

  it("finds each page in English and Spanish, with or without a trailing slash or .html", () => {
    expect(pageOf("/lists")).toBe("listas");
    expect(pageOf("/lists/")).toBe("listas");
    expect(pageOf("/lists.html")).toBe("listas");
    expect(pageOf("/auction")).toBe("subasta");
    expect(pageOf("/skins")).toBe("skins");
    expect(pageOf("/prices")).toBe("precios");
    expect(pageOf("/account")).toBe("cuenta");
    expect(pageOf("/privacy")).toBe("privacidad");
    expect(pageOf("/report")).toBe("report");
    expect(pageOf("/es")).toBe("inicio");
    expect(pageOf("/es/")).toBe("inicio");
    expect(pageOf("/es/listas")).toBe("listas");
    expect(pageOf("/es/listas/")).toBe("listas");
    expect(pageOf("/es/subasta.html")).toBe("subasta");
    expect(pageOf("/es/skins")).toBe("skins");
    expect(pageOf("/es/precios")).toBe("precios");
    expect(pageOf("/es/cuenta")).toBe("cuenta");
    expect(pageOf("/es/privacidad")).toBe("privacidad");
    expect(pageOf("/es/report")).toBe("report");
  });

  it("finds a page under a translated language code by its English slug", () => {
    expect(pageOf("/de/lists")).toBe("listas");
    expect(pageOf("/fr/auction")).toBe("subasta");
    expect(pageOf("/zh-tw/account")).toBe("cuenta");
    expect(pageOf("/ko")).toBe("inicio");
  });

  it("ignores the query and the hash", () => {
    expect(pageOf("/es/listas?sort=price#x")).toBe("listas");
  });
});

describe("pathOf", () => {
  it("writes the English address of each page at the root", () => {
    expect(pathOf("inicio", "en")).toBe("/");
    expect(pathOf("listas", "en")).toBe("/lists");
    expect(pathOf("subasta", "en")).toBe("/auction");
    expect(pathOf("skins", "en")).toBe("/skins");
    expect(pathOf("precios", "en")).toBe("/prices");
    expect(pathOf("cuenta", "en")).toBe("/account");
    expect(pathOf("privacidad", "en")).toBe("/privacy");
    expect(pathOf("report", "en")).toBe("/report");
  });

  it("writes the Spanish address of each page under /es", () => {
    expect(pathOf("inicio", "es")).toBe("/es");
    expect(pathOf("listas", "es")).toBe("/es/listas");
    expect(pathOf("subasta", "es")).toBe("/es/subasta");
    expect(pathOf("skins", "es")).toBe("/es/skins");
    expect(pathOf("precios", "es")).toBe("/es/precios");
    expect(pathOf("cuenta", "es")).toBe("/es/cuenta");
    expect(pathOf("privacidad", "es")).toBe("/es/privacidad");
    expect(pathOf("report", "es")).toBe("/es/report");
  });

  it("writes the English slugs under the code of a translated language", () => {
    expect(pathOf("inicio", "de")).toBe("/de");
    expect(pathOf("listas", "de")).toBe("/de/lists");
    expect(pathOf("subasta", "fr")).toBe("/fr/auction");
    expect(pathOf("precios", "pt")).toBe("/pt/prices");
    expect(pathOf("report", "zh-cn")).toBe("/zh-cn/report");
    expect(pathOf("inicio", "zh-tw")).toBe("/zh-tw");
  });

  it("round-trips with pageOf and langOf for every page and every language", () => {
    expect(LANGS).toHaveLength(10);
    for (const page of PAGE_KEYS)
      for (const lang of LANGS) {
        const path = pathOf(page, lang);
        expect(pageOf(path)).toBe(page);
        expect(langOf(path)).toBe(lang);
      }
  });
});

describe("removed helpers", () => {
  it("has no otherLang: a language is never the other one of two", () => {
    expect("otherLang" in paths).toBe(false);
  });
});
