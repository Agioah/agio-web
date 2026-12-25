// Web Worker that fetches, streams, parses JSON, renders Lua, and builds Agio_WebPrices.zip off the main thread.
// Uses a 30-second stall timeout (resets on every received chunk) rather than a fixed total timeout.
import {
  parseHistoryBundle,
  parsePricebook,
  renderHouseLuaFromJson,
  renderToc,
  type Faction,
  type HistoryBundleJson,
  type PricebookJson,
  type Region,
  type Ruleset,
} from "./lua";
import { buildCompressedZip } from "./zip";
import type { AccessInfo, WebPriceFile } from "@/scripts/vault/api";

export const STALL_TIMEOUT_MS = 30_000;

export interface WorkerHouseTask {
  region: Region;
  ruleset: Ruleset;
  faction: Faction;
  pricesFile: WebPriceFile;
  historyFile: WebPriceFile | null;
}

export interface WorkerRequest {
  downloadBaseUrl: string;
  houses: WorkerHouseTask[];
  mockMode?: string | null;
}

export type WorkerResponse =
  | {
      type: "progress";
      phase: "download" | "build" | "zip";
      loadedBytes: number;
      totalBytes: number;
      percent: number;
    }
  | {
      type: "done";
      zip: ArrayBuffer;
      zipBytes: number;
      historyFailed: boolean;
      historyByteLength: number;
    }
  | {
      type: "error";
      kind: "offline" | "limit_reached" | "failed";
      access?: AccessInfo;
      message?: string;
    };

const encoder = new TextEncoder();

type FetchBytesResult =
  | { ok: true; text: string; bytes: number }
  | {
      ok: false;
      kind: "offline" | "limit_reached" | "failed";
      access?: AccessInfo;
    };

/**
 * Fetches a URL with credentials and streams chunks with a 30s stall timeout (resets on every chunk).
 * Calls onChunk(bytesDelta) as bytes arrive so progress reflects real bytes transferred.
 */
async function fetchTextWithStallTimeout(
  url: string,
  onChunk: (delta: number, contentLength: number | null) => void,
): Promise<FetchBytesResult> {
  const ctrl = new AbortController();
  let stallTimer = setTimeout(() => ctrl.abort(), STALL_TIMEOUT_MS);
  const bump = () => {
    clearTimeout(stallTimer);
    stallTimer = setTimeout(() => ctrl.abort(), STALL_TIMEOUT_MS);
  };

  try {
    const res = await fetch(url, {
      credentials: "include",
      signal: ctrl.signal,
    });
    bump();

    if (res.status === 429) {
      const body = (await res.json().catch(() => ({}))) as Record<
        string,
        unknown
      >;
      return {
        ok: false,
        kind: "limit_reached",
        access: body.access as AccessInfo | undefined,
      };
    }
    if (res.status >= 500) {
      return { ok: false, kind: "offline" };
    }
    if (!res.ok) {
      return { ok: false, kind: "failed" };
    }

    const headerLen = Number(res.headers.get("Content-Length"));
    const contentLength =
      Number.isFinite(headerLen) && headerLen > 0 ? headerLen : null;

    if (!res.body) {
      const text = await res.text();
      const bytes = encoder.encode(text).byteLength;
      onChunk(bytes, contentLength);
      return { ok: true, text, bytes };
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    const parts: string[] = [];
    let total = 0;

    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      bump();
      if (value && value.byteLength > 0) {
        total += value.byteLength;
        parts.push(decoder.decode(value, { stream: true }));
        onChunk(value.byteLength, contentLength);
      }
    }
    parts.push(decoder.decode());
    return { ok: true, text: parts.join(""), bytes: total };
  } catch {
    return { ok: false, kind: "offline" };
  } finally {
    clearTimeout(stallTimer);
  }
}

