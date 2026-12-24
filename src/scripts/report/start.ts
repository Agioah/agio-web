// The entry of the error report page (/report). The page is its own: it has no app and no route. Every page calls
// start() once its DOM is ready; the page is drawn by setLang, from the language the visitor chose.
import { getLangPick } from "@/scripts/lib/i18n";
import { render, setLang } from "./render";
import { onInput } from "./input";
import { send } from "./send";
import { rep } from "./state";

// The "again" button of the thank-you card clears the form and gives the focus back to the text.
function onClick(e: Event): void {
  const b = e.target instanceof Element ? e.target.closest("button") : null;
  if (b?.dataset.rep !== "again") return;
  rep.text = "";
  rep.desc = "";
  rep.contact = "";
  rep.status = "idle";
  rep.err = {};
  render();
  document.getElementById("rp-text")?.focus();
}

/** Starts the report page: its listeners, then the page in the language the visitor chose. */
export function start(): void {
  document.addEventListener("click", onClick);
  document.addEventListener("submit", (e) => {
    if (!(e.target instanceof HTMLFormElement) || e.target.id !== "rep") return;
    e.preventDefault();
    send();
  });
  document.addEventListener("input", (e) => {
    const t = e.target;
    if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement)
      onInput(t);
  });
  document.addEventListener("change", (e) => {
    if (e.target instanceof HTMLSelectElement && e.target.id === "lang")
      setLang(e.target.value);
  });
  setLang(getLangPick());
}
