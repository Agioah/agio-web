import { describe, it, expect } from "vitest";
import { wantsSpanish } from "./language";

describe("wantsSpanish", () => {
  it("follows the language cookie first", () => {
    expect(wantsSpanish("agio_lang=es", "en-US")).toBe(true);
    expect(wantsSpanish("agio_lang=en", "es-CL")).toBe(false);
  });

  it("finds the cookie among other cookies", () => {
    expect(wantsSpanish("theme=dark; agio_lang=es; x=1", "en-US")).toBe(true);
    expect(wantsSpanish("theme=dark; agio_lang=en", "es-ES")).toBe(false);
  });

  it("falls back to the browser's language when the cookie is absent or names neither language", () => {
    expect(wantsSpanish("", "es-CL")).toBe(true);
    expect(wantsSpanish("theme=dark", "es")).toBe(true);
    expect(wantsSpanish("agio_lang=fr", "es-MX")).toBe(true);
    expect(wantsSpanish("", "en-US")).toBe(false);
    expect(wantsSpanish("", "fr-FR")).toBe(false);
  });

  it("is not Spanish when nothing says so", () => {
    expect(wantsSpanish("", "")).toBe(false);
    expect(wantsSpanish("agio_lang=auto", "")).toBe(false);
  });

  it("does not read a language that only contains the letters of es", () => {
    expect(wantsSpanish("", "esperanto")).toBe(false);
  });
});
