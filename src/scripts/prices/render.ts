// Markup and targeted DOM sync for the Prices for Agio page (/precios and /en/prices).
// The full skeleton is rendered once at build time; runtime updates only touch changed elements so focus and
// screen-reader announcements are preserved.
import { $ } from "@/scripts/lib/dom";
import { L, currentLang } from "@/scripts/lib/i18n";
import { pathOf } from "@/config/paths";
import {
  REGIONS,
  RULESETS,
  type Region,
  type Ruleset,
} from "@/scripts/prices/lua";
import type { AccessInfo, WebPriceHouse } from "@/scripts/vault/api";

export type PlayerFaction = "alliance" | "horde";

export interface PricesViewState {
  region: Region;
  ruleset: Ruleset;
  faction: PlayerFaction;
  loading: boolean;
  offline: boolean;
  houses: WebPriceHouse[];
  access: AccessInfo | null;
  signedIn: boolean | null;
  downloading: boolean;
  progress: number;
  progressLabel: string;
  error: string;
  done: boolean;
  historyFailed: boolean;
  retryableFailure: boolean;
}

const REGION_LABELS: Readonly<Record<Region, string>> = {
  us: "US",
  eu: "EU",
  kr: "KR",
  tw: "TW",
};

function rulesetLabel(r: Ruleset): string {
  if (r === "normal") return L("Normal", "Normal");
  if (r === "pvp") return "PvP";
  if (r === "roleplay") return L("Rol", "Roleplay");
  return L("Rol PvP", "Roleplay PvP");
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

function formatAge(iso: string | null): string {
  if (!iso) return L("Sin datos", "No data");
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return L("Sin datos", "No data");
  const mins = Math.max(0, Math.floor((Date.now() - ms) / 60_000));
  if (mins < 60) return L(`Hace ${mins} min`, `${mins} min ago`);
  const hours = Math.floor(mins / 60);
  if (hours < 24) return L(`Hace ${hours} h`, `${hours} h ago`);
  const days = Math.floor(hours / 24);
  return L(`Hace ${days} d`, `${days} d ago`);
}

function formatNext(iso: string | null): string {
  if (!iso) return L("Disponible ahora", "Available now");
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return L("Disponible ahora", "Available now");
  const mins = Math.max(0, Math.ceil((ms - Date.now()) / 60_000));
  if (mins <= 1) return L("En 1 min", "In 1 min");
  if (mins < 60) return L(`En ${mins} min`, `In ${mins} min`);
  const hours = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem
    ? L(`En ${hours} h ${rem} min`, `In ${hours} h ${rem} min`)
    : L(`En ${hours} h`, `In ${hours} h`);
}

export function findSelectedHouses(state: PricesViewState): {
  own: WebPriceHouse | undefined;
  neutral: WebPriceHouse | undefined;
} {
  const own = state.houses.find(
    (h) =>
      h.region === state.region &&
      h.ruleset === state.ruleset &&
      h.faction === state.faction &&
      h.files.prices !== null,
  );
  const neutral = state.houses.find(
    (h) =>
      h.region === state.region &&
      h.ruleset === state.ruleset &&
      h.faction === "neutral" &&
      h.files.prices !== null,
  );
  return { own, neutral };
}

export function pricesHTML(state: PricesViewState): string {
  const lang = currentLang();
  const accountUrl = pathOf("cuenta", lang);

  return `<section class="band tool pr">
  <div class="head">
    <div>
      <h1>${L("Precios para Agio", "Prices for Agio")}</h1>
      <p>${L(
        "Elige tu región, servidor y facción. El ZIP incluye esa casa y la neutral, con 30 días de historial diario.",
        "Pick your region, ruleset and faction. The ZIP holds that house and the neutral one, with 30 days of daily history.",
      )}</p>
    </div>
  </div>

  <div class="pr-stack">
    <div class="box">
      <div class="hbar">
        <div class="seg" role="group" aria-label="${L("Región", "Region")}">
          ${REGIONS.map(
            (r) =>
              `<button type="button" data-pr-region="${r}" aria-pressed="${state.region === r}">${REGION_LABELS[r]}</button>`,
          ).join("")}
        </div>
        <div class="seg" role="group" aria-label="${L("Tipo de servidor", "Ruleset")}">
          ${RULESETS.map(
            (r) =>
              `<button type="button" data-pr-ruleset="${r}" aria-pressed="${state.ruleset === r}">${rulesetLabel(r)}</button>`,
          ).join("")}
        </div>
        <div class="seg" role="group" aria-label="${L("Facción", "Faction")}">
          <button type="button" data-pr-faction="alliance" aria-pressed="${state.faction === "alliance"}">${L("Alianza", "Alliance")}</button>
          <button type="button" data-pr-faction="horde" aria-pressed="${state.faction === "horde"}">${L("Horda", "Horde")}</button>
        </div>
      </div>

      <p class="pr-note-bad" id="pr-offline" role="alert" hidden>${L(
        "El servicio de precios no responde en este momento. Inténtalo más tarde.",
        "The price service is not answering right now. Try again later.",
      )}</p>

      <p class="pr-note-warn" id="pr-no-neutral" hidden>${L(
        "La casa neutral no tiene datos ahora. El ZIP incluirá solo tu facción.",
        "The neutral house has no data right now. The ZIP will hold your faction alone.",
      )}</p>

      <p class="pr-note-warn" id="pr-no-own" hidden>${L(
        "Todavía no hay datos para la casa elegida.",
        "No data is available yet for the selected house.",
      )}</p>

      <div class="pr-meta">
        <div class="pr-stat">
          <span>${L("Antigüedad", "Data age")}</span>
          <strong id="pr-age">${L("Cargando…", "Loading…")}</strong>
        </div>
        <div class="pr-stat">
          <span>${L("Actualizaciones restantes", "Updates left")}</span>
          <strong id="pr-left">—</strong>
        </div>
        <div class="pr-stat">
          <span>${L("Próxima actualización", "Next update")}</span>
          <strong id="pr-next">—</strong>
        </div>
      </div>

      <p class="pr-note-warn" id="pr-limit" hidden>${L(
        "Alcanzaste el límite de descargas. ",
        "You reached the download limit. ",
      )}<a href="${accountUrl}">${L("Inicia sesión en tu cuenta", "Sign in to your account")}</a>${L(" para tener más actualizaciones.", " for more updates.")}</p>

      <p class="pr-note-warn" id="pr-limit-account" hidden>${L(
        "Alcanzaste el límite de descargas. Próxima actualización: ",
        "You reached the download limit. Next update: ",
      )}<span id="pr-limit-next">—</span>.</p>

      <div class="row">
        <button type="button" class="main" id="pr-download" disabled>${L("Descargar ZIP", "Download ZIP")}</button>
        <span class="note" id="pr-hint">${L("Incluye tu casa y la neutral (1 actualización).", "Includes your house and neutral (1 update).")}</span>
      </div>

      <div class="pr-progress" id="pr-progress" hidden>
        <progress id="pr-progress-bar" max="100" value="0"></progress>
        <span class="note" id="pr-progress-text" role="status" aria-live="polite"></span>
      </div>

      <p class="pr-note-bad" id="pr-error" role="alert" hidden></p>

      <p class="pr-note-good" id="pr-done" role="status" hidden>${L(
        "Archivo Agio_WebPrices.zip listo.",
        "Agio_WebPrices.zip is ready.",
      )}</p>

      <div class="pr-history-warn" id="pr-history-warn" role="alert" hidden>
        <p>${L(
          "Los precios se descargaron, pero faltó el historial. Puedes reintentar sin gastar otra actualización.",
          "Prices were downloaded, but the history failed. You can try again without using another update.",
        )}</p>
        <div class="row">
          <button type="button" id="pr-retry">${L("Reintentar", "Try again")}</button>
        </div>
      </div>
    </div>

    <div class="box">
      <h2>${L("Cómo instalar los precios", "How to install the prices")}</h2>
      <ol class="pr-steps">
        <li>${L(
          "Extrae la carpeta del ZIP en <code>Interface/AddOns</code>.",
          "Extract the folder from the ZIP into <code>Interface/AddOns</code>.",
        )}</li>
        <li>${L(
          "La primera vez, <strong>reinicia el juego</strong> por completo.",
          "The first time, <strong>restart the game</strong> completely.",
        )}</li>
        <li>${L(
          "Después, solo escribe <code>/reload</code>.",
          "Later, just type <code>/reload</code>.",
        )}</li>
      </ol>
      <p class="note">${L(
        "Si prefieres que los precios se actualicen solos sin descargar archivos, usa Agio Sync.",
        "If you prefer automatic price updates without downloading files, use Agio Sync.",
      )}</p>
    </div>
  </div>
</section>`;
}

/** Updates only the changed DOM nodes on the Prices page without touching focus or replacing #view. */
export function syncPricesDom(state: PricesViewState): void {
  const { own, neutral } = findSelectedHouses(state);
  const hasOwn = Boolean(own);
  const hasNeutral = Boolean(neutral);
  const limitReached =
    state.access !== null && state.access.fetches_left <= 0;
  const canDownload =
    !state.loading &&
    !state.offline &&
    !state.downloading &&
    hasOwn &&
    (!limitReached || state.retryableFailure);

  for (const btn of document.querySelectorAll<HTMLButtonElement>("[data-pr-region]")) {
    btn.setAttribute("aria-pressed", String(btn.dataset.prRegion === state.region));
  }
  for (const btn of document.querySelectorAll<HTMLButtonElement>("[data-pr-ruleset]")) {
    btn.setAttribute("aria-pressed", String(btn.dataset.prRuleset === state.ruleset));
  }
  for (const btn of document.querySelectorAll<HTMLButtonElement>("[data-pr-faction]")) {
    btn.setAttribute("aria-pressed", String(btn.dataset.prFaction === state.faction));
  }

  const offlineEl = $<HTMLElement>("#pr-offline");
  if (offlineEl) offlineEl.hidden = !state.offline;

  const noNeutralEl = $<HTMLElement>("#pr-no-neutral");
  if (noNeutralEl)
    noNeutralEl.hidden = state.loading || state.offline || !hasOwn || hasNeutral;

  const noOwnEl = $<HTMLElement>("#pr-no-own");
  if (noOwnEl) noOwnEl.hidden = state.loading || state.offline || hasOwn;

  const ageEl = $<HTMLElement>("#pr-age");
  if (ageEl) {
    ageEl.textContent = state.loading
      ? L("Cargando…", "Loading…")
      : formatAge(own?.updated_at ?? null);
  }

  const leftEl = $<HTMLElement>("#pr-left");
  if (leftEl) {
    leftEl.textContent =
      state.loading || !state.access
        ? "—"
        : `${state.access.fetches_left} / ${state.access.fetches_limit}`;
  }

  const nextEl = $<HTMLElement>("#pr-next");
  if (nextEl) {
    nextEl.textContent =
      state.loading || !state.access
        ? "—"
        : formatNext(state.access.next_fetch_at);
  }

  const limitEl = $<HTMLElement>("#pr-limit");
  const limitAcctEl = $<HTMLElement>("#pr-limit-account");
  const limitNextEl = $<HTMLElement>("#pr-limit-next");
  const showLimit = !state.loading && !state.offline && limitReached;
  if (limitEl) limitEl.hidden = !showLimit || state.signedIn === true;
  if (limitAcctEl) limitAcctEl.hidden = !showLimit || state.signedIn !== true;
  if (limitNextEl) {
    limitNextEl.textContent = state.access
      ? formatNext(state.access.next_fetch_at)
      : "—";
  }

  const dlBtn = $<HTMLButtonElement>("#pr-download");
  if (dlBtn) {
    dlBtn.disabled = !canDownload;
    dlBtn.textContent = state.downloading
      ? L("Preparando ZIP…", "Building ZIP…")
      : state.retryableFailure
        ? L("Reintentar descarga", "Retry download")
        : L("Descargar ZIP", "Download ZIP");
  }

  const hintEl = $<HTMLElement>("#pr-hint");
  if (hintEl) {
    hintEl.hidden = state.loading || state.offline || !hasOwn;
    hintEl.textContent = hasNeutral
      ? L(
          "Incluye tu casa y la neutral (1 actualización).",
          "Includes your house and neutral (1 update).",
        )
      : L(
          "Solo tu facción (1 actualización).",
          "Your faction only (1 update).",
        );
  }

  const progressBox = $<HTMLElement>("#pr-progress");
  if (progressBox) progressBox.hidden = !state.downloading;
  const bar = $<HTMLProgressElement>("#pr-progress-bar");
  if (bar) bar.value = state.progress;
  const pText = $<HTMLElement>("#pr-progress-text");
  if (pText) {
    pText.textContent = state.downloading
      ? `${state.progressLabel} (${state.progress}%)`
      : "";
  }

  const errEl = $<HTMLElement>("#pr-error");
  if (errEl) {
    errEl.hidden = !state.error;
    errEl.textContent = state.error;
  }

  const doneEl = $<HTMLElement>("#pr-done");
  if (doneEl) doneEl.hidden = !state.done || state.historyFailed;

  const histWarn = $<HTMLElement>("#pr-history-warn");
  if (histWarn) histWarn.hidden = !state.historyFailed;
}

export function initialPricesState(): PricesViewState {
  return {
    region: "us",
    ruleset: "normal",
    faction: "horde",
    loading: true,
    offline: false,
    houses: [],
    access: null,
    signedIn: null,
    downloading: false,
    progress: 0,
    progressLabel: "",
    error: "",
    done: false,
    historyFailed: false,
    retryableFailure: false,
  };
}
