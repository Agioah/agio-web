// Web Worker that fetches, streams, parses JSON, renders Lua, and builds Agio_WebPrices.zip off the main thread.
// Uses a 30-second stall timeout (resets on every received chunk) rather than a fixed total timeout.
import {
  parseHistoryBundle,
  parsePricebook,
  parsePricebookLua,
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

export type WorkerErrorKind =
  | "offline"
  | "limit_reached"
  | "refused"
  | "bad_data"
  | "memory"
  | "unknown";

export type WorkerErrorPhase = "prices" | "history" | "zip" | "worker";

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
      kind: WorkerErrorKind;
      phase?: WorkerErrorPhase;
      status?: number;
      access?: AccessInfo;
      message?: string;
    };

const encoder = new TextEncoder();

function classifyError(err: unknown): "memory" | "bad_data" | "unknown" {
  const msg = err instanceof Error ? err.message : String(err);
  if (
    err instanceof RangeError ||
    /out of memory|allocation|invalid string length|array buffer|memory/i.test(
      msg,
    )
  ) {
    return "memory";
  }
  if (err instanceof SyntaxError) {
    return "bad_data";
  }
  return "unknown";
}

function logWorkerError(
  kind: WorkerErrorKind,
  phase: WorkerErrorPhase,
  status?: number,
): void {
  const payload: Record<string, string | number> = {
    event: "web_price_zip_error",
    kind,
    phase,
  };
  if (status !== undefined) payload.status = status;
  console.error(JSON.stringify(payload));
}

type FetchBytesResult =
  | { ok: true; text: string; bytes: number }
  | {
      ok: false;
      kind: Exclude<WorkerErrorKind, "unknown">;
      status?: number;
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
        status: 429,
        access: body.access as AccessInfo | undefined,
      };
    }
    if (res.status >= 500) {
      return { ok: false, kind: "offline", status: res.status };
    }
    if (!res.ok) {
      return { ok: false, kind: "refused", status: res.status };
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
  } catch (err) {
    if (classifyError(err) === "memory") {
      return { ok: false, kind: "memory" };
    }
    return { ok: false, kind: "offline" };
  } finally {
    clearTimeout(stallTimer);
  }
}

async function handleRequest(req: WorkerRequest): Promise<void> {
  const post = (m: WorkerResponse) => self.postMessage(m);
  const { houses, downloadBaseUrl, mockMode } = req;

  if (!houses.length) {
    logWorkerError("bad_data", "prices");
    post({
      type: "error",
      kind: "bad_data",
      phase: "prices",
      message: "no_houses",
    });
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
        logWorkerError("offline", "prices");
        post({ type: "error", kind: "offline", phase: "prices" });
        return;
      }
      if (mockMode === "limit_reached") {
        logWorkerError("limit_reached", "prices", 429);
        post({
          type: "error",
          kind: "limit_reached",
          phase: "prices",
          status: 429,
        });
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
        logWorkerError(pRes.kind, "prices", pRes.status);
        post({
          type: "error",
          kind: pRes.kind,
          phase: "prices",
          status: pRes.status,
          access: pRes.access,
        });
        return;
      }
      try {
        pricebook = h.pricesFile.name.endsWith(".lua")
          ? parsePricebookLua(pRes.text)
          : parsePricebook(JSON.parse(pRes.text));
      } catch (err) {
        const classified = classifyError(err);
        const kind: WorkerErrorKind =
          classified === "memory" ? "memory" : "bad_data";
        logWorkerError(kind, "prices");
        post({
          type: "error",
          kind,
          phase: "prices",
          message: "invalid_pricebook",
        });
        return;
      } finally {
        pRes.text = "";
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
            logWorkerError("limit_reached", "history", 429);
            post({
              type: "error",
              kind: "limit_reached",
              phase: "history",
              status: 429,
              access: hRes.access,
            });
            return;
          }
          logWorkerError(hRes.kind, "history", hRes.status);
          historyFailed = true;
        } else {
          historyByteLength += hRes.bytes;
          try {
            historyBundle = parseHistoryBundle(JSON.parse(hRes.text));
          } catch (err) {
            const classified = classifyError(err);
            logWorkerError(
              classified === "memory" ? "memory" : "bad_data",
              "history",
            );
            historyFailed = true;
          } finally {
            hRes.text = "";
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

  let zipBytes: Uint8Array;
  try {
    zipBytes = await buildCompressedZip(entries);
  } catch (err) {
    const kind = classifyError(err);
    logWorkerError(kind, "zip");
    post({ type: "error", kind, phase: "zip" });
    return;
  }

  const buffer = (
    zipBytes.byteOffset === 0 && zipBytes.byteLength === zipBytes.buffer.byteLength
      ? zipBytes.buffer
      : zipBytes.buffer.slice(
          zipBytes.byteOffset,
          zipBytes.byteOffset + zipBytes.byteLength,
        )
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
    const kind = classifyError(err);
    logWorkerError(kind, "worker");
    const msg: WorkerResponse = {
      type: "error",
      kind,
      phase: "worker",
      message: err instanceof Error ? err.message : String(err),
    };
    self.postMessage(msg);
  });
};
