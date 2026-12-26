import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setRedraw } from "@/scripts/app/redraw";
import { setView } from "@/scripts/app/view";
import {
  AGE_TICK_MS,
  POLL_MS,
  VISIBLE_MS,
  ageText,
  checkLiveIndex,
  houseEntry,
  indexEntry,
  initLiveRefresh,
  itemsEntry,
  live,
  resetLiveState,
  updateAgeNote,
  type House,
  type HouseFile,
  type IndexFile,
} from "./live";

const H1: House = {
  key: "us-normal-alliance",
  region: "us",
  type: "normal",
  faction: "alliance",
  file: "prices-us-normal-alliance-1111111111.json",
  hour: 499000,
};
const H2: House = {
  ...H1,
  file: "prices-us-normal-alliance-2222222222.json",
  hour: 499001,
};
const DATA_HOUSE: House = {
  ...H1,
  file: "prices-us-normal-alliance-0000000000.json",
  hour: 498990,
};
const LIVE_INDEX: IndexFile = { houses: [H1], items: null };
const LIVE_INDEX_V2: IndexFile = { houses: [H2], items: null };
const DATA_INDEX: IndexFile = { houses: [DATA_HOUSE], items: { file: "items-abc123.json" } };
const PRICES_V1: HouseFile = { rows: [[2589, 100, 120, 5, 10, 499000]] };
const PRICES_V2: HouseFile = { rows: [[2589, 200, 220, 8, 12, 499001]] };
const PRICES_DATA: HouseFile = { rows: [[2589, 50, 60, 2, 4, 498990]] };
const ITEMS_FILE = { items: [[2589, "Paño de lino", "Linen Cloth", 1, 1, 7, 5, 132889]] };

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

async function flush(): Promise<void> {
  for (let i = 0; i < 25; i++) await Promise.resolve();
}

function makeFakeDocument(visibilityState: "visible" | "hidden" = "visible") {
  const listeners = new Map<string, Set<() => void>>();
  const ageEl = { textContent: "" };
  const doc = {
    visibilityState,
    addEventListener: (name: string, fn: () => void) => {
      let set = listeners.get(name);
      if (!set) {
        set = new Set();
        listeners.set(name, set);
      }
      set.add(fn);
    },
    removeEventListener: (name: string, fn: () => void) => {
      listeners.get(name)?.delete(fn);
    },
    dispatch: (name: string) => {
      for (const fn of listeners.get(name) ?? []) fn();
    },
    querySelector: (selector: string) => (selector === "[data-age-note]" ? ageEl : null),
  };
  return { doc, ageEl };
}

