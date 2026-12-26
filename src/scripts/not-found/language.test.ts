import { describe, it, expect } from "vitest";
import { wantedOnNotFound } from "./language";

describe("wantedOnNotFound", () => {
  it("follows the language cookie first", () => {
    expect(wantedOnNotFound("agio_lang=es", "en-US")).toBe("es");
    expect(wantedOnNotFound("agio_lang=en", "es-CL")).toBe("en");
    expect(wantedOnNotFound("agio_lang=de", "es-CL")).toBe("de");
  });

  it("finds the cookie among other cookies", () => {
    expect(wantedOnNotFound("theme=dark; agio_lang=es; x=1", "en-US")).toBe("es");
    expect(wantedOnNotFound("theme=dark; agio_lang=en", "es-ES")).toBe("en");
  });

  it("falls back to the browser's language when the cookie is absent or names no language of the site", () => {
    expect(wantedOnNotFound("", "es-CL")).toBe("es");
    expect(wantedOnNotFound("theme=dark", "es")).toBe("es");
    expect(wantedOnNotFound("agio_lang=ja", "es-MX")).toBe("es");
    expect(wantedOnNotFound("", "en-US")).toBe("en");
  });

  it("gives the language of the browser when it is one of the site's", () => {
    expect(wantedOnNotFound("", "fr-FR")).toBe("fr");
    expect(wantedOnNotFound("", "pt-PT")).toBe("pt");
    expect(wantedOnNotFound("", "zh-Hant-TW")).toBe("zh-tw");
    expect(wantedOnNotFound("", "zh-CN")).toBe("zh-cn");
  });

  it("is English when nothing says otherwise", () => {
    expect(wantedOnNotFound("", "")).toBe("en");
    expect(wantedOnNotFound("agio_lang=auto", "")).toBe("en");
    expect(wantedOnNotFound("", "ja-JP")).toBe("en");
  });

  it("does not read a language that only contains the letters of es", () => {
    expect(wantedOnNotFound("", "esperanto")).toBe("en");
  });
});
