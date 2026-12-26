import { afterEach, describe, expect, it, vi } from "vitest";
import { keepScroll, switchLanguage, withoutHash } from "./switch-language";

describe("withoutHash", () => {
  it("keeps the path and the query, and drops the hash", () => {
    expect(withoutHash("/es/listas?sort=price#abc")).toBe("/es/listas?sort=price");
    expect(withoutHash("/lists")).toBe("/lists");
    expect(withoutHash("/lists#")).toBe("/lists");
  });
});

describe("keepScroll", () => {
  it("scrolls by the distance the footer's list moved, instantly", () => {
    expect(keepScroll(120, 80)).toEqual({ top: -40, behavior: "instant" });
    expect(keepScroll(300, 300)).toEqual({ top: 0, behavior: "instant" });
  });
});

describe("switchLanguage without a page to swap", () => {
  // No DOM here: the page has no footer list and no parts to swap. The fetch is the first step that can fail.
  const setup = () => {
    const location = { pathname: "/lists", search: "", hash: "", assign: vi.fn() };
    vi.stubGlobal("location", location);
    vi.stubGlobal("document", { querySelector: () => null, head: null });
    vi.stubGlobal("history", { state: null, replaceState: vi.fn() });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    return { location, warn };
  };
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("loads the address the usual way when the fetch fails, and warns with the error name only", async () => {
    const { location, warn } = setup();
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("Failed to fetch"); }));
    const repaint = vi.fn();
    await switchLanguage("/es/listas?x=1#y", repaint);
    expect(location.assign).toHaveBeenCalledWith("/es/listas?x=1#y");
    expect(repaint).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith(expect.any(String), { name: "TypeError" });
  });

  it("loads the address when the page answers with an error status", async () => {
    const { location, warn } = setup();
    vi.stubGlobal("fetch", vi.fn(async () => new Response("missing", { status: 404 })));
    await switchLanguage("/de/lists", vi.fn());
    expect(location.assign).toHaveBeenCalledWith("/de/lists");
    expect(warn).toHaveBeenCalledWith(expect.any(String), { name: "Error" });
  });

  it("asks the server for the address without its hash", async () => {
    setup();
    const fetch = vi.fn(async () => { throw new TypeError("offline"); });
    vi.stubGlobal("fetch", fetch);
    await switchLanguage("/fr/auction?a=1#top", vi.fn());
    expect(fetch).toHaveBeenCalledWith("/fr/auction?a=1", expect.anything());
  });

  it("lets the last of two overlapping changes win: the older one does nothing when it ends", async () => {
    const { location } = setup();
    let fail!: (e: Error) => void;
    const first = new Promise<Response>((_, reject) => (fail = reject));
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockReturnValueOnce(first)
        .mockRejectedValueOnce(new TypeError("second")),
    );
    const a = switchLanguage("/fr/lists", vi.fn());
    const b = switchLanguage("/de/lists", vi.fn());
    fail(new TypeError("first"));
    await Promise.all([a, b]);
    expect(location.assign).toHaveBeenCalledTimes(1);
    expect(location.assign).toHaveBeenCalledWith("/de/lists");
  });
});
