import { describe, expect, it } from "vitest";
import { langOf, otherLang, pageOf, pathOf, PAGE_KEYS } from "./paths";

describe("langOf", () => {
  it("reads English from the /en prefix and Spanish from every other address", () => {
    expect(langOf("/")).toBe("es");
    expect(langOf("/listas")).toBe("es");
    expect(langOf("/en")).toBe("en");
    expect(langOf("/en/")).toBe("en");
    expect(langOf("/en/listas")).toBe("en");
    expect(langOf("/en/listas.html")).toBe("en");
    expect(langOf("/en/index.html")).toBe("en");
  });

  it("does not take a word that only starts with en for the prefix", () => {
    expect(langOf("/enlistas")).toBe("es");
    expect(langOf("/english")).toBe("es");
  });

  it("ignores the query and the hash", () => {
    expect(langOf("/en/listas?x=1#abc")).toBe("en");
    expect(langOf("/listas?lang=en")).toBe("es");
  });
});

describe("pageOf", () => {
  it("opens the home on the root address and on the unknown ones", () => {
    expect(pageOf("/")).toBe("inicio");
    expect(pageOf("")).toBe("inicio");
    expect(pageOf("/desconocida")).toBe("inicio");
    expect(pageOf("/index.html")).toBe("inicio");
    expect(pageOf("/listas/extra")).toBe("inicio");
  });

  it("finds each page in both languages, with or without a trailing slash or .html", () => {
    expect(pageOf("/listas")).toBe("listas");
    expect(pageOf("/listas/")).toBe("listas");
    expect(pageOf("/listas.html")).toBe("listas");
    expect(pageOf("/subasta")).toBe("subasta");
    expect(pageOf("/skins")).toBe("skins");
    expect(pageOf("/report")).toBe("report");
    expect(pageOf("/en")).toBe("inicio");
    expect(pageOf("/en/")).toBe("inicio");
    expect(pageOf("/en/listas")).toBe("listas");
    expect(pageOf("/en/listas/")).toBe("listas");
    expect(pageOf("/en/subasta.html")).toBe("subasta");
    expect(pageOf("/en/skins")).toBe("skins");
    expect(pageOf("/en/report")).toBe("report");
  });

  it("ignores the query and the hash", () => {
    expect(pageOf("/en/listas?sort=price#x")).toBe("listas");
  });
});

describe("pathOf", () => {
  it("writes the Spanish address of each page", () => {
    expect(pathOf("inicio", "es")).toBe("/");
    expect(pathOf("listas", "es")).toBe("/listas");
    expect(pathOf("subasta", "es")).toBe("/subasta");
    expect(pathOf("skins", "es")).toBe("/skins");
    expect(pathOf("report", "es")).toBe("/report");
  });

  it("writes the English address of each page under /en, with the same slugs", () => {
    expect(pathOf("inicio", "en")).toBe("/en");
    expect(pathOf("listas", "en")).toBe("/en/listas");
    expect(pathOf("subasta", "en")).toBe("/en/subasta");
    expect(pathOf("skins", "en")).toBe("/en/skins");
    expect(pathOf("report", "en")).toBe("/en/report");
  });

  it("round-trips with pageOf and langOf for every page and language", () => {
    for (const page of PAGE_KEYS)
      for (const lang of ["es", "en"] as const) {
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
