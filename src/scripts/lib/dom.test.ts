import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { copy, esc, toast } from "./dom";

/** Sets the language of the page the way the browser does: by its address. */
const setLang = (lang: "es" | "en") =>
  vi.stubGlobal("location", { pathname: lang === "en" ? "/en/listas" : "/listas" });

/** A stand-in for the #toast element: the text and the "on" class are what the page reads. */
function fakeToast() {
  const classes = new Set<string>();
  const el = {
    textContent: "",
    classList: {
      add: (c: string) => void classes.add(c),
      remove: (c: string) => void classes.delete(c),
      contains: (c: string) => classes.has(c),
    },
  };
  vi.stubGlobal("document", {
    querySelector: (sel: string) => (sel === "#toast" ? el : null),
  });
  return el;
}

describe("esc", () => {
  it("escapes the characters that would break HTML text or an attribute", () => {
    expect(esc(`<a href="x">&'</a>`)).toBe(
      "&#60;a href=&#34;x&#34;&#62;&#38;&#39;&#60;/a&#62;",
    );
  });

  it("turns anything into text first", () => {
    expect(esc(12)).toBe("12");
    expect(esc(null)).toBe("null");
  });
});

describe("toast", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("shows the text in #toast for 3.2 seconds", () => {
    const el = fakeToast();
    toast("Hola");
    expect(el.textContent).toBe("Hola");
    expect(el.classList.contains("on")).toBe(true);
    vi.advanceTimersByTime(3199);
    expect(el.classList.contains("on")).toBe(true);
    vi.advanceTimersByTime(1);
    expect(el.classList.contains("on")).toBe(false);
  });

  it("does nothing when the page has no #toast", () => {
    vi.stubGlobal("document", { querySelector: () => null });
    expect(() => toast("Hola")).not.toThrow();
  });
});

describe("copy", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    setLang("es");
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("copies the text and shows the done message", async () => {
    const el = fakeToast();
    const writeText = vi.fn(() => Promise.resolve());
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    await copy("texto", "Copiado");
    expect(writeText).toHaveBeenCalledWith("texto");
    expect(el.textContent).toBe("Copiado");
  });

  it.each([
    ["es", "No se pudo copiar. Selecciona el texto y cópialo a mano."],
    ["en", "Could not copy. Select the text and copy it by hand."],
  ] as const)(
    "shows the failure message in %s when the browser refuses",
    async (lang, text) => {
      const el = fakeToast();
      vi.stubGlobal("navigator", {
        clipboard: { writeText: () => Promise.reject(new Error("denied")) },
      });
      setLang(lang);
      await copy("texto", "Copiado");
      expect(el.textContent).toBe(text);
    },
  );
});
