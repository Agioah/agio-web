// The typing in the form: the text goes into the state at once; a field that had an error gets the page painted again
// (its error goes), and the field keeps the focus and the caret.
import { paint, render } from "./render";
import { type Field, rep } from "./state";

const FIELD_OF_ID: ReadonlyMap<string, Field> = new Map<string, Field>([
  ["rp-text", "text"],
  ["rp-desc", "desc"],
  ["rp-contact", "contact"],
]);

/** Reads what was typed in one of the report's fields; any other field (the honeypot included) is ignored. */
export function onInput(t: HTMLInputElement | HTMLTextAreaElement): void {
  const key = FIELD_OF_ID.get(t.id);
  if (!key) return;
  rep[key] = t.value;
  if (rep.err[key]) {
    delete rep.err[key];
    const at = t.selectionStart;
    render();
    const f = document.getElementById(t.id);
    f?.focus({ preventScroll: true });
    try {
      if (
        f &&
        at !== null &&
        (f instanceof HTMLInputElement || f instanceof HTMLTextAreaElement)
      ) {
        f.setSelectionRange(at, at);
      }
    } catch {
      // This field has no caret.
    }
    return;
  }
  paint();
}
