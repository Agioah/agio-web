import { describe, it, expect, afterEach, vi } from "vitest";
import {
  alignTarget,
  chooseLanguage,
  isChoice,
  targetOf,
  type Jar,
} from "./language";
import { pathOf } from "@/config/paths";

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

const addressOf = (lang: "es" | "en") => pathOf("listas", lang);

describe("isChoice", () => {
  it("accepts only auto, es and en", () => {
    expect(["auto", "es", "en"].every(isChoice)).toBe(true);
    expect(isChoice("fr")).toBe(false);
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

describe("targetOf", () => {
  const here = (pathname: string, search = "", hash = "") => ({
    pathname,
    search,
    hash,
  });

  it("opens the same page in the chosen language, keeping the query and the hash", () => {
    expect(
      targetOf("es", "listas", here("/lists", "?sort=price", "#abc")),
    ).toBe("/es/listas?sort=price#abc");
    expect(targetOf("en", "skins", here("/es/skins", "", "#x"))).toBe(
      "/skins#x",
    );
  });

  it("opens the English root address for the automatic choice", () => {
    expect(targetOf("auto", "subasta", here("/es/subasta"))).toBe("/auction");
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
  const at = (pathname: string) => {
    const location = {
      pathname,
      search: "",
      hash: "",
      assign: vi.fn(),
      reload: vi.fn(),
    };
    vi.stubGlobal("location", location);
    vi.stubGlobal("document", { cookie: "" });
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {} });
    return location;
  };
  afterEach(() => vi.unstubAllGlobals());

  it("loads an English root page again for auto, so that the Worker decides", () => {
    const location = at("/lists");
    chooseLanguage("auto", "listas");
    expect(location.reload).toHaveBeenCalledOnce();
    expect(location.assign).not.toHaveBeenCalled();
  });

  it("opens the English root address for auto on a Spanish page", () => {
    const location = at("/es/listas");
    chooseLanguage("auto", "listas");
    expect(location.assign).toHaveBeenCalledWith("/lists");
    expect(location.reload).not.toHaveBeenCalled();
  });

  it("stays on the page when the choice is its language", () => {
    const location = at("/lists");
    chooseLanguage("en", "listas");
    expect(location.assign).not.toHaveBeenCalled();
    expect(location.reload).not.toHaveBeenCalled();
  });
});
