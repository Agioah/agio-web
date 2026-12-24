import { describe, it, expect, afterEach, vi } from "vitest";
import { currentLang, L, renderIn } from "./i18n";

const atPath = (pathname: string) =>
  vi.stubGlobal("location", { pathname });

describe("currentLang", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("is the language of the address", () => {
    atPath("/listas");
    expect(currentLang()).toBe("es");
    atPath("/en/listas");
    expect(currentLang()).toBe("en");
  });

  it("ignores the browser's language", () => {
    vi.stubGlobal("navigator", { language: "en-US" });
    atPath("/");
    expect(currentLang()).toBe("es");
    vi.stubGlobal("navigator", { language: "es-ES" });
    atPath("/en");
    expect(currentLang()).toBe("en");
  });

  it("is Spanish when there is no browser", () => {
    expect(currentLang()).toBe("es");
  });
});

describe("L", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("returns the Spanish or the English text for the language of the address", () => {
    atPath("/");
    expect(L("Hola", "Hello")).toBe("Hola");
    atPath("/en");
    expect(L("Hola", "Hello")).toBe("Hello");
  });
});

describe("renderIn", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("sets the language while the function runs, and returns its result", () => {
    atPath("/");
    const text = renderIn("en", () => L("Hola", "Hello"));
    expect(text).toBe("Hello");
  });

  it("restores the language before it when the function returns", () => {
    atPath("/en/skins");
    renderIn("es", () => undefined);
    expect(currentLang()).toBe("en");
  });

  it("restores the language when the function throws", () => {
    atPath("/");
    expect(() =>
      renderIn("en", () => {
        throw new Error("boom");
      }),
    ).toThrow("boom");
    expect(currentLang()).toBe("es");
  });

  it("nests: the inner language ends with its own call", () => {
    atPath("/");
    const inner = renderIn("en", () => {
      const before = currentLang();
      renderIn("es", () => currentLang());
      return [before, currentLang()];
    });
    expect(inner).toEqual(["en", "en"]);
    expect(currentLang()).toBe("es");
  });
});
