// Entry script for the Account page (/cuenta and /en/account).
import {
  alignLanguage,
  chooseLanguage,
  keepLanguage,
  syncLanguageList,
} from "@/scripts/app/language";
import { pathOf, langOf } from "@/config/paths";
import { L } from "@/scripts/lib/i18n";
import { markSignedIn } from "@/scripts/header/sign-in";
import {
  confirmLink,
  currentMockMode,
  deleteAccount,
  getAccount,
  removeDevice,
  sendAppeal,
  signOut,
  signOutEverywhere,
  type ApiResult,
  type SignInErrorCode,
} from "@/scripts/vault/api";
import { isLinkCode, isRef } from "@/scripts/vault/shape";
import {
  markLinkCodeExpired,
  markLinkCodeUsed,
  readLinkCodeStatus,
  rememberLinkCode,
} from "./link-memory";
import { initialAccountState, syncAccountDom } from "./render";
import { hasPopover, stayOnAccountPage } from "./stay";

const VALID_ERRORS = new Set<SignInErrorCode>([
  "cancelled",
  "provider_error",
  "expired",
  "home_limit",
  "unavailable",
  "blocked",
]);

/** The development states that show a link code (?mock=...), when the address has none. */
const MOCK_LINK_STATES = new Set([
  "link_pending",
  "link_different",
  "link_reauth",
  "link_expired",
  "link_max_devices",
]);

const state = initialAccountState();

/** Removes ?link= from the address while keeping any other query parameters and hash. */
function stripLinkParam(): void {
  const url = new URL(location.href);
  if (!url.searchParams.has("link")) return;
  url.searchParams.delete("link");
  history.replaceState(history.state, "", url.pathname + url.search + url.hash);
}

