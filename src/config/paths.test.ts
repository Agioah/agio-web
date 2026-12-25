import { describe, expect, it } from "vitest";
import { langOf, otherLang, pageOf, pathOf, PAGE_KEYS } from "./paths";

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

  it("does not take a word that only starts with es for the prefix", () => {
    expect(langOf("/eslistas")).toBe("en");
    expect(langOf("/espanol")).toBe("en");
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

  it("finds each page in both languages, with or without a trailing slash or .html", () => {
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

  it("round-trips with pageOf and langOf for every page and language", () => {
    for (const page of PAGE_KEYS)
      for (const lang of ["en", "es"] as const) {
        const path = pathOf(page, lang);
        expect(pageOf(path)).toBe(page);
        expect(langOf(path)).toBe(lang);
      }
  });
});

describe("otherLang", () => {
  it("returns the other language", () => {
    expect(otherLang("es")).toBe("en");
    expect(otherLang("en")).toBe("es");
  });
});
