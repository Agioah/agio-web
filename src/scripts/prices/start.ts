// Entry script for the Prices for Agio page (/precios and /en/prices).
// Downloads, JSON parsing, Lua rendering, and ZIP compression all run inside the Web Worker.
import {
  alignLanguage,
  chooseLanguage,
  syncLanguageList,
} from "@/scripts/app/language";
import { L } from "@/scripts/lib/i18n";
import {
  currentMockMode,
  getAccount,
  getWebPrices,
  notifyMockDownloadDone,
  webDownloadBaseUrl,
} from "@/scripts/vault/api";
import type { Region, Ruleset } from "./lua";
import {
  findSelectedHouses,
  formatBytes,
  initialPricesState,
  syncPricesDom,
  type PlayerFaction,
} from "./render";
import type {
  WorkerHouseTask,
  WorkerRequest,
  WorkerResponse,
} from "./price-worker";

const state = initialPricesState();
const RETRY_KEY = "agio_price_retry";
const RETRY_WINDOW_MS = 15 * 60 * 1000;

interface RetryMarker {
  region: Region;
  ruleset: Ruleset;
  faction: PlayerFaction;
  expiresAt: number;
}

function readRetryMarker(): RetryMarker | null {
  try {
    const raw = sessionStorage.getItem(RETRY_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<RetryMarker>;
    if (
      typeof parsed.expiresAt !== "number" ||
      parsed.expiresAt <= Date.now() ||
      !parsed.region ||
      !parsed.ruleset ||
      !parsed.faction
    ) {
      sessionStorage.removeItem(RETRY_KEY);
      return null;
    }
    return parsed as RetryMarker;
  } catch {
    return null;
  }
}

function saveRetryMarker(): void {
  try {
    const marker: RetryMarker = {
      region: state.region,
      ruleset: state.ruleset,
      faction: state.faction,
      expiresAt: Date.now() + RETRY_WINDOW_MS,
    };
    sessionStorage.setItem(RETRY_KEY, JSON.stringify(marker));
  } catch {
    // sessionStorage unavailable (private browsing quota/disabled).
  }
}

function clearRetryMarker(): void {
  try {
    sessionStorage.removeItem(RETRY_KEY);
  } catch {
    // sessionStorage unavailable.
  }
}

function matchesRetryMarker(): boolean {
  const m = readRetryMarker();
  return (
    m !== null &&
    m.region === state.region &&
    m.ruleset === state.ruleset &&
    m.faction === state.faction
  );
}

function saveBlob(bytes: ArrayBuffer, filename: string): void {
  const blob = new Blob([bytes], { type: "application/zip" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

async function refreshAccess(): Promise<void> {
  const acctRes = await getAccount();
  if (acctRes.ok) {
    state.access = acctRes.data.access;
    state.signedIn = acctRes.data.signed_in;
    syncPricesDom(state);
  }
}

function runDownload(): void {
  const { own, neutral } = findSelectedHouses(state);
  if (!own?.files.prices) return;

  const tasks: WorkerHouseTask[] = [
    {
      region: own.region,
      ruleset: own.ruleset,
      faction: own.faction,
      pricesFile: own.files.prices,
      historyFile: own.files.history,
    },
  ];
  if (neutral?.files.prices) {
    tasks.push({
      region: neutral.region,
      ruleset: neutral.ruleset,
      faction: neutral.faction,
      pricesFile: neutral.files.prices,
      historyFile: neutral.files.history,
    });
  }

  state.downloading = true;
  state.done = false;
  state.historyFailed = false;
  state.error = "";
  state.progress = 1;
  state.progressLabel = L("Descargando precios…", "Downloading prices…");
  syncPricesDom(state);

  const worker = new Worker(new URL("./price-worker.ts", import.meta.url), {
    type: "module",
  });

  worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
    const msg = event.data;
    if (msg.type === "progress") {
      state.progress = msg.percent;
      if (msg.phase === "download") {
        state.progressLabel = L(
          `Descargando ${formatBytes(msg.loadedBytes)} / ${formatBytes(msg.totalBytes)}`,
          `Downloading ${formatBytes(msg.loadedBytes)} / ${formatBytes(msg.totalBytes)}`,
        );
      } else if (msg.phase === "build") {
        state.progressLabel = L(
          "Generando archivos Lua…",
          "Building Lua files…",
        );
      } else {
        state.progressLabel = L("Empaquetando ZIP…", "Packing ZIP…");
      }
      syncPricesDom(state);
      return;
    }

    worker.terminate();
    state.downloading = false;

    if (msg.type === "error") {
      if (msg.access) state.access = msg.access;
      state.retryableFailure = msg.kind !== "limit_reached";
      if (state.retryableFailure) {
        saveRetryMarker();
      } else {
        clearRetryMarker();
      }
      if (msg.kind === "limit_reached") {
        state.error = L(
          "Alcanzaste el límite de descargas.",
          "You reached the download limit.",
        );
      } else if (msg.kind === "offline") {
        state.error = L(
          "El servicio no responde o la descarga se detuvo.",
          "The service is not answering or the download stalled.",
        );
      } else if (msg.kind === "refused") {
        state.error = L(
          "El servicio rechazó la descarga de los archivos.",
          "The service refused the file download.",
        );
      } else if (msg.kind === "bad_data") {
        state.error = L(
          "Los archivos de precios no tienen el formato esperado.",
          "The price files are not in the expected format.",
        );
      } else if (msg.kind === "memory") {
        state.error = L(
          "El navegador no tuvo suficiente memoria para crear el ZIP.",
          "The browser ran out of memory while building the ZIP.",
        );
      } else {
        state.error = L(
          "No se pudo crear el ZIP.",
          "Could not build the ZIP.",
        );
      }
      syncPricesDom(state);
      void refreshAccess();
      return;
    }

    saveBlob(msg.zip, "Agio_WebPrices.zip");
    state.done = true;
    state.historyFailed = msg.historyFailed;
    state.retryableFailure = false;
    clearRetryMarker();
    state.progress = 100;
    // Expose last ZIP stats for dev benchmarks only.
    if (import.meta.env.DEV) {
      (window as unknown as Record<string, unknown>).__agioLastZip = {
        zipBytes: msg.zipBytes,
        historyFailed: msg.historyFailed,
        historyByteLength: msg.historyByteLength,
      };
    }
    syncPricesDom(state);
    void notifyMockDownloadDone().then(refreshAccess);
  };

  worker.onerror = () => {
    worker.terminate();
    state.downloading = false;
    state.retryableFailure = true;
    saveRetryMarker();
    console.error(
      JSON.stringify({
        event: "web_price_zip_error",
        kind: "unknown",
        phase: "worker",
      }),
    );
    state.error = L("No se pudo crear el ZIP.", "Could not build the ZIP.");
    syncPricesDom(state);
  };

  const payload: WorkerRequest = {
    downloadBaseUrl: webDownloadBaseUrl(),
    houses: tasks,
    mockMode: import.meta.env.DEV ? currentMockMode() : null,
  };
  worker.postMessage(payload);
}

async function loadData(): Promise<void> {
  state.loading = true;
  state.offline = false;
  syncPricesDom(state);
  const [pricesRes, acctRes] = await Promise.all([
    getWebPrices(),
    getAccount(),
  ]);
  state.loading = false;
  if (!pricesRes.ok || !acctRes.ok) {
    state.offline = true;
    syncPricesDom(state);
    return;
  }
  state.houses = pricesRes.data.houses;
  state.access = acctRes.data.access;
  state.signedIn = acctRes.data.signed_in;
  const marker = readRetryMarker();
  if (marker && state.access.fetches_left <= 0) {
    state.region = marker.region;
    state.ruleset = marker.ruleset;
    state.faction = marker.faction;
    state.retryableFailure = true;
  } else if (state.access.fetches_left > 0) {
    clearRetryMarker();
    state.retryableFailure = false;
  }
  syncPricesDom(state);
}

function onClick(e: Event): void {
  const btn = e.target instanceof Element ? e.target.closest("button") : null;
  if (!btn) return;
  if (btn.dataset.prRegion) {
    state.region = btn.dataset.prRegion as Region;
    state.done = false;
    state.historyFailed = false;
    state.retryableFailure = matchesRetryMarker();
    state.error = "";
    syncPricesDom(state);
    return;
  }
  if (btn.dataset.prRuleset) {
    state.ruleset = btn.dataset.prRuleset as Ruleset;
    state.done = false;
    state.historyFailed = false;
    state.retryableFailure = matchesRetryMarker();
    state.error = "";
    syncPricesDom(state);
    return;
  }
  if (btn.dataset.prFaction) {
    state.faction = btn.dataset.prFaction as PlayerFaction;
    state.done = false;
    state.historyFailed = false;
    state.retryableFailure = matchesRetryMarker();
    state.error = "";
    syncPricesDom(state);
    return;
  }
  if ((btn.id === "pr-download" || btn.id === "pr-retry") && !state.downloading) {
    runDownload();
  }
}

export function start(): void {
  if (alignLanguage("precios")) return;
  syncLanguageList();
  document.addEventListener("click", onClick);
  document.addEventListener("change", (e) => {
    if (e.target instanceof HTMLSelectElement && e.target.id === "lang")
      void chooseLanguage(e.target.value, "precios", () => syncPricesDom(state));
  });
  void loadData();
}