function readUrlParams(): void {
  const search = new URLSearchParams(window.location.search);
  const mock = import.meta.env.DEV ? (search.get("mock") ?? "") : "";
  // A code of another shape is ignored: it is neither shown nor sent.
  const link = search.get("link")?.trim() ?? "";
  if (isLinkCode(link)) {
    const remembered = mock ? "pending" : rememberLinkCode(link);
    if (remembered === "used") {
      stripLinkParam();
    } else {
      state.linkCode = link;
      if (remembered === "expired") state.linkStatus = "expired";
    }
  }

  if (import.meta.env.DEV) {
    const mock = search.get("mock") ?? "";
    if (mock.startsWith("err_")) {
      const code = mock.slice(4) as SignInErrorCode;
      if (VALID_ERRORS.has(code)) {
        state.errorCode = code;
        if (code === "home_limit") state.errorRef = "REF-4821";
      }
    }
    if (MOCK_LINK_STATES.has(mock) && !state.linkCode) {
      state.linkCode = "ABCD-2345";
    }
    if (mock === "link_expired") state.linkStatus = "expired";
    if (mock === "link_max_devices") state.linkStatus = "max_devices";
    if (mock === "delete_confirm" || mock === "delete_reauth") {
      state.confirmDelete = true;
    }
  }

  const hash = window.location.hash.replace(/^#/, "");
  if (hash) {
    const hp = new URLSearchParams(hash);
    const signin = hp.get("signin");
    if (signin === "ok") state.signInOk = true;
    if (signin === "error") {
      const code = (hp.get("code") ?? "unavailable") as SignInErrorCode;
      state.errorCode = VALID_ERRORS.has(code) ? code : "unavailable";
      const ref = hp.get("ref") ?? "";
      state.errorRef = isRef(ref) ? ref : "";
    }
  }
}

/** The home page of the visitor's language: where a sign out ends, and where a signed-out visitor goes to sign in. */
const homeAddress = (): string => pathOf("inicio", langOf(location.pathname));

/** Shows a failed request: a rate limit (429) has its own message; any other failure is the offline message. */
function showFailure(res: Extract<ApiResult<unknown>, { ok: false }>): void {
  if (!res.offline && res.status === 429) state.limited = true;
  else state.offline = true;
}

/**
 * Checks the account and shows it. The memory of the sign-in is set to the answer. A signed-out visitor with no reason to stay
 * on this page goes to the home page, where the sign-in panel opens (#signin). The loading state stays until then, so the
 * signed-out screen does not flash. `accountDeleted` is true right after the account was deleted.
 */
async function loadAccount(accountDeleted = false): Promise<void> {
  state.loading = true;
  state.offline = false;
  state.limited = false;
  syncAccountDom(state);
  const res = await getAccount();
  if (!res.ok) {
    state.loading = false;
    showFailure(res);
    syncAccountDom(state);
    return;
  }
  markSignedIn(res.data.signed_in);
  if (
    !res.data.signed_in &&
    !stayOnAccountPage({
      linkCode: state.linkCode,
      signInError: state.errorCode !== null,
      accountDeleted,
      popovers: hasPopover(),
    })
  ) {
    location.replace(`${homeAddress()}#signin`);
    return;
  }
  state.loading = false;
  state.account = res.data;
  syncAccountDom(state);
}

/** Leaves the code: the address loses its ?link= and the page shows no code. The hash stays as it is. */
function cancelLink(): void {
  stripLinkParam();
  state.linkCode = "";
  state.linkStatus = "idle";
  state.reauth = false;
  syncAccountDom(state);
}

/**
 * Asks the Vault to link this PC with the code. The "different network" flag is sent only from the second button, after the
 * Vault said the PC is on another network: the first request never carries it.
 */
async function confirmCode(differentNetworkOk: boolean): Promise<void> {
  if (!state.linkCode || state.linkStatus === "confirming") return;
  const isMock = currentMockMode() !== null;
  if (!isMock && readLinkCodeStatus(state.linkCode) === "expired") {
    state.linkStatus = "expired";
    syncAccountDom(state);
    return;
  }
  state.linkStatus = "confirming";
  state.reauth = false;
  syncAccountDom(state);
  const res = await confirmLink(state.linkCode, differentNetworkOk);
  if (res.ok) {
    if (!isMock) markLinkCodeUsed(state.linkCode);
    stripLinkParam();
    state.signInOk = false;
    state.linkStatus = "linked";
    await loadAccount();
    return;
  }
  state.linkStatus = "idle";
  if (res.offline) state.offline = true;
  else if (res.status === 429) state.limited = true;
  else if (res.status === 403 && res.error === "reauth_required") state.reauth = true;
  else if (res.status === 409 && res.error === "different_network")
    state.linkStatus = "different_network";
  else if (res.error === "link_expired") {
    if (!isMock) markLinkCodeExpired(state.linkCode);
    state.linkStatus = "expired";
  } else if (res.error === "max_devices_reached") state.linkStatus = "max_devices";
  else if (res.error === "linked_to_other_account")
    state.linkStatus = "other_account";
  else state.linkStatus = "error";
  syncAccountDom(state);
}

async function onClick(e: Event): Promise<void> {
  // The sign in comes back to /account (or /es/cuenta): the cookie then brings the visitor to the language of this page.
  if (
    e.target instanceof Element &&
    e.target.closest(
      "#ac-discord-link, #ac-google-link, #ac-reauth-discord, #ac-reauth-google",
    )
  )
    keepLanguage();
  const btn = e.target instanceof Element ? e.target.closest("button") : null;
  if (!btn) return;

  if (btn.id === "ac-signout" || btn.id === "ac-signout-all") {
    // Signing out in every browser ends here the same way as signing out in this one.
    const res =
      btn.id === "ac-signout-all" ? await signOutEverywhere() : await signOut();
    if (!res.ok) {
      showFailure(res);
      syncAccountDom(state);
      return;
    }
    markSignedIn(false);
    location.replace(homeAddress());
    return;
  }

  if (btn.id === "ac-delete-open") {
    state.confirmDelete = true;
    syncAccountDom(state);
    document.getElementById("ac-delete-cancel")?.focus();
    return;
  }
  if (btn.id === "ac-delete-cancel") {
    state.confirmDelete = false;
    state.reauth = false;
    syncAccountDom(state);
    document.getElementById("ac-delete-open")?.focus();
    return;
  }
  if (btn.id === "ac-reauth-cancel") {
    if (state.confirmDelete) {
      state.confirmDelete = false;
      state.reauth = false;
      syncAccountDom(state);
      document.getElementById("ac-delete-open")?.focus();
      return;
    }
    cancelLink();
    return;
  }
  if (btn.id === "ac-delete-confirm") {
    const res = await deleteAccount();
    if (!res.ok && !res.offline && res.error === "reauth_required") {
      // The box stays open under the sign-in notice: after the sign in the visitor presses the button again.
      state.reauth = true;
      syncAccountDom(state);
      return;
    }
    state.confirmDelete = false;
    state.reauth = false;
    if (!res.ok) {
      showFailure(res);
      syncAccountDom(state);
      return;
    }
    markSignedIn(false);
    state.notice = L("Cuenta eliminada.", "Account deleted.");
    await loadAccount(true);
    return;
  }

  if (btn.dataset.acRemove) {
    const id = btn.dataset.acRemove;
    const res = await removeDevice(id);
    if (!res.ok) {
      showFailure(res);
      syncAccountDom(state);
      return;
    }
    if (state.account?.signed_in) {
      state.account = {
        ...state.account,
        devices: state.account.devices.filter((d) => d.id !== id),
      };
    }
    state.notice = L("PC quitada de tu cuenta.", "PC removed from your account.");
    syncAccountDom(state);
    return;
  }

  if (btn.id === "ac-link-confirm") {
    await confirmCode(false);
    return;
  }
  // The second button exists only after the Vault said "different network": that click is the visitor's consent.
  if (btn.id === "ac-link-anyway" && state.linkStatus === "different_network") {
    await confirmCode(true);
    return;
  }
  if (btn.id === "ac-link-cancel") cancelLink();
}

async function onSubmit(e: Event): Promise<void> {
  if (!(e.target instanceof HTMLFormElement) || e.target.id !== "ac-appeal-form")
    return;
  e.preventDefault();
  const msgEl = document.getElementById(
    "ac-appeal-msg",
  ) as HTMLTextAreaElement | null;
  const contactEl = document.getElementById(
    "ac-appeal-contact",
  ) as HTMLInputElement | null;
  state.appealMessage = msgEl?.value ?? "";
  state.appealContact = contactEl?.value ?? "";
  state.appealStatus = "sending";
  syncAccountDom(state);
  const res = await sendAppeal({
    ref: state.errorRef,
    message: state.appealMessage.trim(),
    contact: state.appealContact.trim(),
  });
  state.appealStatus = res.ok ? "sent" : "error";
  syncAccountDom(state);
}

export function start(): void {
  if (alignLanguage("cuenta")) return;
  syncLanguageList();
  readUrlParams();
  document.addEventListener("click", (e) => void onClick(e));
  document.addEventListener("submit", (e) => void onSubmit(e));
  document.addEventListener("change", (e) => {
    if (e.target instanceof HTMLSelectElement && e.target.id === "lang")
      void chooseLanguage(e.target.value, "cuenta", () => syncAccountDom(state));
  });
  void loadAccount();
}
