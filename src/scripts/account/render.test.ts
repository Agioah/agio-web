import { afterEach, describe, expect, it, vi } from "vitest";
import type { AccountState } from "@/scripts/vault/api";
import { renderIn } from "@/scripts/lib/i18n";
import {
  accountHTML,
  accountPanels,
  initialAccountState,
  syncAccountDom,
  type AccountViewState,
} from "./render";

const signedInAccount = (recentSignIn: boolean): AccountState => ({
  signed_in: true,
  provider: "discord",
  created_at: "2026-12-01T00:00:00.000Z",
  access: {
    kind: "account",
    fetches_limit: 1,
    fetches_left: 1,
    last_fetch_at: null,
    next_fetch_at: null,
    period_seconds: 3600,
  },
  devices: [
    { id: "dev-1", label: "Desktop-Main", last_seen_at: "2026-12-27T00:00:00.000Z" },
  ],
  max_devices: 2,
  recent_sign_in: recentSignIn,
});

const signedOutAccount: AccountState = {
  signed_in: false,
  access: {
    kind: "visitor",
    fetches_limit: 2,
    fetches_left: 2,
    last_fetch_at: null,
    next_fetch_at: null,
    period_seconds: 86_400,
  },
};

function makeState(overrides: Partial<AccountViewState>): AccountViewState {
  return {
    ...initialAccountState(),
    loading: false,
    account: signedInAccount(true),
    ...overrides,
  };
}

interface FakeEl {
  hidden: boolean;
  disabled: boolean;
  textContent: string;
  innerHTML: string;
  href: string;
  parentElement: { firstElementChild: FakeEl | null; prepend: (el: FakeEl) => void };
  classList: { toggle: (c: string, on?: boolean) => void };
}

function stubAccountDom(): Record<string, FakeEl> {
  const els: Record<string, FakeEl> = {};
  const group = {
    firstElementChild: null as FakeEl | null,
    prepend: (el: FakeEl) => {
      group.firstElementChild = el;
    },
  };
  const get = (id: string): FakeEl => {
    if (!els[id]) {
      els[id] = {
        hidden: false,
        disabled: false,
        textContent: "",
        innerHTML: "",
        href: "",
        parentElement: group,
        classList: { toggle: () => {} },
      };
    }
    return els[id];
  };
  vi.stubGlobal("location", { pathname: "/account", search: "", hash: "" });
  vi.stubGlobal("document", {
    querySelector: (sel: string) => (sel.startsWith("#") ? get(sel.slice(1)) : null),
  });
  return els;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("accountPanels", () => {
  it("isolates the sign-in-again box on an old sign-in with a pending link code", () => {
    const panels = accountPanels(
      makeState({
        account: signedInAccount(false),
        linkCode: "ABCD-2345",
        signInOk: true,
        notice: "PC removed.",
      }),
    );
    expect(panels).toEqual({
      linkPending: true,
      showReauth: true,
      showLink: false,
      showAccount: false,
      showSignedOut: false,
      showLimits: false,
      showSignInOk: false,
      showNotice: false,
    });
  });

  it("applies the same clean isolation to the account-delete re-auth notice", () => {
    const fromStale = accountPanels(
      makeState({
        account: signedInAccount(false),
        confirmDelete: true,
        notice: "PC removed.",
      }),
    );
    const fromVault403 = accountPanels(
      makeState({
        account: signedInAccount(true),
        confirmDelete: true,
        reauth: true,
      }),
    );
    for (const panels of [fromStale, fromVault403]) {
      expect(panels).toEqual({
        linkPending: false,
        showReauth: true,
        showLink: false,
        showAccount: false,
        showSignedOut: false,
        showLimits: false,
        showSignInOk: false,
        showNotice: false,
      });
    }
  });

  it("shows only the link code and Connect button on a recent sign-in", () => {
    const panels = accountPanels(
      makeState({
        account: signedInAccount(true),
        linkCode: "ABCD-2345",
        signInOk: true,
      }),
    );
    expect(panels).toEqual({
      linkPending: true,
      showReauth: false,
      showLink: true,
      showAccount: false,
      showSignedOut: false,
      showLimits: false,
      showSignInOk: false,
      showNotice: false,
    });
  });

  it("shows the success message and account once linked", () => {
    const panels = accountPanels(
      makeState({
        linkCode: "ABCD-2345",
        linkStatus: "linked",
      }),
    );
    expect(panels).toEqual({
      linkPending: false,
      showReauth: false,
      showLink: true,
      showAccount: true,
      showSignedOut: false,
      showLimits: true,
      showSignInOk: false,
      showNotice: false,
    });
  });

  it("shows the expired message and account when a link code expired", () => {
    const panels = accountPanels(
      makeState({
        account: signedInAccount(false),
        linkCode: "ABCD-2345",
        linkStatus: "expired",
      }),
    );
    expect(panels).toEqual({
      linkPending: false,
      showReauth: false,
      showLink: true,
      showAccount: true,
      showSignedOut: false,
      showLimits: true,
      showSignInOk: false,
      showNotice: false,
    });
  });

  it("shows just the account when there is no active link code", () => {
    const panels = accountPanels(makeState({ linkCode: "" }));
    expect(panels).toEqual({
      linkPending: false,
      showReauth: false,
      showLink: false,
      showAccount: true,
      showSignedOut: false,
      showLimits: true,
      showSignInOk: false,
      showNotice: false,
    });
  });

  it("shows sign-in below the link box when the visitor is signed out", () => {
    const panels = accountPanels(
      makeState({
        account: signedOutAccount,
        linkCode: "ABCD-2345",
      }),
    );
    expect(panels).toEqual({
      linkPending: true,
      showReauth: false,
      showLink: true,
      showAccount: false,
      showSignedOut: true,
      showLimits: true,
      showSignInOk: false,
      showNotice: false,
    });
  });
});

describe("syncAccountDom", () => {
  it("keeps the re-auth cancel button unhidden in the rendered markup", () => {
    const html = renderIn("en", () => accountHTML(initialAccountState()));
    expect(html).toContain('id="ac-reauth-cancel"');
    expect(html).not.toMatch(/id="ac-reauth-cancel"[^>]*\bhidden\b/);
  });

  it("shows the PC-link explanation and hides link/account/limits during link re-auth", () => {
    const els = stubAccountDom();
    renderIn("en", () =>
      syncAccountDom(
        makeState({
          account: signedInAccount(false),
          linkCode: "ABCD-2345",
        }),
      ),
    );
    expect(els["ac-reauth"].hidden).toBe(false);
    expect(els["ac-reauth-note"].textContent).toBe("Sign in again to connect this PC.");
    expect(els["ac-link"].hidden).toBe(true);
    expect(els["ac-signed-in"].hidden).toBe(true);
    expect(els["ac-limits"].hidden).toBe(true);
  });

  it("shows the delete explanation and hides account/limits during delete re-auth", () => {
    const els = stubAccountDom();
    renderIn("en", () =>
      syncAccountDom(
        makeState({
          account: signedInAccount(false),
          confirmDelete: true,
        }),
      ),
    );
    expect(els["ac-reauth"].hidden).toBe(false);
    expect(els["ac-reauth-note"].textContent).toContain("Sign in again before you continue.");
    expect(els["ac-signed-in"].hidden).toBe(true);
    expect(els["ac-limits"].hidden).toBe(true);
  });
});
