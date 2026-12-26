import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setRedraw } from "@/scripts/app/redraw";
import { setView } from "@/scripts/app/view";
import { renderIn } from "@/scripts/lib/i18n";
import { store } from "@/scripts/lib/store";
import {
  houseEntry,
  houseOptions,
  hpref,
  live,
  resetLiveState,
  setHouse,
  type House,
  type HouseFile,
  type IndexFile,
} from "./live";
import { priceNote, wantLive } from "./prices";
import { serverPicker } from "./server-picker";

const makeHouse = (region: string, type: string, faction: string): House => ({
  key: `${region}-${type}-${faction}`,
  region,
  type,
  faction,
  file: `prices-${region}-${type}-${faction}.json`,
  hour: 499000,
});

const US_NA = makeHouse("us", "normal", "alliance");
const US_NH = makeHouse("us", "normal", "horde");
const US_NB = makeHouse("us", "normal", "neutral");
const US_PA = makeHouse("us", "pvp", "alliance");
const US_PH = makeHouse("us", "pvp", "horde");
const US_RA = makeHouse("us", "roleplay", "alliance");
const US_RH = makeHouse("us", "roleplay", "horde");
const EU_NA = makeHouse("eu", "normal", "alliance");
const EU_PA = makeHouse("eu", "pvp", "alliance");
const EU_PH = makeHouse("eu", "pvp", "horde");

const IX: IndexFile = {
  houses: [US_NA, US_NH, US_NB, US_PA, US_PH, US_RA, US_RH, EU_NA, EU_PA, EU_PH],
  items: { file: "items-test.json" },
};
const ITEMS = { items: [[2589, "Paño de lino", "Linen Cloth", 1, 1, 7, 5, 132889]] };

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

async function flush(): Promise<void> {
  for (let i = 0; i < 30; i++) await Promise.resolve();
}

function makeFakeView() {
  const attrs = new Map<string, string>();
  const classes = new Set<string>();
  const ageEl = { dataset: {} as Record<string, string> };
  const main = {
    setAttribute: (k: string, v: string) => attrs.set(k, v),
    removeAttribute: (k: string) => attrs.delete(k),
    getAttribute: (k: string) => attrs.get(k) ?? null,
    classList: {
      add: (c: string) => classes.add(c),
      remove: (c: string) => classes.delete(c),
      contains: (c: string) => classes.has(c),
    },
    querySelector: (sel: string) =>
      sel === '.lw-age[role="status"]' ? ageEl : null,
  };
  const doc = {
    visibilityState: "visible",
    getElementById: (id: string) => (id === "view" ? main : null),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    querySelector: vi.fn(() => null),
  };
  return { doc, main, ageEl };
}

function makeFakeStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      data.set(k, v);
    },
    removeItem: (k: string) => {
      data.delete(k);
    },
  };
}

let redrawSpy: ReturnType<typeof vi.fn<(keep?: boolean) => void>>;
let fakeView: ReturnType<typeof makeFakeView>;

beforeEach(() => {
  vi.useFakeTimers();
  resetLiveState();
  setView("subasta");
  fakeView = makeFakeView();
  vi.stubGlobal("document", fakeView.doc);
  vi.stubGlobal("localStorage", makeFakeStorage());
  redrawSpy = vi.fn();
  setRedraw(redrawSpy);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  live.source = "data";
  live.cache.set("index", { state: "ok", value: IX, error: null });
  live.cache.set("data-index", { state: "ok", value: IX, error: null });
  live.cache.set("items", { state: "ok", value: ITEMS, error: null });
});

