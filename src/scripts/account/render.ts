// Markup and targeted DOM sync for the Account page (/cuenta and /en/account).
// Uses stable containers so runtime updates never replace #view or drop focus on active controls.
import { $, esc } from "@/scripts/lib/dom";
import { L, baseLang, currentLang, currentTag } from "@/scripts/lib/i18n";
import { pathOf } from "@/config/paths";
import {
  authStartUrl,
  type AccountState,
  type SignInErrorCode,
} from "@/scripts/vault/api";

export interface AccountViewState {
  loading: boolean;
  offline: boolean;
  account: AccountState | null;
  signInOk: boolean;
  errorCode: SignInErrorCode | null;
  errorRef: string;
  linkCode: string;
  linkStatus:
    | "idle"
    | "confirming"
    | "linked"
    | "expired"
    | "max_devices"
    | "error";
  confirmDelete: boolean;
  appealMessage: string;
  appealContact: string;
  appealStatus: "idle" | "sending" | "sent" | "error";
  notice: string;
}

const DISCORD_MARK =
  '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.317 4.37a19.79 19.79 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128c.126-.094.252-.192.372-.291a.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"/></svg>';

const GOOGLE_MARK =
  '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>';

function errorText(code: SignInErrorCode): string {
  switch (code) {
    case "cancelled":
      return L(
        "Cancelaste el inicio de sesión. Puedes intentarlo cuando quieras.",
        "You cancelled sign in. You can try again whenever you want.",
      );
    case "provider_error":
      return L(
        "El proveedor no pudo completar el inicio de sesión. Inténtalo de nuevo.",
        "The provider could not complete sign in. Please try again.",
      );
    case "expired":
      return L(
        "La solicitud de inicio de sesión expiró. Inténtalo de nuevo.",
        "The sign-in request expired. Please try again.",
      );
    case "home_limit":
      return L(
        "Se alcanzó el límite de cuentas por conexión.",
        "This connection reached the limit of accounts per connection.",
      );
    case "unavailable":
      return L(
        "El inicio de sesión no está disponible en este momento.",
        "Sign in is unavailable right now.",
      );
    case "blocked":
      return L(
        "No se pudo completar el inicio de sesión para esta solicitud.",
        "Sign in could not be completed for this request.",
      );
  }
}

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "—";
  return d.toLocaleDateString(currentLang() === "en" ? "en-US" : currentTag(), {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function accountHTML(_state: AccountViewState): string {
  const lang = currentLang();
  const returnPath = pathOf("cuenta", baseLang());
  const discordUrl = authStartUrl("discord", returnPath, baseLang());
  const googleUrl = authStartUrl("google", returnPath, baseLang());
  const privacyUrl = pathOf("privacidad", lang);

  return `<section class="band tool ac">
  <div class="head">
    <div>
      <h1>${L("Cuenta", "Account")}</h1>
      <p>${L(
        "Inicia sesión solo con Discord o Google para más actualizaciones y vincular Agio Sync. No guardamos correo, nombre ni contraseña.",
        "Sign in with Discord or Google only for more updates and to link Agio Sync. We do not store your email, name or password.",
      )} <a href="${privacyUrl}">${L("Privacidad", "Privacy")}</a></p>
    </div>
  </div>

  <div class="ac-stack">
    <div class="ac-alert ac-alert-good" id="ac-signin-ok" role="status" hidden>${L("Sesión iniciada.", "Signed in.")}</div>
    <div class="ac-alert ac-alert-good" id="ac-notice" role="status" hidden></div>

    <div class="ac-alert" id="ac-error" role="alert" hidden>
      <strong id="ac-error-text"></strong>
      <span id="ac-error-ref-wrap" hidden>${L("Referencia", "Reference")}: <code id="ac-error-ref"></code></span>
    </div>

    <div class="box" id="ac-appeal" hidden>
      <h3>${L("Enviar reporte", "Send a report")}</h3>
      <p class="note">${L(
        "Si crees que es un error, envíanos un mensaje breve con tu referencia.",
        "If you think this is a mistake, send us a short message with your reference.",
      )}</p>
      <p class="ac-alert ac-alert-good" id="ac-appeal-sent" role="status" hidden>${L(
        "Reporte recibido. Lo revisaremos pronto.",
        "Report received. We will review it soon.",
      )}</p>
      <form class="ac-form" id="ac-appeal-form">
        <label>${L("Mensaje (máx. 1000 caracteres)", "Message (max 1000 characters)")}
          <textarea id="ac-appeal-msg" maxlength="1000" required></textarea>
        </label>
        <label>${L("Contacto opcional (máx. 100 caracteres)", "Optional contact (max 100 characters)")}
          <input id="ac-appeal-contact" type="text" maxlength="100" />
        </label>
        <div class="row">
          <button type="submit" class="main" id="ac-appeal-submit">${L("Enviar reporte", "Send report")}</button>
        </div>
        <p class="ac-alert" id="ac-appeal-err" role="alert" hidden>${L(
          "No se pudo enviar el reporte. Inténtalo más tarde.",
          "Could not send the report. Try again later.",
        )}</p>
      </form>
    </div>

    <div class="box" id="ac-link" hidden>
      <h2>${L("¿Conectar esta PC?", "Connect this PC?")}</h2>
      <p id="ac-link-desc">${L(
        "Compara este código con el que muestra Agio Sync antes de confirmar.",
        "Compare this code with the one shown in Agio Sync before confirming.",
      )}</p>
      <div class="ac-code" id="ac-link-code"></div>
      <div class="row" id="ac-link-actions" hidden>
        <button type="button" class="main" id="ac-link-confirm">${L("Conectar esta PC", "Connect this PC")}</button>
      </div>
      <p class="note" id="ac-link-signin" hidden>${L(
        "Inicia sesión abajo para vincular esta PC a tu cuenta.",
        "Sign in below to link this PC to your account.",
      )}</p>
      <p class="ac-alert ac-alert-good" id="ac-link-ok" role="status" hidden>${L(
        "Esta PC quedó vinculada a tu cuenta.",
        "This PC is now linked to your account.",
      )}</p>
      <p class="ac-alert" id="ac-link-err" role="alert" hidden></p>
    </div>

    <div class="ac-alert" id="ac-offline" role="alert" hidden>${L(
      "El servicio de cuentas no responde en este momento. Inténtalo más tarde.",
      "The account service is not answering right now. Try again later.",
    )}</div>

    <div class="box" id="ac-loading">
      <p>${L("Cargando…", "Loading…")}</p>
    </div>

    <div class="box" id="ac-signed-in" hidden>
      <h2>${L("Sesión activa", "Active session")}</h2>
      <p id="ac-session-meta"></p>
      <p id="ac-session-access"></p>

      <h3 id="ac-devices-title">${L("PCs vinculadas", "Linked PCs")}</h3>
      <p class="note" id="ac-devices-empty" hidden>${L("No hay PCs vinculadas todavía.", "No linked PCs yet.")}</p>
      <ul class="ac-devices" id="ac-devices"></ul>

      <div class="row">
        <button type="button" id="ac-signout">${L("Cerrar sesión", "Sign out")}</button>
        <button type="button" class="ac-danger" id="ac-delete-open">${L("Eliminar cuenta", "Delete account")}</button>
      </div>

      <div class="ac-confirm" id="ac-delete-confirm-box" role="alertdialog" aria-label="${L("Confirmar eliminación", "Confirm deletion")}" hidden>
        <p>${L(
          "Se cerrará tu sesión y se desvincularán tus PCs. ¿Eliminar tu cuenta?",
          "Your session will close and your PCs will be unlinked. Delete your account?",
        )}</p>
        <div class="row">
          <button type="button" class="ac-danger" id="ac-delete-confirm">${L("Sí, eliminar", "Yes, delete")}</button>
          <button type="button" class="quiet" id="ac-delete-cancel">${L("Cancelar", "Cancel")}</button>
        </div>
      </div>
    </div>

    <div class="box" id="ac-signed-out" hidden>
      <h2>${L("Iniciar sesión", "Sign in")}</h2>
      <div class="ac-auth-buttons">
        <a class="btn ac-btn-discord" id="ac-discord-link" href="${esc(discordUrl)}">${DISCORD_MARK}<span>${L("Continuar con Discord", "Continue with Discord")}</span></a>
        <a class="btn ac-btn-google" id="ac-google-link" href="${esc(googleUrl)}">${GOOGLE_MARK}<span>${L("Continuar con Google", "Continue with Google")}</span></a>
      </div>
      <p class="note">${L(
        "Hay un límite de cuentas por conexión.",
        "There is a limit of accounts per connection.",
      )}</p>
    </div>

    <div class="box">
      <h2>${L("Límites de actualización", "Update limits")}</h2>
      <table class="ac-limits">
        <thead>
          <tr>
            <th>${L("Estado", "Status")}</th>
            <th>${L("Web", "Website")}</th>
            <th>Agio Sync</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>${L("Sin cuenta", "No account")}</td>
            <td>${L("2 por día", "2 per day")}</td>
            <td>${L("2 por día", "2 per day")}</td>
          </tr>
          <tr>
            <td>${L("Con cuenta", "Signed in")}</td>
            <td>${L("1 por hora", "1 per hour")}</td>
            <td>${L("2 por hora", "2 per hour")}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</section>`;
}

/** Updates only changed DOM elements on the Account page without replacing #view. */
export function syncAccountDom(state: AccountViewState): void {
  const returnPath =
    pathOf("cuenta", baseLang()) +
    (state.linkCode ? `?link=${encodeURIComponent(state.linkCode)}` : "");

  const discordA = $<HTMLAnchorElement>("#ac-discord-link");
  if (discordA) discordA.href = authStartUrl("discord", returnPath, baseLang());
  const googleA = $<HTMLAnchorElement>("#ac-google-link");
  if (googleA) googleA.href = authStartUrl("google", returnPath, baseLang());

  const okEl = $<HTMLElement>("#ac-signin-ok");
  if (okEl) okEl.hidden = !state.signInOk;

  const noticeEl = $<HTMLElement>("#ac-notice");
  if (noticeEl) {
    noticeEl.hidden = !state.notice;
    noticeEl.textContent = state.notice;
  }

  const errBox = $<HTMLElement>("#ac-error");
  if (errBox) {
    errBox.hidden = !state.errorCode;
    errBox.classList.toggle("ac-alert-warn", state.errorCode === "home_limit");
    const errTxt = $<HTMLElement>("#ac-error-text");
    if (errTxt) errTxt.textContent = state.errorCode ? errorText(state.errorCode) : "";
    const refWrap = $<HTMLElement>("#ac-error-ref-wrap");
    if (refWrap) refWrap.hidden = !state.errorRef;
    const refEl = $<HTMLElement>("#ac-error-ref");
    if (refEl) refEl.textContent = state.errorRef;
  }

  const appealBox = $<HTMLElement>("#ac-appeal");
  if (appealBox) {
    appealBox.hidden = state.errorCode !== "home_limit";
    const sentEl = $<HTMLElement>("#ac-appeal-sent");
    if (sentEl) sentEl.hidden = state.appealStatus !== "sent";
    const formEl = $<HTMLFormElement>("#ac-appeal-form");
    if (formEl) formEl.hidden = state.appealStatus === "sent";
    const subBtn = $<HTMLButtonElement>("#ac-appeal-submit");
    if (subBtn) {
      subBtn.disabled = state.appealStatus === "sending";
      subBtn.textContent =
        state.appealStatus === "sending"
          ? L("Enviando…", "Sending…")
          : L("Enviar reporte", "Send report");
    }
    const errEl = $<HTMLElement>("#ac-appeal-err");
    if (errEl) errEl.hidden = state.appealStatus !== "error";
  }

  const linkBox = $<HTMLElement>("#ac-link");
  if (linkBox) {
    linkBox.hidden = !state.linkCode;
    const signedIn = state.account?.signed_in === true;
    const done =
      state.linkStatus === "linked" ||
      state.linkStatus === "expired" ||
      state.linkStatus === "max_devices";
    const codeEl = $<HTMLElement>("#ac-link-code");
    if (codeEl) {
      codeEl.textContent = state.linkCode;
      codeEl.hidden = done;
    }
    const descEl = $<HTMLElement>("#ac-link-desc");
    if (descEl) descEl.hidden = done;
    const actEl = $<HTMLElement>("#ac-link-actions");
    if (actEl) actEl.hidden = done || !signedIn;
    const confirmBtn = $<HTMLButtonElement>("#ac-link-confirm");
    if (confirmBtn) {
      confirmBtn.disabled = state.linkStatus === "confirming";
      confirmBtn.textContent =
        state.linkStatus === "confirming"
          ? L("Conectando…", "Connecting…")
          : L("Conectar esta PC", "Connect this PC");
    }
    const signInHint = $<HTMLElement>("#ac-link-signin");
    if (signInHint) signInHint.hidden = done || signedIn || state.loading;
    const okLink = $<HTMLElement>("#ac-link-ok");
    if (okLink) okLink.hidden = state.linkStatus !== "linked";
    const errLink = $<HTMLElement>("#ac-link-err");
    if (errLink) {
      let msg = "";
      if (state.linkStatus === "expired") {
        msg = L(
          "El código expiró. Genera uno nuevo en Agio Sync.",
          "The code expired. Generate a new one in Agio Sync.",
        );
      } else if (state.linkStatus === "max_devices") {
        msg = L(
          "Alcanzaste el máximo de PCs vinculadas. Quita una antes de agregar otra.",
          "You reached the maximum linked PCs. Remove one before adding another.",
        );
      } else if (state.linkStatus === "error") {
        msg = L(
          "No se pudo conectar la PC. Inténtalo de nuevo.",
          "Could not connect the PC. Please try again.",
        );
      }
      errLink.hidden = !msg;
      errLink.textContent = msg;
    }
  }

  const offlineEl = $<HTMLElement>("#ac-offline");
  if (offlineEl) offlineEl.hidden = !state.offline;

  const loadingEl = $<HTMLElement>("#ac-loading");
  if (loadingEl) loadingEl.hidden = !state.loading;

  const signedInBox = $<HTMLElement>("#ac-signed-in");
  const signedOutBox = $<HTMLElement>("#ac-signed-out");
  const signedIn = !state.loading && !state.offline && state.account?.signed_in === true;

  if (signedInBox) signedInBox.hidden = !signedIn;
  if (signedOutBox) signedOutBox.hidden = state.loading || state.offline || signedIn;

  if (signedIn && state.account?.signed_in) {
    const metaEl = $<HTMLElement>("#ac-session-meta");
    if (metaEl) {
      const prov = state.account.provider === "discord" ? "Discord" : "Google";
      metaEl.textContent = `${L("Proveedor", "Provider")}: ${prov} · ${L("Creada", "Created")}: ${formatDate(state.account.created_at)}`;
    }
    const accessEl = $<HTMLElement>("#ac-session-access");
    if (accessEl) {
      accessEl.textContent = `${L("Actualizaciones restantes", "Updates left")}: ${state.account.access.fetches_left} / ${state.account.access.fetches_limit}`;
    }
    const devTitle = $<HTMLElement>("#ac-devices-title");
    if (devTitle) {
      devTitle.textContent = `${L("PCs vinculadas", "Linked PCs")} (${state.account.devices.length} / ${state.account.max_devices})`;
    }
    const devEmpty = $<HTMLElement>("#ac-devices-empty");
    if (devEmpty) devEmpty.hidden = state.account.devices.length > 0;

    const devList = $<HTMLUListElement>("#ac-devices");
    if (devList) {
      devList.hidden = state.account.devices.length === 0;
      const html = state.account.devices
        .map(
          (d) => `<li class="ac-device">
            <div class="ac-device-info">
              <strong>${esc(d.label || "PC")}</strong>
              <span>${L("Última conexión", "Last seen")}: ${formatDate(d.last_seen_at)}</span>
            </div>
            <button type="button" class="quiet" data-ac-remove="${esc(d.id)}">${L("Quitar", "Remove")}</button>
          </li>`,
        )
        .join("");
      if (devList.innerHTML !== html) devList.innerHTML = html;
    }

    const confirmBox = $<HTMLElement>("#ac-delete-confirm-box");
    if (confirmBox) confirmBox.hidden = !state.confirmDelete;
  }
}

export function initialAccountState(): AccountViewState {
  return {
    loading: true,
    offline: false,
    account: null,
    signInOk: false,
    errorCode: null,
    errorRef: "",
    linkCode: "",
    linkStatus: "idle",
    confirmDelete: false,
    appealMessage: "",
    appealContact: "",
    appealStatus: "idle",
    notice: "",
  };
}
