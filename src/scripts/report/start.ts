// The entry of the error report page (/report and /en/report). The page is its own: it has no app and no route. The build
// writes its markup in the page's language, so the page is there before the script runs; start() adds the listeners.
// Every page calls start() once its DOM is ready.
import { alignLanguage, chooseLanguage, syncLanguageList } from "@/scripts/app/language";
import { onInput } from "./input";
import { render } from "./render";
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

// After a language change the server's empty form is in place. The page is painted again only when the state holds more than
// that, so the typed text survives (it is in the state already) and the focus stays where the switch puts it.
function repaint(): void {
  const empty =
    rep.status === "idle" &&
    !rep.text &&
    !rep.desc &&
    !rep.contact &&
    Object.keys(rep.err).length === 0;
  if (!empty) render();
}

/** Starts the report page: a visitor whose language choice is another one is moved first; otherwise its listeners start. */
export function start(): void {
  if (alignLanguage("report")) return;
  syncLanguageList();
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
      void chooseLanguage(e.target.value, "report", repaint);
  });
}
