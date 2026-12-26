// The hash that opens the header's sign-in panel: the bare #signin, which the account page leaves for a signed-out visitor.
// The other sign-in hashes (#signin=ok, #signin=error&code=...) belong to the account page, which reads them itself.
// Exports: asksForPanel(hash).

/** Whether a hash (with or without its #) is the bare #signin. */
export function asksForPanel(hash: string): boolean {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  return params.has("signin") && params.get("signin") === "";
}
