import { describe, it, expect } from "vitest";
import { RENDER } from "./render";
import { VIEWS } from "./view";
import { renderIn, type Lang } from "@/scripts/lib/i18n";

// The markup the build writes into each page, in a language.
const page = (view: (typeof VIEWS)[number], lang: Lang) =>
  renderIn(lang, () => RENDER[view]());

describe("the build markup of the app pages", () => {
  it("is the same whatever page and language were rendered before it (no state leaks between pages)", () => {
    const first = VIEWS.map((v) => page(v, "es"));
    const english = VIEWS.map((v) => page(v, "en"));
    // Render in another order, with the other language in between.
    const reversed = [...VIEWS].reverse().map((v) => page(v, "en"));
    const again = VIEWS.map((v) => page(v, "es"));
    expect(again).toEqual(first);
    expect(reversed.reverse()).toEqual(english);
  });

  it("is in the language of the page and carries no text of the other one", () => {
    const es = page("inicio", "es");
    const en = page("inicio", "en");
    expect(es).toContain("Todo tu oro, en un solo addon");
    expect(en).toContain("All your gold, in one addon");
    expect(en).not.toContain("Todo tu oro");
    expect(es).not.toContain("All your gold");
  });

  it("writes no inline style attribute and no script", () => {
    for (const v of VIEWS)
      for (const lang of ["es", "en"] as const) {
        const html = page(v, lang);
        expect(html).not.toMatch(/\sstyle="/);
        expect(html).not.toMatch(/<script/i);
      }
  });

  it("writes no date and no placeholder of a missing value (the sample prices of the home are made up)", () => {
    for (const v of VIEWS)
      for (const lang of ["es", "en"] as const) {
        const html = page(v, lang);
        expect(html).not.toMatch(/undefined|NaN|\[object/);
        expect(html).not.toMatch(/\b20\d\d-\d\d-\d\d\b/);
      }
  });
});
