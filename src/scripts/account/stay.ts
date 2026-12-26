// Whether the account page stays when the visitor is signed out, or leaves for the home page to sign in there (#signin).
// It stays when it has a reason to: a link code (Agio Sync opens the page with it), a sign-in error in the hash, the account
// that was just deleted, or a browser without popovers (there the header has only a link, and this page is its sign in).
// Exports: StayReasons, stayOnAccountPage(reasons), hasPopover().

export interface StayReasons {
  /** The code of ?link=, or "" when there is none. */
  linkCode: string;
  /** Whether the hash carries a sign-in error. */
  signInError: boolean;
  /** Whether the visitor has just deleted the account. */
  accountDeleted: boolean;
  /** Whether the browser has popovers (the header's panel). */
  popovers: boolean;
}

/** True when the signed-out account page has a reason to stay on the page. */
export function stayOnAccountPage(reasons: StayReasons): boolean {
  return (
    reasons.linkCode !== "" ||
    reasons.signInError ||
    reasons.accountDeleted ||
    !reasons.popovers
  );
}

/** Whether this browser has the popover API that the header's panel uses. */
export const hasPopover = (): boolean =>
  typeof HTMLElement !== "undefined" && "showPopover" in HTMLElement.prototype;
