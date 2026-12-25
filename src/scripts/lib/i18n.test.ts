import { describe, it, expect, afterEach, vi } from "vitest";
import { currentLang, L, renderIn } from "./i18n";

const atPath = (pathname: string) =>
  vi.stubGlobal("location", { pathname });

describe("currentLang", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("is the language of the address", () => {
    atPath("/lists");
    expect(currentLang()).toBe("en");
    atPath("/es/listas");
    expect(currentLang()).toBe("es");
  });

  it("ignores the browser's language", () => {
    vi.stubGlobal("navigator", { language: "es-ES" });
    atPath("/");
    expect(currentLang()).toBe("en");
    vi.stubGlobal("navigator", { language: "en-US" });
    atPath("/es");
    expect(currentLang()).toBe("es");
  });

  it("is English when there is no browser", () => {
    expect(currentLang()).toBe("en");
  });
});

describe("L", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("returns the Spanish or the English text for the language of the address", () => {
    atPath("/");
    expect(L("Hola", "Hello")).toBe("Hello");
    atPath("/es");
    expect(L("Hola", "Hello")).toBe("Hola");
  });
});

describe("renderIn", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("sets the language while the function runs, and returns its result", () => {
    atPath("/");
    const text = renderIn("es", () => L("Hola", "Hello"));
    expect(text).toBe("Hola");
  });

  it("restores the language before it when the function returns", () => {
    atPath("/es/skins");
    renderIn("en", () => undefined);
    expect(currentLang()).toBe("es");
  });

  it("restores the language when the function throws", () => {
    atPath("/");
    expect(() =>
      renderIn("es", () => {
        throw new Error("boom");
      }),
    ).toThrow("boom");
    expect(currentLang()).toBe("en");
  });

  it("nests: the inner language ends with its own call", () => {
    atPath("/");
    const inner = renderIn("es", () => {
      const before = currentLang();
      renderIn("en", () => currentLang());
      return [before, currentLang()];
    });
    expect(inner).toEqual(["es", "es"]);
    expect(currentLang()).toBe("en");
  });
});
