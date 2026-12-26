// Development-only API mock, selected by ?mock=<state>.
// Uses the real PricebookOut and HistoryBundle JSON shapes from agio-sync/agio-vault.
// Strictly guarded by import.meta.env.DEV in api.ts and worker.ts so it is never bundled in dist/.
import type {
  Faction,
  HistoryBundleJson,
  PricebookJson,
  Region,
  Ruleset,
} from "@/scripts/prices/lua";
import type {
  AccountState,
  ApiResult,
  WebPriceHouse,
  WebPricesResponse,
} from "./api";

let mockDownloadsUsed = 0;

/** Signed-in states whose last sign in is old: the Vault asks for a new one before a link or a delete. */
const STALE_SIGN_IN = new Set(["signed_in_stale", "link_reauth", "delete_reauth"]);

function mockName(): string | null {
  if (typeof window === "undefined") return null;
  return new URLSearchParams(window.location.search).get("mock");
}

function nowIso(offsetMin = 0): string {
  return new Date(Date.now() + offsetMin * 60_000).toISOString();
}

export function recordMockDownload(): void {
  mockDownloadsUsed += 1;
}

export function maybeMockAccount(): ApiResult<AccountState> | null {
  const m = mockName();
  if (!m) return null;
  if (m === "offline") return { ok: false, offline: true };
  if (m === "rate_limited")
    return { ok: false, offline: false, status: 429, error: "rate_limited", retryAfter: 90 };
  if (
    m === "guest" ||
    m.startsWith("err_") ||
    m === "no_neutral" ||
    m === "ready" ||
    m === "history_fail" ||
    m === "bench30mb" ||
    m === "limit_reached"
  ) {
    const baseLeft = m === "limit_reached" ? 0 : 2;
    const left = Math.max(0, baseLeft - mockDownloadsUsed);
    return {
      ok: true,
      data: {
        signed_in: false,
        access: {
          kind: "visitor",
          fetches_limit: 2,
          fetches_left: left,
          last_fetch_at: left < 2 ? nowIso(-5) : null,
          next_fetch_at: left === 0 ? nowIso(1380) : null,
          period_seconds: 86_400,
        },
      },
    };
  }
  const baseLeft = m === "signed_in_limit" ? 0 : 1;
  const left = Math.max(0, baseLeft - mockDownloadsUsed);
  return {
    ok: true,
    data: {
      signed_in: true,
      provider: m === "signed_in_google" ? "google" : "discord",
      created_at: nowIso(-60 * 24 * 12),
      access: {
        kind: "account",
        fetches_limit: 1,
        fetches_left: left,
        last_fetch_at: nowIso(-15),
        next_fetch_at: left === 0 ? nowIso(45) : null,
        period_seconds: 3_600,
      },
      devices:
        m === "signed_in_devices" || m === "link_max_devices"
          ? [
              {
                id: "dev-1",
                label: "Desktop-Main",
                last_seen_at: nowIso(-12),
              },
              {
                id: "dev-2",
                label: "Laptop-Home",
                last_seen_at: nowIso(-180),
              },
            ]
          : [
              {
                id: "dev-1",
                label: "Desktop-Main",
                last_seen_at: nowIso(-12),
              },
            ],
      max_devices: 2,
      recent_sign_in: !STALE_SIGN_IN.has(m),
      session_expires_at: nowIso(60 * 24 * 20),
    },
  };
}

export function maybeMockOk(): ApiResult<{ ok: boolean }> | null {
  const m = mockName();
  if (!m) return null;
  if (m === "offline") return { ok: false, offline: true };
  return { ok: true, data: { ok: true } };
}

export function maybeMockAccountDelete(): ApiResult<{ ok: boolean }> | null {
  const m = mockName();
  if (!m) return null;
  if (m === "offline") return { ok: false, offline: true };
  if (m === "delete_reauth")
    return { ok: false, offline: false, status: 403, error: "reauth_required" };
  return { ok: true, data: { ok: true } };
}

export function maybeMockLinkConfirm(
  differentNetworkOk: boolean,
): ApiResult<{ ok: boolean }> | null {
  const m = mockName();
  if (!m) return null;
  if (m === "offline") return { ok: false, offline: true };
  if (m === "link_reauth")
    return { ok: false, offline: false, status: 403, error: "reauth_required" };
  if (m === "link_different" && !differentNetworkOk)
    return { ok: false, offline: false, status: 409, error: "different_network" };
  if (m === "link_expired") {
    return { ok: false, offline: false, status: 410, error: "link_expired" };
  }
  if (m === "link_max_devices") {
    return {
      ok: false,
      offline: false,
      status: 409,
      error: "max_devices_reached",
    };
  }
  return { ok: true, data: { ok: true } };
}

