import { afterEach, describe, it, expect, vi } from "vitest";
import { VIEWS, pageHref, pageOf } from "./view";
import { renderIn } from "@/scripts/lib/i18n";

describe("pageOf", () => {
  it("opens the home on the root address and on the unknown ones", () => {
    expect(pageOf("/")).toBe("inicio");
    expect(pageOf("")).toBe("inicio");
    expect(pageOf("/unknown")).toBe("inicio");
    expect(pageOf("/index.html")).toBe("inicio");
    expect(pageOf("/es")).toBe("inicio");
    expect(pageOf("/report")).toBe("inicio");
  });

  it("opens each page on its address in both languages, with or without a trailing slash or .html", () => {
    expect(pageOf("/lists")).toBe("listas");
    expect(pageOf("/lists/")).toBe("listas");
    expect(pageOf("/lists.html")).toBe("listas");
    expect(pageOf("/auction")).toBe("subasta");
    expect(pageOf("/skins")).toBe("skins");
    expect(pageOf("/es/listas")).toBe("listas");
    expect(pageOf("/es/subasta/")).toBe("subasta");
    expect(pageOf("/es/skins.html")).toBe("skins");
  });
});

describe("pageHref", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("writes the address of each page in the language of the page", () => {
    expect(renderIn("en", () => pageHref("inicio"))).toBe("/");
    expect(renderIn("en", () => pageHref("listas"))).toBe("/lists");
    expect(renderIn("en", () => pageHref("subasta"))).toBe("/auction");
    expect(renderIn("es", () => pageHref("inicio"))).toBe("/es");
    expect(renderIn("es", () => pageHref("skins"))).toBe("/es/skins");
  });

  it("follows the address of the browser when no render sets the language", () => {
    vi.stubGlobal("location", { pathname: "/es/listas" });
    expect(pageHref("listas")).toBe("/es/listas");
    expect(pageHref("skins")).toBe("/es/skins");
  });

  it("lists the pages in the menu's order", () => {
    expect(VIEWS).toEqual(["inicio", "listas", "subasta", "skins"]);
  });
});
