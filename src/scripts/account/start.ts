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
  deleteAccount,
  getAccount,
  removeDevice,
  sendAppeal,
  signOut,
  type SignInErrorCode,
} from "@/scripts/vault/api";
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

const state = initialAccountState();

function readUrlParams(): void {
  const search = new URLSearchParams(window.location.search);
  const link = search.get("link")?.trim();
  if (link) state.linkCode = link;

  if (import.meta.env.DEV) {
    const mock = search.get("mock") ?? "";
    if (mock.startsWith("err_")) {
      const code = mock.slice(4) as SignInErrorCode;
      if (VALID_ERRORS.has(code)) {
        state.errorCode = code;
        if (code === "home_limit") state.errorRef = "REF-4821";
      }
    }
    if (mock === "link_pending" && !state.linkCode) {
      state.linkCode = "ABCD-2345";
    }
    if (mock === "link_expired") {
      state.linkCode = "ABCD-2345";
      state.linkStatus = "expired";
    }
    if (mock === "link_max_devices") {
      state.linkCode = "ABCD-2345";
      state.linkStatus = "max_devices";
    }
    if (mock === "delete_confirm") {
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
      state.errorRef = hp.get("ref") ?? "";
    }
  }
}

/** The home page of the visitor's language: where a sign out ends, and where a signed-out visitor goes to sign in. */
const homeAddress = (): string => pathOf("inicio", langOf(location.pathname));

/**
 * Checks the account and shows it. The memory of the sign-in is set to the answer. A signed-out visitor with no reason to stay
 * on this page goes to the home page, where the sign-in panel opens (#signin). The loading state stays until then, so the
 * signed-out screen does not flash. `accountDeleted` is true right after the account was deleted.
 */
async function loadAccount(accountDeleted = false): Promise<void> {
  state.loading = true;
  state.offline = false;
  syncAccountDom(state);
  const res = await getAccount();
  if (!res.ok) {
    state.loading = false;
    state.offline = true;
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

async function onClick(e: Event): Promise<void> {
  // The sign in comes back to /account (or /es/cuenta): the cookie then brings the visitor to the language of this page.
  if (
    e.target instanceof Element &&
    e.target.closest("#ac-discord-link, #ac-google-link")
  )
    keepLanguage();
  const btn = e.target instanceof Element ? e.target.closest("button") : null;
  if (!btn) return;

  if (btn.id === "ac-signout") {
    const res = await signOut();
    if (!res.ok) {
      state.offline = true;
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
    syncAccountDom(state);
    document.getElementById("ac-delete-open")?.focus();
    return;
  }
  if (btn.id === "ac-delete-confirm") {
    const res = await deleteAccount();
    state.confirmDelete = false;
    if (!res.ok) {
      state.offline = true;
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
      state.offline = true;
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

  if (btn.id === "ac-link-confirm" && state.linkCode) {
    state.linkStatus = "confirming";
    syncAccountDom(state);
    const res = await confirmLink(state.linkCode);
    if (res.ok) {
      state.linkStatus = "linked";
      await loadAccount();
      return;
    }
    if (res.offline) {
      state.offline = true;
      state.linkStatus = "idle";
    } else if (res.error === "link_expired") {
      state.linkStatus = "expired";
    } else if (res.error === "max_devices_reached") {
      state.linkStatus = "max_devices";
    } else {
      state.linkStatus = "error";
    }
    syncAccountDom(state);
  }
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