export function maybeMockWebPrices(): ApiResult<WebPricesResponse> | null {
  const m = mockName();
  if (!m) return null;
  if (m === "offline") return { ok: false, offline: true };
  const histSize = m === "bench30mb" ? 30 * 1024 * 1024 : 2_450_000;
  const houses: WebPriceHouse[] = [
    {
      key: "us-normal-horde",
      region: "us",
      ruleset: "normal",
      faction: "horde",
      updated_at: nowIso(-42),
      files: {
        prices: { name: "pricebook_us_normal_horde.json", size: 420_000 },
        history: { name: "pricebook_history_us_normal_horde.json", size: histSize },
      },
    },
    {
      key: "us-normal-alliance",
      region: "us",
      ruleset: "normal",
      faction: "alliance",
      updated_at: nowIso(-55),
      files: {
        prices: { name: "pricebook_us_normal_alliance.json", size: 410_000 },
        history: { name: "pricebook_history_us_normal_alliance.json", size: histSize },
      },
    },
    {
      key: "eu-pvp-horde",
      region: "eu",
      ruleset: "pvp",
      faction: "horde",
      updated_at: nowIso(-19),
      files: {
        prices: { name: "pricebook_eu_pvp_horde.json", size: 390_000 },
        history: null,
      },
    },
  ];
  if (m !== "no_neutral" && m !== "bench30mb") {
    houses.push({
      key: "us-normal-neutral",
      region: "us",
      ruleset: "normal",
      faction: "neutral",
      updated_at: nowIso(-65),
      files: {
        prices: { name: "pricebook_us_normal_neutral.json", size: 120_000 },
        history: { name: "pricebook_history_us_normal_neutral.json", size: 480_000 },
      },
    });
  }
  return { ok: true, data: { houses } };
}

/** Builds a realistic PricebookOut matching agio-sync core/src/api.rs. */
export function buildMockPricebook(
  region: Region,
  ruleset: Ruleset,
  faction: Faction,
): PricebookJson {
  const nowHour = Math.floor(Date.now() / 3_600_000) - 1;
  const today = new Date().toISOString().slice(0, 10);
  const todayDay = Math.floor(Date.now() / 86_400_000);
  return {
    schema: "agio_vault.pricebook",
    schema_version: 2,
    series: {
      region,
      ruleset,
      faction,
      external_key: "blizzard:2:114",
      label: null,
    },
    as_of_date: today,
    no_value: 0,
    items: {
      columns: [
        "lowest",
        "typical",
        "longTerm",
        "salesPerDay",
        "listings",
        "asOfDay",
        "recent",
        "asOfHour",
      ],
      data: {
        "2589": [120, 145, 138, 18.5, 42, todayDay, 140, nowHour],
        "2592": [410, 460, 445, 9.2, 29, todayDay, 450, nowHour - 1],
        "2770": [380, 405, 390, 22.0, 51, todayDay, 400, nowHour],
        "101:1234": [0, 70000, 70000, 2.5, 5, todayDay, 70000, nowHour],
      },
    },
  };
}

/** Builds a realistic HistoryBundle matching agio-sync core/src/history_bundle.rs. */
export function buildMockHistoryBundle(
  region: Region,
  ruleset: Ruleset,
  faction: Faction,
): HistoryBundleJson {
  const nowHour = Math.floor(Date.now() / 3_600_000) - 1;
  const today = new Date().toISOString().slice(0, 10);
  const todayDay = Math.floor(Date.now() / 86_400_000);
  const daily2589 = Array.from(
    { length: 40 },
    (_, i) => `${todayDay - 39 + i},${110 + i},${135 + i},${30 + (i % 15)}`,
  ).join(";");
  return {
    schema: "agio_vault.pricebook_history_bundle",
    schema_version: 1,
    built_utc_day: today,
    history: {
      schema: "agio_vault.history",
      schema_version: 1,
      series: {
        region,
        ruleset,
        faction,
        external_key: "blizzard:2:114",
      },
      as_of_date: today,
      points: {
        "2589": `${nowHour - 1},120,140,4;${nowHour},118,142,5|${daily2589}`,
        "2592": `${nowHour},410,450,2|${todayDay - 1},395,440,25;${todayDay},410,460,29`,
      },
      missing: [2770],
    },
  };
}

/** Builds a synthetic ~30 MB HistoryBundle JSON string with distinct per-item prices for worker measurement. */
export function buildMock30MbHistoryJson(
  region: Region,
  ruleset: Ruleset,
  faction: Faction,
): string {
  const nowHour = Math.floor(Date.now() / 3_600_000) - 1;
  const today = new Date().toISOString().slice(0, 10);
  const todayDay = Math.floor(Date.now() / 86_400_000);
  const targetBytes = 30 * 1024 * 1024;
  const parts: string[] = [
    `{"schema":"agio_vault.pricebook_history_bundle","schema_version":1,"built_utc_day":"${today}","history":{"schema":"agio_vault.history","schema_version":1,"series":{"region":"${region}","ruleset":"${ruleset}","faction":"${faction}","external_key":"blizzard:2:114"},"as_of_date":"${today}","points":{`,
  ];
  let approxBytes = parts[0].length;
  let itemIdx = 0;
  let seed = 1337;
  const nextRand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed;
  };
  while (approxBytes < targetBytes) {
    const basePrice = 1000 + (nextRand() % 900_000);
    const hPts: string[] = [];
    for (let h = 0; h < 168; h++) {
      const p = Math.max(1, basePrice + ((nextRand() % 4001) - 2000));
      hPts.push(`${nowHour - 167 + h},${p},${p + (nextRand() % 500)},${1 + (nextRand() % 45)}`);
    }
    const dPts: string[] = [];
    for (let d = 0; d < 90; d++) {
      const p = Math.max(1, basePrice + ((nextRand() % 6001) - 3000));
      dPts.push(`${todayDay - 89 + d},${p},${p + (nextRand() % 700)},${1 + (nextRand() % 60)}`);
    }
    const entry = `${itemIdx > 0 ? "," : ""}"${1000 + itemIdx}":"${hPts.join(";")}|${dPts.join(";")}"`;
    parts.push(entry);
    approxBytes += entry.length;
    itemIdx += 1;
  }
  parts.push(`},"missing":[]}}\n`);
  return parts.join("");
}