let warnSpy: ReturnType<typeof vi.spyOn>;
let errorSpy: ReturnType<typeof vi.spyOn>;
let redrawSpy: ReturnType<typeof vi.fn<(keep?: boolean) => void>>;
let fakeDoc: ReturnType<typeof makeFakeDocument>;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(499001 * 36e5 + 10 * 60 * 1000));
  resetLiveState();
  setView("subasta");
  fakeDoc = makeFakeDocument("visible");
  vi.stubGlobal("document", fakeDoc.doc);
  redrawSpy = vi.fn();
  setRedraw(redrawSpy);
  warnSpy = vi.spyOn(console, "warn").mockImplementation(() => undefined);
  errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  resetLiveState();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("index and catalogue loading", () => {
  it("loads houses from /live/index.json (items: null) and catalogue always from /data/index.json", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url === "/live/index.json") return jsonResponse(LIVE_INDEX);
      if (url === "/data/index.json") return jsonResponse(DATA_INDEX);
      if (url === "/data/items-abc123.json") return jsonResponse(ITEMS_FILE);
      if (url === `/live/${H1.file}`) return jsonResponse(PRICES_V1);
      return new Response(null, { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    indexEntry();
    itemsEntry();
    await flush();

    expect(live.source).toBe("live");
    expect(indexEntry().state).toBe("ok");
    expect(indexEntry().value?.houses[0]?.file).toBe(H1.file);

    itemsEntry();
    await flush();
    expect(itemsEntry().state).toBe("ok");
    expect(itemsEntry().value).toEqual(ITEMS_FILE);

    houseEntry(H1);
    await flush();
    expect(houseEntry(H1).state).toBe("ok");
    expect(houseEntry(H1).value).toEqual(PRICES_V1);
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it.each([
    ["503 response", async () => new Response(null, { status: 503 })],
    ["network error", async () => { throw new Error("offline"); }],
    ["empty houses", async () => jsonResponse({ v: 1, hour: 1, items: null, houses: [] })],
    ["malformed JSON", async () => jsonResponse({ v: 1, houses: [{ key: "bad" }] })],
  ])("falls back to /data/index.json on %s with a warning", async (_, liveHandler) => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url === "/live/index.json") return liveHandler();
      if (url === "/data/index.json") return jsonResponse(DATA_INDEX);
      return new Response(null, { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    indexEntry();
    await flush();

    expect(live.source).toBe("data");
    expect(indexEntry().state).toBe("ok");
    expect(indexEntry().value?.houses[0]?.file).toBe(DATA_HOUSE.file);
    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(errorSpy).not.toHaveBeenCalled();
    // /data/index.json fetched only once even when itemsEntry is also called.
    itemsEntry();
    await flush();
    expect(fetchMock.mock.calls.filter(([u]) => u === "/data/index.json")).toHaveLength(1);
  });
});

describe("404 retry and fallback on house price file", () => {
  it("reloads /live/index.json once on 404 and fetches the updated file", async () => {
    let liveIndexCalls = 0;
    const fetchMock = vi.fn(async (url: string) => {
      if (url === "/live/index.json") {
        liveIndexCalls += 1;
        return jsonResponse(liveIndexCalls === 1 ? LIVE_INDEX : LIVE_INDEX_V2);
      }
      if (url === `/live/${H1.file}`) return new Response(null, { status: 404 });
      if (url === `/live/${H2.file}`) return jsonResponse(PRICES_V2);
      return new Response(null, { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    indexEntry();
    await flush();
    houseEntry(H1);
    await flush();

    expect(liveIndexCalls).toBe(2);
    expect(live.source).toBe("live");
    expect(houseEntry(H1).state).toBe("ok");
    expect(houseEntry(H1).value).toEqual(PRICES_V2);
    expect(indexEntry().value?.houses[0]?.file).toBe(H2.file);
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it("falls back to /data/ when the 404 reload still fails", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url === "/live/index.json") return jsonResponse(LIVE_INDEX);
      if (url === `/live/${H1.file}`) return new Response(null, { status: 404 });
      if (url === "/data/index.json") return jsonResponse(DATA_INDEX);
      if (url === `/data/${DATA_HOUSE.file}`) return jsonResponse(PRICES_DATA);
      return new Response(null, { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    indexEntry();
    await flush();
    houseEntry(H1);
    await flush();

    expect(live.source).toBe("data");
    expect(houseEntry(H1).state).toBe("ok");
    expect(houseEntry(H1).value).toEqual(PRICES_DATA);
    expect(warnSpy).toHaveBeenCalled();
    expect(errorSpy).not.toHaveBeenCalled();
  });
});

describe("polling, visibility, silent redraw, and age ticker", () => {
  it("never polls while hidden, polls every 10 min when visible, and avoids concurrent looks", async () => {
    let resolvePoll: ((r: Response) => void) | undefined;
    const fetchMock = vi.fn((url: string) => {
      if (url === "/live/index.json") {
        return new Promise<Response>((resolve) => {
          resolvePoll = resolve;
        });
      }
      return Promise.resolve(new Response(null, { status: 404 }));
    });
    vi.stubGlobal("fetch", fetchMock);

    live.cache.set("index", { state: "ok", value: LIVE_INDEX, error: null });
    live.house = H1;
    initLiveRefresh();

    fakeDoc.doc.visibilityState = "hidden";
    await vi.advanceTimersByTimeAsync(POLL_MS);
    expect(fetchMock).not.toHaveBeenCalled();

    fakeDoc.doc.visibilityState = "visible";
    await vi.advanceTimersByTimeAsync(POLL_MS);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Concurrent check is ignored while first is in flight.
    void checkLiveIndex();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    (resolvePoll as ((r: Response) => void) | undefined)?.(jsonResponse(LIVE_INDEX));
    await flush();
  });

  it("checks on visibilitychange only when last check was over 5 minutes ago", async () => {
    const fetchMock = vi.fn(async () => jsonResponse(LIVE_INDEX));
    vi.stubGlobal("fetch", fetchMock);

    live.cache.set("index", { state: "ok", value: LIVE_INDEX, error: null });
    live.house = H1;
    initLiveRefresh();

    vi.advanceTimersByTime(VISIBLE_MS - 1000);
    fakeDoc.doc.dispatch("visibilitychange");
    await flush();
    expect(fetchMock).not.toHaveBeenCalled();

    vi.advanceTimersByTime(2000);
    fakeDoc.doc.dispatch("visibilitychange");
    await flush();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("downloads newer hour first, clears memoized rows, and redraws with keep=true without loading flash", async () => {
    const statesDuringRedraw: string[] = [];
    setRedraw((keep) => {
      statesDuringRedraw.push(live.state);
      redrawSpy(keep);
    });
    const fetchMock = vi.fn(async (url: string) => {
      if (url === "/live/index.json") return jsonResponse(LIVE_INDEX_V2);
      if (url === `/live/${H2.file}`) return jsonResponse(PRICES_V2);
      return new Response(null, { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    live.state = "ok";
    live.source = "live";
    live.house = H1;
    live.cache.set("index", { state: "ok", value: LIVE_INDEX, error: null });
    live.cache.set(`house:${H1.key}`, { state: "ok", value: PRICES_V1, error: null });
    live.rows.set(H1.key, new Map([[2589, { min: 100, mkt: 120, listings: 5, sales: 10, asOf: 499000 }]]));

    await checkLiveIndex();

    expect(live.rows.has(H1.key)).toBe(false);
    expect(live.cache.get(`house:${H1.key}`)?.value).toEqual(PRICES_V2);
    expect(live.cache.get("index")?.value).toEqual(LIVE_INDEX_V2);
    expect(redrawSpy).toHaveBeenCalledWith(true);
    expect(statesDuringRedraw).toEqual(["ok"]);
  });

  it("keeps current prices when a poll fails", async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 503 }));
    vi.stubGlobal("fetch", fetchMock);

    live.state = "ok";
    live.house = H1;
    live.cache.set("index", { state: "ok", value: LIVE_INDEX, error: null });
    live.cache.set(`house:${H1.key}`, { state: "ok", value: PRICES_V1, error: null });
    const memo = new Map([[2589, { min: 100, mkt: 120, listings: 5, sales: 10, asOf: 499000 }]]);
    live.rows.set(H1.key, memo);

    await checkLiveIndex();

    expect(live.rows.get(H1.key)).toBe(memo);
    expect(live.cache.get(`house:${H1.key}`)?.value).toEqual(PRICES_V1);
    expect(redrawSpy).not.toHaveBeenCalled();
    expect(warnSpy).toHaveBeenCalled();
  });

  it("updates the age note text as time passes", () => {
    live.state = "ok";
    live.house = H1;
    initLiveRefresh();

    updateAgeNote();
    const initial = fakeDoc.ageEl.textContent;
    expect(initial).toBe(ageText(H1));
    expect(initial).toContain("1 h");

    vi.advanceTimersByTime(60 * 60 * 1000);
    vi.advanceTimersByTime(AGE_TICK_MS);
    expect(fakeDoc.ageEl.textContent).toBe(ageText(H1));
    expect(fakeDoc.ageEl.textContent).toContain("2 h");
  });
});
