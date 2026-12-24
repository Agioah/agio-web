import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { G, S, money } from "./money";

/** Sets the language of the page the way the browser does: by its address. */
const setLang = (lang: "es" | "en") =>
  vi.stubGlobal("location", { pathname: lang === "en" ? "/en/listas" : "/listas" });

// The expected HTML is the output of the prototype's money() (site.js before the Astro move, git commit 0d1c65a), for the same amounts in each language.
const SPAN = (inner: string) => `<span class="money">${inner}</span>`;

describe("money", () => {
  it("keeps the coin sizes of the game", () => {
    expect(G).toBe(10000);
    expect(S).toBe(100);
  });

  beforeEach(() => setLang("es"));
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    [0, SPAN(`0<i class="c">c</i>`)],
    [7, SPAN(`7<i class="c">c</i>`)],
    [448, SPAN(`4<i class="s">s</i> 48<i class="c">c</i>`)],
    [950000, SPAN(`95<i>g</i> 00<i class="s">s</i> 00<i class="c">c</i>`)],
    [123456, SPAN(`12<i>g</i> 34<i class="s">s</i> 56<i class="c">c</i>`)],
    [100, SPAN(`1<i class="s">s</i> 00<i class="c">c</i>`)],
    [10000, SPAN(`1<i>g</i> 00<i class="s">s</i> 00<i class="c">c</i>`)],
    [1, SPAN(`1<i class="c">c</i>`)],
    [99, SPAN(`99<i class="c">c</i>`)],
  ])("formats %d copper in Spanish as the addon does", (copper, html) => {
    expect(money(copper)).toBe(html);
  });

  it("rounds to the copper and never goes below zero", () => {
    expect(money(10.4)).toBe(SPAN(`10<i class="c">c</i>`));
    expect(money(-5)).toBe(SPAN(`0<i class="c">c</i>`));
  });

  it("uses the English thousands separator in English and the Spanish one in Spanish", () => {
    const amount = 12345 * G + 5 * S;
    setLang("es");
    expect(money(amount)).toBe(
      SPAN(`12.345<i>g</i> 05<i class="s">s</i> 00<i class="c">c</i>`),
    );
    setLang("en");
    expect(money(amount)).toBe(
      SPAN(`12,345<i>g</i> 05<i class="s">s</i> 00<i class="c">c</i>`),
    );
  });

  it("gives the same HTML in both languages apart from the thousands separator", () => {
    for (const copper of [
      0,
      7,
      448,
      950000,
      123456,
      100,
      10000,
      1,
      99,
      12345 * G + 500,
    ]) {
      setLang("es");
      const es = money(copper);
      setLang("en");
      const en = money(copper);
      expect(es.replace(/\./g, "")).toBe(en.replace(/,/g, ""));
    }
  });

  it("keeps the same coin labels (g, s, c) in English", () => {
    setLang("en");
    expect(money(448)).toBe(SPAN(`4<i class="s">s</i> 48<i class="c">c</i>`));
    expect(money(3 * G + 40 * S + 10)).toBe(
      SPAN(`3<i>g</i> 40<i class="s">s</i> 10<i class="c">c</i>`),
    );
  });
});
