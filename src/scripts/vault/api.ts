// Shared client for the Vault account and web price download API.
// Uses one constant for the origin and never embeds dev mocks in production builds.
import type { Faction, Region, Ruleset } from "@/scripts/prices/lua";

export const VAULT_ORIGIN = "https://vault.agioah.com";
export const REQUEST_TIMEOUT_MS = 20_000;

export type AuthProvider = "discord" | "google";

export interface AccessInfo {
  kind?: "guest" | "visitor" | "account" | "key";
  fetches_limit: number;
  fetches_left: number;
  last_fetch_at: string | null;
  next_fetch_at: string | null;
  period_seconds: number;
}

export interface LinkedDevice {
  id: string;
  label: string | null;
  last_seen_at: string | null;
}

export type AccountState =
  | { signed_in: false; access: AccessInfo }
  | {
      signed_in: true;
      provider: AuthProvider;
      created_at: string;
      access: AccessInfo;
      devices: LinkedDevice[];
      max_devices: number;
    };

export interface WebPriceFile {
  name: string;
  size: number;
}

export interface WebPriceHouse {
  key: string;
  region: Region;
  ruleset: Ruleset;
  faction: Faction;
  updated_at: string | null;
  files: {
    prices: WebPriceFile | null;
    history: WebPriceFile | null;
  };
}

export interface WebPricesResponse {
  houses: WebPriceHouse[];
}

export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; offline: true }
  | {
      ok: false;
      offline: false;
      status: number;
      error: string;
      access?: AccessInfo;
      retryAfter?: number;
    };

export type SignInErrorCode =
  | "cancelled"
  | "provider_error"
  | "expired"
  | "home_limit"
  | "unavailable"
  | "blocked";

export function authStartUrl(
  provider: AuthProvider,
  returnPath: string,
  lang: "es" | "en",
): string {
  const params = new URLSearchParams({
    provider,
    return: returnPath,
    lang,
  });
  return `${VAULT_ORIGIN}/v1/auth/start?${params.toString()}`;
}

export function webDownloadBaseUrl(): string {
  return `${VAULT_ORIGIN}/v1/web/download/`;
}

async function requestJson<T>(
  path: string,
  init: RequestInit = {},
): Promise<ApiResult<T>> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(`${VAULT_ORIGIN}${path}`, {
      ...init,
      credentials: "include",
      signal: ctrl.signal,
    });
    if (res.status >= 500) {
      return { ok: false, offline: true };
    }
    const body = (await res.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    if (!res.ok) {
      const retry = Number(res.headers.get("Retry-After"));
      return {
        ok: false,
        offline: false,
        status: res.status,
        error: typeof body.error === "string" ? body.error : "unknown",
        access: body.access as AccessInfo | undefined,
        retryAfter: Number.isFinite(retry) && retry > 0 ? retry : undefined,
      };
    }
    return { ok: true, data: body as T };
  } catch {
    return { ok: false, offline: true };
  } finally {
    clearTimeout(timer);
  }
}

export async function getAccount(): Promise<ApiResult<AccountState>> {
  if (import.meta.env.DEV) {
    const { maybeMockAccount } = await import("./mock");
    const mocked = maybeMockAccount();
    if (mocked) return mocked;
  }
  return requestJson<AccountState>("/v1/account");
}

export async function signOut(): Promise<ApiResult<{ ok: boolean }>> {
  if (import.meta.env.DEV) {
    const { maybeMockOk } = await import("./mock");
    const mocked = maybeMockOk();
    if (mocked) return mocked;
  }
  return requestJson<{ ok: boolean }>("/v1/account/signout", {
    method: "POST",
  });
}

export async function deleteAccount(): Promise<ApiResult<{ ok: boolean }>> {
  if (import.meta.env.DEV) {
    const { maybeMockOk } = await import("./mock");
    const mocked = maybeMockOk();
    if (mocked) return mocked;
  }
  return requestJson<{ ok: boolean }>("/v1/account", { method: "DELETE" });
}

export async function removeDevice(
  deviceId: string,
): Promise<ApiResult<{ ok: boolean }>> {
  if (import.meta.env.DEV) {
    const { maybeMockOk } = await import("./mock");
    const mocked = maybeMockOk();
    if (mocked) return mocked;
  }
  return requestJson<{ ok: boolean }>(
    `/v1/account/devices/${encodeURIComponent(deviceId)}`,
    { method: "DELETE" },
  );
}

export async function confirmLink(
  code: string,
): Promise<ApiResult<{ ok: boolean }>> {
  if (import.meta.env.DEV) {
    const { maybeMockLinkConfirm } = await import("./mock");
    const mocked = maybeMockLinkConfirm();
    if (mocked) return mocked;
  }
  return requestJson<{ ok: boolean }>("/v1/link/confirm", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code }),
  });
}

export async function sendAppeal(payload: {
  ref: string;
  message: string;
  contact: string;
}): Promise<ApiResult<{ ok: boolean }>> {
  if (import.meta.env.DEV) {
    const { maybeMockOk } = await import("./mock");
    const mocked = maybeMockOk();
    if (mocked) return mocked;
  }
  return requestJson<{ ok: boolean }>("/v1/account/appeals", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function getWebPrices(): Promise<ApiResult<WebPricesResponse>> {
  if (import.meta.env.DEV) {
    const { maybeMockWebPrices } = await import("./mock");
    const mocked = maybeMockWebPrices();
    if (mocked) return mocked;
  }
  return requestJson<WebPricesResponse>("/v1/web/prices");
}

export function currentMockMode(): string | null {
  if (!import.meta.env.DEV || typeof window === "undefined") return null;
  return new URLSearchParams(window.location.search).get("mock");
}

export async function notifyMockDownloadDone(): Promise<void> {
  if (!import.meta.env.DEV) return;
  const { recordMockDownload } = await import("./mock");
  recordMockDownload();
}
