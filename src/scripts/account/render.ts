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
import { DISCORD_MARK, GOOGLE_MARK } from "./marks";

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
    | "different_network"
    | "linked"
    | "expired"
    | "max_devices"
    | "other_account"
    | "error";
  /** The Vault asked for a new sign in before a link or a delete. */
  reauth: boolean;
  /** The Vault answered 429: too many requests in a row. */
  limited: boolean;
  confirmDelete: boolean;
  appealMessage: string;
  appealContact: string;
  appealStatus: "idle" | "sending" | "sent" | "error";
  notice: string;
}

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

    <div class="box" id="ac-reauth" hidden>
      <h3>${L("Por seguridad, vuelve a iniciar sesión", "For safety, sign in again")}</h3>
      <p class="note" id="ac-reauth-note">${L(
        "Inicia sesión otra vez antes de continuar. Después, pulsa de nuevo el botón de la acción: no se hace nada solo.",
        "Sign in again before you continue. Then press the action's button again: nothing is done by itself.",
      )}</p>
      <div class="ac-auth-buttons">
        <a class="btn ac-btn-discord" id="ac-reauth-discord" href="${esc(discordUrl)}">${DISCORD_MARK}<span>${L("Iniciar sesión con Discord", "Sign in with Discord")}</span></a>
        <a class="btn ac-btn-google" id="ac-reauth-google" href="${esc(googleUrl)}">${GOOGLE_MARK}<span>${L("Iniciar sesión con Google", "Sign in with Google")}</span></a>
      </div>
      <div class="row">
        <button type="button" class="quiet" id="ac-reauth-cancel">${L("Cancelar", "Cancel")}</button>
      </div>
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
        "Confirma solo si acabas de pulsar «Iniciar sesión» en Agio Sync, en tu PC, y el código es el mismo.",
        "Confirm only if you just pressed “Sign in” in Agio Sync, on your PC, and the code is the same.",
      )}</p>
      <div class="ac-code" id="ac-link-code"></div>
      <p class="ac-alert ac-alert-warn" id="ac-link-warn">${L(
        "Si alguien te envió este enlace, no lo confirmes.",
        "If somebody sent you this link, do not confirm it.",
      )}</p>
      <p class="ac-alert ac-alert-warn" id="ac-link-diff" role="alert" hidden>${L(
        "Esta PC parece estar en otra red que el navegador donde pediste el código. Vincúlala solo si es tuya.",
        "This PC seems to be on another network than the browser where you asked for the code. Link it only if it is yours.",
      )}</p>
      <div class="row" id="ac-link-actions" hidden>
        <button type="button" class="main" id="ac-link-confirm">${L("Conectar esta PC", "Connect this PC")}</button>
        <button type="button" class="main" id="ac-link-anyway" hidden>${L("Vincular de todas formas", "Link anyway")}</button>
        <button type="button" class="quiet" id="ac-link-cancel">${L("Cancelar", "Cancel")}</button>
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

    <div class="ac-alert" id="ac-limited" role="alert" hidden>${L(
      "Demasiados intentos seguidos. Inténtalo más tarde.",
      "Too many tries in a row. Try again later.",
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
        <button type="button" id="ac-signout-all">${L("Cerrar sesión en todos los navegadores", "Sign out in every browser")}</button>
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

    <div class="box" id="ac-limits">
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

export interface AccountPanels {
  linkPending: boolean;
  showReauth: boolean;
  showLink: boolean;
  showAccount: boolean;
  showSignedOut: boolean;
  showLimits: boolean;
  showSignInOk: boolean;
  showNotice: boolean;
}

/** Resolves which panels on the Account page are visible so only one step shows at a time. */
export function accountPanels(state: AccountViewState): AccountPanels {
  const accountNow = state.account?.signed_in === true ? state.account : null;
  const linkPending =
    state.linkCode !== "" &&
    !["linked", "expired", "max_devices", "other_account"].includes(
      state.linkStatus,
    );
  // Before a link or a delete the visitor signs in again when the Vault asks for it, or when the last sign in is old.
  const reauthNeeded =
    state.reauth ||
    (accountNow?.recent_sign_in === false && (linkPending || state.confirmDelete));
  const ready = !state.loading && !state.offline;
  // While the visitor must sign in again, only the sign in again box shows: no code, no account, no limits.
  const showReauth = ready && accountNow !== null && reauthNeeded;
  // Recent sign-in with a pending link code shows only the link code and Connect button.
  const showLinkOnly =
    ready && accountNow !== null && !showReauth && linkPending;
  // The code does not flash before the account is known (first load), and it stays after a link (the account is set).
  const showLink =
    state.linkCode !== "" &&
    !showReauth &&
    !(state.loading && state.account === null);
  const showAccount =
    ready && accountNow !== null && !showReauth && !showLinkOnly;
  const showSignedOut = ready && accountNow === null;
  const showLimits = !showReauth && !showLinkOnly;
  return {
    linkPending,
    showReauth,
    showLink,
    showAccount,
    showSignedOut,
    showLimits,
    showSignInOk: state.signInOk && !showReauth && !showLinkOnly,
    showNotice: state.notice !== "" && !showReauth && !showLinkOnly,
  };
}

/** Updates only changed DOM elements on the Account page without replacing #view. */
export function syncAccountDom(state: AccountViewState): void {
  const accountNow = state.account?.signed_in === true ? state.account : null;
  const panels = accountPanels(state);
  const returnPath =
    pathOf("cuenta", baseLang()) +
    (state.linkCode ? `?link=${encodeURIComponent(state.linkCode)}` : "");

  const discordA = $<HTMLAnchorElement>("#ac-discord-link");
  if (discordA) discordA.href = authStartUrl("discord", returnPath, baseLang());
  const googleA = $<HTMLAnchorElement>("#ac-google-link");
  if (googleA) googleA.href = authStartUrl("google", returnPath, baseLang());

  const okEl = $<HTMLElement>("#ac-signin-ok");
  if (okEl) okEl.hidden = !panels.showSignInOk;

  const noticeEl = $<HTMLElement>("#ac-notice");
  if (noticeEl) {
    noticeEl.hidden = !panels.showNotice;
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
    linkBox.hidden = !panels.showLink;
    const signedIn = state.account?.signed_in === true;
    const done =
      state.linkStatus === "linked" ||
      state.linkStatus === "expired" ||
      state.linkStatus === "max_devices" ||
      state.linkStatus === "other_account";
    const differentNetwork = state.linkStatus === "different_network";
    const codeEl = $<HTMLElement>("#ac-link-code");
    if (codeEl) {
      codeEl.textContent = state.linkCode;
      codeEl.hidden = done;
    }
    const descEl = $<HTMLElement>("#ac-link-desc");
    if (descEl) descEl.hidden = done;
    const warnEl = $<HTMLElement>("#ac-link-warn");
    if (warnEl) warnEl.hidden = done;
    const diffEl = $<HTMLElement>("#ac-link-diff");
    if (diffEl) diffEl.hidden = !differentNetwork;
    const actEl = $<HTMLElement>("#ac-link-actions");
    if (actEl) actEl.hidden = done;
    const confirmBtn = $<HTMLButtonElement>("#ac-link-confirm");
    if (confirmBtn) {
      confirmBtn.hidden = !signedIn || differentNetwork;
      confirmBtn.disabled = state.linkStatus === "confirming";
      confirmBtn.textContent =
        state.linkStatus === "confirming"
          ? L("Conectando…", "Connecting…")
          : L("Conectar esta PC", "Connect this PC");
    }
    const anyBtn = $<HTMLButtonElement>("#ac-link-anyway");
    if (anyBtn) {
      anyBtn.hidden = !signedIn || !differentNetwork;
      anyBtn.disabled = state.linkStatus === "confirming";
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
      } else if (state.linkStatus === "other_account") {
        msg = L(
          "Esta PC está vinculada a otra cuenta. Desvincúlala primero en Agio Sync.",
          "This PC is linked to another account. Unlink it in Agio Sync first.",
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

  const reauthBox = $<HTMLElement>("#ac-reauth");
  if (reauthBox) {
    reauthBox.hidden = !panels.showReauth;
    const rDiscord = $<HTMLAnchorElement>("#ac-reauth-discord");
    const rGoogle = $<HTMLAnchorElement>("#ac-reauth-google");
    if (rDiscord && rGoogle && accountNow) {
      rDiscord.href = authStartUrl("discord", returnPath, baseLang());
      rGoogle.href = authStartUrl("google", returnPath, baseLang());
      // The provider of the account comes first.
      const first = accountNow.provider === "google" ? rGoogle : rDiscord;
      const group = first.parentElement;
      if (group && group.firstElementChild !== first) group.prepend(first);
    }
    // The note explains which action asks for a fresh sign-in; Cancel stays available in both cases.
    const noteEl = $<HTMLElement>("#ac-reauth-note");
    if (noteEl)
      noteEl.textContent = panels.linkPending
        ? L("Inicia sesión otra vez para conectar esta PC.", "Sign in again to connect this PC.")
        : L(
            "Inicia sesión otra vez antes de continuar. Después, pulsa de nuevo el botón de la acción: no se hace nada solo.",
            "Sign in again before you continue. Then press the action's button again: nothing is done by itself.",
          );
  }

  const limitedEl = $<HTMLElement>("#ac-limited");
  if (limitedEl) limitedEl.hidden = !state.limited;

  const offlineEl = $<HTMLElement>("#ac-offline");
  if (offlineEl) offlineEl.hidden = !state.offline;

  const loadingEl = $<HTMLElement>("#ac-loading");
  if (loadingEl) loadingEl.hidden = !state.loading;

  const signedInBox = $<HTMLElement>("#ac-signed-in");
  const signedOutBox = $<HTMLElement>("#ac-signed-out");
  const signedIn = panels.showAccount;

  if (signedInBox) signedInBox.hidden = !panels.showAccount;
  if (signedOutBox) signedOutBox.hidden = !panels.showSignedOut;

  const limitsBox = $<HTMLElement>("#ac-limits");
  if (limitsBox) limitsBox.hidden = !panels.showLimits;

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
    reauth: false,
    limited: false,
    confirmDelete: false,
    appealMessage: "",
    appealContact: "",
    appealStatus: "idle",
    notice: "",
  };
}
