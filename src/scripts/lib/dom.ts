// Small DOM helpers: the lookup, the escaping of text put in HTML, the short message and the copy to the clipboard.
import { L } from "./i18n";

/** The first element that matches the selector under `root`, or null. */
export const $ = <E extends Element = Element>(
  sel: string,
  root: ParentNode = document,
): E | null => root.querySelector<E>(sel);

/** Escapes the characters that would break HTML text or an attribute, as numeric references. */
export function esc(s: unknown): string {
  return String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

let toastTimer: ReturnType<typeof setTimeout> | undefined;

/** Shows a short message in the #toast element for 3.2 seconds. */
export function toast(text: string): void {
  const t = $("#toast");
  if (!t) return;
  t.textContent = text;
  t.classList.add("on");
  clearTimeout(toastTimer);
  // A long message stays longer, so there is time to read it (60 ms a letter, 12 s at most).
  const ms = Math.min(12000, Math.max(3200, text.length * 60));
  toastTimer = setTimeout(() => t.classList.remove("on"), ms);
}

/** Copies the text to the clipboard and shows `done`; when the browser refuses, shows how to copy by hand. */
export async function copy(text: string, done: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    toast(done);
  } catch {
    toast(
      L(
        "No se pudo copiar. Selecciona el texto y cópialo a mano.",
        "Could not copy. Select the text and copy it by hand.",
      ),
    );
  }
}
