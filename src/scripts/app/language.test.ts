import { describe, it, expect, afterEach, vi } from "vitest";
import {
  alignTarget,
  autoLanguage,
  chooseLanguage,
  isChoice,
  targetOf,
  type Jar,
} from "./language";
import { pathOf, type Lang } from "@/config/paths";

/** A cookie jar stand-in. `refuse` makes the browser keep nothing (blocked cookies). */
function fakeJar(initial: string | null = null, refuse = false) {
  let value = initial;
  const jar: Jar = {
    read: () => value,
    write: (lang) => {
      if (!refuse) value = lang;
    },
    clear: () => {
      value = null;
    },
  };
  return {
    jar,
    get value() {
      return value;
    },
  };
}

const addressOf = (lang: Lang) => pathOf("listas", lang);

describe("isChoice", () => {
  it("accepts auto and every language of the site", () => {
    expect(["auto", "es", "en", "de", "zh-tw"].every(isChoice)).toBe(true);
    expect(isChoice("ja")).toBe(false);
    expect(isChoice(null)).toBe(false);
  });
});

describe("alignTarget", () => {
  it("does nothing for the automatic choice", () => {
    const f = fakeJar();
    expect(alignTarget("auto", "en", f.jar, addressOf)).toBeNull();
    expect(f.value).toBeNull();
  });

  it("writes the cookie for an explicit choice that has none, and moves a page of the other language", () => {
    const f = fakeJar();
    expect(alignTarget("es", "en", f.jar, addressOf)).toBe("/es/listas");
    expect(f.value).toBe("es");
  });

  it("writes the cookie and keeps the page when the choice is its language", () => {
    const f = fakeJar();
    expect(alignTarget("en", "en", f.jar, addressOf)).toBeNull();
    expect(f.value).toBe("en");
  });

  it("does not move a visitor who already has a cookie, whatever it says", () => {
    const f = fakeJar("en");
    expect(alignTarget("es", "es", f.jar, addressOf)).toBeNull();
    expect(f.value).toBe("en");
  });

  it("does not move when the cookie cannot be read back (blocked cookies), so there is no loop", () => {
    const f = fakeJar(null, true);
    expect(alignTarget("es", "en", f.jar, addressOf)).toBeNull();
    expect(f.value).toBeNull();
  });

  it("does not move when writing the cookie throws", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const jar: Jar = {
      read: () => null,
      write: () => {
        throw new Error("denied");
      },
      clear: () => undefined,
    };
    expect(alignTarget("es", "en", jar, addressOf)).toBeNull();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it("moves once: the page it moves to finds the cookie and stays", () => {
    const f = fakeJar();
    const first = alignTarget("es", "en", f.jar, addressOf);
    expect(first).toBe("/es/listas");
    // The page at the new address: its language is Spanish, and the cookie is there now.
    expect(alignTarget("es", "es", f.jar, addressOf)).toBeNull();
  });
});

describe("autoLanguage", () => {
  it("takes the first language of the browser's list that the site has", () => {
    expect(autoLanguage(["es-ES", "en"])).toBe("es");
    expect(autoLanguage(["pt-PT"])).toBe("pt");
    expect(autoLanguage(["de-DE", "en-US"])).toBe("de");
    expect(autoLanguage(["zh-HK"])).toBe("zh-tw");
  });

  it("is English for a language the site does not have, or for no language", () => {
    expect(autoLanguage(["ja-JP", "es"])).toBe("en");
    expect(autoLanguage([])).toBe("en");
  });
});

describe("targetOf", () => {
  const here = (pathname: string, search = "", hash = "") => ({
    pathname,
    search,
    hash,
  });

  it("opens the same page in the chosen language, keeping the query and the hash", () => {
    expect(targetOf("es", "listas", here("/lists", "?sort=price", "#abc"))).toBe(
      "/es/listas?sort=price#abc",
    );
    expect(targetOf("en", "skins", here("/es/skins", "", "#x"))).toBe("/skins#x");
  });

  it("opens a translated language under its code, with the English slugs", () => {
    expect(targetOf("de", "listas", here("/lists"))).toBe("/de/lists");
    expect(targetOf("zh-tw", "inicio", here("/"))).toBe("/zh-tw");
  });

  it("returns null when the page is already at that address", () => {
    expect(targetOf("es", "listas", here("/es/listas"))).toBeNull();
    expect(targetOf("en", "report", here("/report", "?a=1"))).toBeNull();
  });

  it("opens the home in Spanish on /es", () => {
    expect(targetOf("es", "inicio", here("/"))).toBe("/es");
  });
});

describe("chooseLanguage", () => {
  const stored: Record<string, string> = {};
  const at = (pathname: string, languages = ["en-US"], search = "", hash = "") => {
    const location = { pathname, search, hash, assign: vi.fn(), reload: vi.fn() };
    vi.stubGlobal("location", location);
    const stubbedDocument = { cookie: "", querySelector: () => null };
    vi.stubGlobal("document", stubbedDocument);
    vi.stubGlobal("navigator", { languages });
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => stored[k] ?? null,
      setItem: (k: string, v: string) => {
        stored[k] = v;
      },
    });
    // The page cannot be fetched here: the change falls back to loading the address.
    const fetch = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    vi.stubGlobal("fetch", fetch);
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    return { location, fetch, document: stubbedDocument };
  };
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    for (const k of Object.keys(stored)) delete stored[k];
  });

  it("stores the choice and does nothing when the address is already the page's", async () => {
    const { location, fetch } = at("/lists");
    const repaint = vi.fn();
    await chooseLanguage("en", "listas", repaint);
    expect(stored["agio-web.lang"]).toBe('"en"');
    expect(fetch).not.toHaveBeenCalled();
    expect(location.assign).not.toHaveBeenCalled();
    expect(repaint).not.toHaveBeenCalled();
  });

  it("sets the cookie of a language, then clears it for auto", async () => {
    const { location, document } = at("/lists");
    await chooseLanguage("es", "listas", vi.fn());
    expect(stored["agio-web.lang"]).toBe('"es"');
    expect(document.cookie).toContain("agio_lang=es");
    expect(location.assign).toHaveBeenCalledWith("/es/listas");
    await chooseLanguage("auto", "listas", vi.fn());
    expect(stored["agio-web.lang"]).toBe('"auto"');
    expect(document.cookie).toContain("Max-Age=0");
  });

  it("opens the address of the choice in place, with the query and the hash kept", async () => {
    const { fetch, location } = at("/lists", ["en-US"], "?sort=price", "#abc");
    const repaint = vi.fn();
    await chooseLanguage("es", "listas", repaint);
    expect(fetch).toHaveBeenCalledWith(
      "/es/listas?sort=price",
      expect.objectContaining({ signal: expect.anything() }),
    );
    // The fetch fails here: the address is loaded the usual way, the repaint is not run.
    expect(location.assign).toHaveBeenCalledWith("/es/listas?sort=price#abc");
    expect(repaint).not.toHaveBeenCalled();
  });

  it("for auto, opens the address of the browser's language, not the English root", async () => {
    const { fetch, location } = at("/es/listas", ["de-DE", "en"]);
    await chooseLanguage("auto", "listas", vi.fn());
    expect(fetch).toHaveBeenCalledWith(
      "/de/lists",
      expect.anything(),
    );
    expect(location.assign).toHaveBeenCalledWith("/de/lists");
  });

  it("for auto with the browser in English, opens the English root address", async () => {
    const { location } = at("/es/listas", ["en-US"]);
    await chooseLanguage("auto", "listas", vi.fn());
    expect(location.assign).toHaveBeenCalledWith("/lists");
  });

  it("for auto on the English page of the browser's language, does nothing", async () => {
    const { fetch, location } = at("/lists", ["en-US"]);
    await chooseLanguage("auto", "listas", vi.fn());
    expect(fetch).not.toHaveBeenCalled();
    expect(location.assign).not.toHaveBeenCalled();
    expect(location.reload).not.toHaveBeenCalled();
  });
});
