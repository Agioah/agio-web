// The shape of the values the account page takes from the address or the hash, checked before they are shown or sent.
// A link code is four letters or digits, a dash and four more (the code Agio Sync shows). A reference is letters, digits
// and dashes. Anything else is ignored: it is not shown and it is not sent to the Vault.
// Exports: isLinkCode(value), isRef(value).

const LINK_CODE = /^[A-Za-z0-9]{4}-[A-Za-z0-9]{4}$/;
const REF = /^[A-Za-z0-9-]{1,40}$/;

/** Whether a value has the shape of a link code (XXXX-XXXX). */
export function isLinkCode(value: string): boolean {
  return LINK_CODE.test(value);
}

/** Whether a value has the shape of a reference the Vault shows with an error. */
export function isRef(value: string): boolean {
  return REF.test(value);
}
