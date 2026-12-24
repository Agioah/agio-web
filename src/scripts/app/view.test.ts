import { afterEach, describe, it, expect, vi } from "vitest";
import { VIEWS, pageHref, pageOf } from "./view";
import { renderIn } from "@/scripts/lib/i18n";

describe("pageOf", () => {
  it("opens the home on the root address and on the unknown ones", () => {
    expect(pageOf("/")).toBe("inicio");
    expect(pageOf("")).toBe("inicio");
    expect(pageOf("/desconocida")).toBe("inicio");
    expect(pageOf("/index.html")).toBe("inicio");
    expect(pageOf("/en")).toBe("inicio");
    expect(pageOf("/report")).toBe("inicio");
  });

  it("opens each page on its address in both languages, with or without a trailing slash or .html", () => {
    expect(pageOf("/listas")).toBe("listas");
    expect(pageOf("/listas/")).toBe("listas");
    expect(pageOf("/listas.html")).toBe("listas");
    expect(pageOf("/subasta")).toBe("subasta");
    expect(pageOf("/skins")).toBe("skins");
    expect(pageOf("/en/listas")).toBe("listas");
    expect(pageOf("/en/subasta/")).toBe("subasta");
    expect(pageOf("/en/skins.html")).toBe("skins");
  });
});

describe("pageHref", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("writes the address of each page in the language of the page", () => {
    expect(renderIn("es", () => pageHref("inicio"))).toBe("/");
    expect(renderIn("es", () => pageHref("listas"))).toBe("/listas");
    expect(renderIn("es", () => pageHref("subasta"))).toBe("/subasta");
    expect(renderIn("en", () => pageHref("inicio"))).toBe("/en");
    expect(renderIn("en", () => pageHref("skins"))).toBe("/en/skins");
  });

  it("follows the address of the browser when no render sets the language", () => {
    vi.stubGlobal("location", { pathname: "/en/listas" });
    expect(pageHref("listas")).toBe("/en/listas");
    expect(pageHref("skins")).toBe("/en/skins");
  });

  it("lists the pages in the menu's order", () => {
    expect(VIEWS).toEqual(["inicio", "listas", "subasta", "skins"]);
  });
});
