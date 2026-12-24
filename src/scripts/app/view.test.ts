import { describe, it, expect } from "vitest";
import { VIEWS, pageHref, pageOf } from "./view";

describe("pageOf", () => {
  it("opens the home on the root address and on the unknown ones", () => {
    expect(pageOf("/")).toBe("inicio");
    expect(pageOf("")).toBe("inicio");
    expect(pageOf("/desconocida")).toBe("inicio");
    expect(pageOf("/index.html")).toBe("inicio");
  });

  it("opens each page on its address, with or without a trailing slash or .html", () => {
    expect(pageOf("/listas")).toBe("listas");
    expect(pageOf("/listas/")).toBe("listas");
    expect(pageOf("/listas.html")).toBe("listas");
    expect(pageOf("/subasta")).toBe("subasta");
    expect(pageOf("/skins")).toBe("skins");
  });
});

describe("pageHref", () => {
  it("writes the public address of each page", () => {
    expect(pageHref("inicio")).toBe("/");
    expect(pageHref("listas")).toBe("/listas");
    expect(pageHref("subasta")).toBe("/subasta");
    expect(pageHref("skins")).toBe("/skins");
  });

  it("lists the pages in the menu's order", () => {
    expect(VIEWS).toEqual(["inicio", "listas", "subasta", "skins"]);
  });
});