async function handleRequest(req: WorkerRequest): Promise<void> {
  const post = (m: WorkerResponse) => self.postMessage(m);
  const { houses, downloadBaseUrl, mockMode } = req;

  if (!houses.length) {
    post({ type: "error", kind: "failed", message: "no_houses" });
    return;
  }

  let totalBytes = 0;
  for (const h of houses) {
    totalBytes += Math.max(1, h.pricesFile.size || 0);
    if (h.historyFile) totalBytes += Math.max(1, h.historyFile.size || 0);
  }
  let loadedBytes = 0;
  let lastReportAt = 0;

  const reportDownload = (force = false) => {
    const now = performance.now();
    if (!force && now - lastReportAt < 50) return;
    lastReportAt = now;
    const ratio = totalBytes > 0 ? Math.min(1, loadedBytes / totalBytes) : 0;
    post({
      type: "progress",
      phase: "download",
      loadedBytes,
      totalBytes,
      percent: Math.min(78, Math.max(1, Math.round(ratio * 78))),
    });
  };

  const entries: { name: string; data: Uint8Array }[] = [
    {
      name: "Agio_WebPrices/Agio_WebPrices.toc",
      data: encoder.encode(renderToc()),
    },
  ];
  let historyFailed = false;
  let historyByteLength = 0;

  reportDownload(true);

  for (let i = 0; i < houses.length; i++) {
    const h = houses[i];
    let pricebook: PricebookJson;
    let historyBundle: HistoryBundleJson | null = null;

    if (import.meta.env.DEV && mockMode) {
      if (mockMode === "offline") {
        post({ type: "error", kind: "offline" });
        return;
      }
      if (mockMode === "limit_reached") {
        post({ type: "error", kind: "limit_reached" });
        return;
      }
      const mock = await import("@/scripts/vault/mock");
      const priceText = JSON.stringify(
        mock.buildMockPricebook(h.region, h.ruleset, h.faction),
      );
      loadedBytes += h.pricesFile.size || priceText.length;
      reportDownload(true);
      pricebook = parsePricebook(JSON.parse(priceText));

      if (h.historyFile) {
        if (mockMode === "history_fail") {
          historyFailed = true;
        } else {
          const histText =
            mockMode === "bench30mb"
              ? mock.buildMock30MbHistoryJson(h.region, h.ruleset, h.faction)
              : JSON.stringify(
                  mock.buildMockHistoryBundle(h.region, h.ruleset, h.faction),
                );
          historyByteLength += histText.length;
          loadedBytes += h.historyFile.size || histText.length;
          reportDownload(true);
          historyBundle = parseHistoryBundle(JSON.parse(histText));
        }
      }
    } else {
      const priceUrl = `${downloadBaseUrl}${encodeURIComponent(h.pricesFile.name)}`;
      let expectedPrice = h.pricesFile.size;
      const pRes = await fetchTextWithStallTimeout(priceUrl, (delta, len) => {
        if (len && len !== expectedPrice) {
          totalBytes += len - expectedPrice;
          expectedPrice = len;
        }
        loadedBytes += delta;
        reportDownload();
      });
      if (!pRes.ok) {
        post({ type: "error", kind: pRes.kind, access: pRes.access });
        return;
      }
      try {
        pricebook = parsePricebook(JSON.parse(pRes.text));
      } catch {
        post({ type: "error", kind: "failed", message: "invalid_pricebook" });
        return;
      }

      if (h.historyFile) {
        const histUrl = `${downloadBaseUrl}${encodeURIComponent(h.historyFile.name)}`;
        let expectedHist = h.historyFile.size;
        const hRes = await fetchTextWithStallTimeout(histUrl, (delta, len) => {
          if (len && len !== expectedHist) {
            totalBytes += len - expectedHist;
            expectedHist = len;
          }
          loadedBytes += delta;
          reportDownload();
        });
        if (!hRes.ok) {
          if (hRes.kind === "limit_reached") {
            post({
              type: "error",
              kind: "limit_reached",
              access: hRes.access,
            });
            return;
          }
          historyFailed = true;
        } else {
          historyByteLength += hRes.bytes;
          try {
            historyBundle = parseHistoryBundle(JSON.parse(hRes.text));
          } catch {
            historyFailed = true;
          }
        }
      }
    }

    const buildPct = 80 + Math.round(((i + 1) / houses.length) * 10);
    post({
      type: "progress",
      phase: "build",
      loadedBytes,
      totalBytes,
      percent: buildPct,
    });

    const lua = renderHouseLuaFromJson(
      h.region,
      h.ruleset,
      h.faction,
      pricebook,
      historyBundle,
    );
    entries.push({
      name: `Agio_WebPrices/${h.region}-${h.ruleset}-${h.faction}.lua`,
      data: encoder.encode(lua),
    });
  }

  post({
    type: "progress",
    phase: "zip",
    loadedBytes: totalBytes,
    totalBytes,
    percent: 93,
  });

  const zipBytes = await buildCompressedZip(entries);
  const buffer = zipBytes.buffer.slice(
    zipBytes.byteOffset,
    zipBytes.byteOffset + zipBytes.byteLength,
  ) as ArrayBuffer;
  const done: WorkerResponse = {
    type: "done",
    zip: buffer,
    zipBytes: zipBytes.byteLength,
    historyFailed,
    historyByteLength,
  };
  self.postMessage(done, { transfer: [buffer] });
}

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  void handleRequest(event.data).catch((err) => {
    const msg: WorkerResponse = {
      type: "error",
      kind: "failed",
      message: err instanceof Error ? err.message : String(err),
    };
    self.postMessage(msg);
  });
};