afterEach(() => {
  resetLiveState();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("server-switch behavior", () => {
  it("setHouse redraws immediately with keep=true and falls back when a choice does not exist in the new region", () => {
    store.set("house", { region: "us", type: "normal", faction: "neutral" });
    setHouse("region", "eu");
    expect(redrawSpy).toHaveBeenCalledTimes(1);
    expect(redrawSpy).toHaveBeenCalledWith(true);
    expect(hpref()).toEqual({ region: "eu", type: "normal", faction: "alliance" });
    const html = renderIn("es", () => serverPicker(houseOptions(IX, hpref())));
    expect(html).toContain("EU · Normal · Alianza");
  });

  it("ignores redraws from stale house responses during rapid clicks and shows cached houses at once", async () => {
    const pending = new Map<string, ReturnType<typeof deferred<Response>>>();
    const fetchMock = vi.fn((url: string) => {
      const d = deferred<Response>();
      pending.set(url, d);
      return d.promise;
    });
    vi.stubGlobal("fetch", fetchMock);

    // Seed initial shown house so switching sets aria-busy.
    live.cache.set(`house:${US_NA.key}`, {
      state: "ok",
      value: { rows: [[2589, 100, 120, 5, 10, 499000]] } satisfies HouseFile,
      error: null,
    });
    store.set("house", { region: "us", type: "normal", faction: "alliance" });
    wantLive();
    expect(live.shown?.key).toBe(US_NA.key);

    // Rapid clicks: EU -> PvP -> Horde.
    setHouse("region", "eu");
    wantLive();
    setHouse("type", "pvp");
    wantLive();
    setHouse("faction", "horde");
    wantLive();

    expect(live.house?.key).toBe(EU_PH.key);
    expect(fakeView.main.getAttribute("aria-busy")).toBe("true");
    expect(fakeView.main.classList.contains("is-house-busy")).toBe(true);
    expect(renderIn("es", () => priceNote())).toContain("EU · PvP · Horda");

    redrawSpy.mockClear();

    // Older responses arrive first: they must NOT redraw.
    pending.get(`/data/${EU_NA.file}`)?.resolve(
      jsonResponse({ rows: [[2589, 200, 220, 5, 10, 499000]] }),
    );
    pending.get(`/data/${EU_PA.file}`)?.resolve(
      jsonResponse({ rows: [[2589, 300, 320, 5, 10, 499000]] }),
    );
    await flush();
    expect(redrawSpy).not.toHaveBeenCalled();

    // Latest choice arrives: triggers redraw and clears busy state.
    pending.get(`/data/${EU_PH.file}`)?.resolve(
      jsonResponse({ rows: [[2589, 400, 420, 5, 10, 499000]] }),
    );
    await flush();
    expect(redrawSpy).toHaveBeenCalledTimes(1);
    expect(redrawSpy).toHaveBeenCalledWith(true);

    wantLive();
    expect(live.state).toBe("ok");
    expect(live.shown?.key).toBe(EU_PH.key);
    expect(fakeView.main.getAttribute("aria-busy")).toBeNull();

    // Going back to already-seen house shows at once from memory without fetching.
    const callsBefore = fetchMock.mock.calls.length;
    setHouse("region", "us");
    setHouse("type", "normal");
    setHouse("faction", "alliance");
    wantLive();
    expect(live.state).toBe("ok");
    expect(live.shown?.key).toBe(US_NA.key);
    expect(fetchMock.mock.calls.length).toBe(callsBefore);
  });

  it("queues comparison houses after draw, limits to 4 concurrent, filters by region, and aborts on region change", async () => {
    let active = 0;
    let maxActive = 0;
    const requested: string[] = [];
    const signals: AbortSignal[] = [];

    const fetchMock = vi.fn((url: string, init?: RequestInit) => {
      requested.push(url);
      if (init?.signal) signals.push(init.signal);
      active += 1;
      maxActive = Math.max(maxActive, active);
      return new Promise<Response>((resolve, reject) => {
        const timer = setTimeout(() => {
          active -= 1;
          resolve(jsonResponse({ rows: [] }));
        }, 50);
        init?.signal?.addEventListener("abort", () => {
          clearTimeout(timer);
          active -= 1;
          reject(new DOMException("Aborted", "AbortError"));
        });
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    live.house = US_NA;
    live.cache.set(`house:${US_NA.key}`, {
      state: "ok",
      value: { rows: [] },
      error: null,
    });

    // Different-region house must never be requested while active region is US.
    houseEntry(EU_NA);
    // Request 6 other US houses.
    for (const h of [US_NH, US_NB, US_PA, US_PH, US_RA, US_RH]) {
      houseEntry(h);
    }

    // Nothing fired synchronously before draw finishes.
    expect(fetchMock).not.toHaveBeenCalled();

    // After setTimeout(0), at most 4 start at once.
    await vi.advanceTimersByTimeAsync(1);
    expect(maxActive).toBe(4);
    expect(requested).toHaveLength(4);
    expect(requested.every((u) => u.includes("prices-us-"))).toBe(true);

    // Changing region aborts in-flight US background fetches and clears pending entries.
    setHouse("region", "eu");
    expect(signals.every((s) => s.aborted)).toBe(true);
    expect(live.cache.has(`house:${US_RA.key}`)).toBe(false);
    expect(live.cache.has(`house:${US_RH.key}`)).toBe(false);
  });
});
