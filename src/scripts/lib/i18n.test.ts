import { describe, it, expect, afterEach, vi } from "vitest";
import { currentLang, L, registerTexts, renderIn } from "./i18n";

const atPath = (pathname: string) =>
  vi.stubGlobal("location", { pathname });

describe("currentLang", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("is the language of the address", () => {
    atPath("/lists");
    expect(currentLang()).toBe("en");
    atPath("/es/listas");
    expect(currentLang()).toBe("es");
    atPath("/de/lists");
    expect(currentLang()).toBe("de");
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

describe("registerTexts", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("translates a plain text by its English text", () => {
    registerTexts("de", { Hello: "Hallo" });
    atPath("/de");
    expect(L("Hola", "Hello")).toBe("Hallo");
  });

  it("keeps the places {0} {1} when the translation puts them in another order", () => {
    registerTexts("fr", { "Add “{0}” to “{1}”": "Ajouter “{1}” à “{0}”" });
    atPath("/fr");
    expect(L("", "Add “Rare” to “Shop”")).toBe("Ajouter “Shop” à “Rare”");
  });

  it("takes the pattern with more fixed text first", () => {
    registerTexts("it", {
      "Sell {0}": "Vendi {0}",
      "Sell {0} for {1}": "Vendi {0} per {1}",
    });
    atPath("/it");
    expect(L("", "Sell Gold for Silver")).toBe("Vendi Gold per Silver");
    expect(L("", "Sell Gold")).toBe("Vendi Gold");
  });

  it("matches the fixed text literally, whatever it holds", () => {
    registerTexts("ru", { "Price (USD) {0}": "Цена (USD) {0}" });
    atPath("/ru");
    expect(L("", "Price (USD) 5")).toBe("Цена (USD) 5");
  });

  it("throws inside renderIn when a text has no translation", () => {
    atPath("/");
    expect(() => renderIn("ko", () => L("Hola", "Untranslated line"))).toThrow(
      "No ko text for: Untranslated line",
    );
  });

  it("falls back to English in the browser, with one warning per text", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    atPath("/ru");
    expect(L("Hola", "Lonely line in the browser")).toBe("Lonely line in the browser");
    expect(L("Hola", "Lonely line in the browser")).toBe("Lonely line in the browser");
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });
});
