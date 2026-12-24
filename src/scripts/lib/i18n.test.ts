import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  autoLang,
  currentLang,
  getLangPick,
  L,
  LANGS,
  setLangPick,
} from "./i18n";

/** A localStorage stand-in: the values are kept as the browser keeps them, as strings. */
function fakeStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, String(v)),
    removeItem: (k: string) => void data.delete(k),
  };
}

const stubLanguage = (language: string) =>
  vi.stubGlobal("navigator", { language });

describe("autoLang", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    ["es-ES", "es"],
    ["es", "es"],
    ["ES-mx", "es"],
    ["en-US", "en"],
    ["fr-FR", "en"],
    ["", "en"],
  ])("maps the browser language %j to %s", (language, expected) => {
    stubLanguage(language);
    expect(autoLang()).toBe(expected);
  });

  it("offers exactly the two languages of the site", () => {
    expect([...LANGS]).toEqual(["es", "en"]);
  });
});

describe("language choice", () => {
  let storage: ReturnType<typeof fakeStorage>;

  beforeEach(() => {
    storage = fakeStorage();
    vi.stubGlobal("localStorage", storage);
    stubLanguage("es-ES");
    setLangPick("auto");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("follows the browser by default", () => {
    setLangPick("auto");
    expect(getLangPick()).toBe("auto");
    expect(currentLang()).toBe("es");
    stubLanguage("en-GB");
    expect(currentLang()).toBe("en");
  });

  it("stores the choice under the site's prefix as JSON and applies it at once", () => {
    setLangPick("en");
    expect(getLangPick()).toBe("en");
    expect(currentLang()).toBe("en");
    expect(storage.data.get("agio-web.lang")).toBe('"en"');
    setLangPick("es");
    expect(currentLang()).toBe("es");
    expect(storage.data.get("agio-web.lang")).toBe('"es"');
  });

  it("treats any other value as auto", () => {
    setLangPick("fr");
    expect(getLangPick()).toBe("auto");
    expect(storage.data.get("agio-web.lang")).toBe('"auto"');
    expect(currentLang()).toBe("es");
  });

  it("reads the stored choice the first time it is asked", async () => {
    vi.resetModules();
    storage = fakeStorage({ "agio-web.lang": '"en"' });
    vi.stubGlobal("localStorage", storage);
    const fresh = await import("./i18n");
    expect(fresh.getLangPick()).toBe("en");
    expect(fresh.currentLang()).toBe("en");
  });

  it("ignores a stored value that is not a language", async () => {
    vi.resetModules();
    vi.stubGlobal("localStorage", fakeStorage({ "agio-web.lang": "42" }));
    const fresh = await import("./i18n");
    expect(fresh.getLangPick()).toBe("auto");
  });

  it("returns the Spanish or the English text of L for the current language", () => {
    setLangPick("es");
    expect(L("Hola", "Hello")).toBe("Hola");
    setLangPick("en");
    expect(L("Hola", "Hello")).toBe("Hello");
  });

  it("keeps working without storage (private mode)", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("denied");
      },
    });
    setLangPick("en");
    expect(currentLang()).toBe("en");
  });
});
