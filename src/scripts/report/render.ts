// The report page's markup and its painting: the whole page on each change of state, and the few parts that change
// while typing. The language is set here too (the header's list of the public page).
import { $, esc } from "@/scripts/lib/dom";
import { L, currentLang, getLangPick, setLangPick } from "@/scripts/lib/i18n";
import { MAX_DESC, cps, isAgio, rep } from "./state";

// The title and description of the page, in its language.
const META = {
  es: {
    title: "Reportar un error · Agio",
    description:
      "Envía a Agio el reporte de un error que copiaste del juego. Solo lo lee el autor de Agio.",
  },
  en: {
    title: "Report an error · Agio",
    description:
      "Send an error report copied from the game to Agio. Only the author of Agio reads it.",
  },
};

/** The title and description of the page in the page's language, with their Open Graph copies. */
function setMeta(): void {
  const m = META[currentLang()];
  document.title = m.title;
  document
    .querySelector('meta[name="description"]')
    ?.setAttribute("content", m.description);
  document
    .querySelector('meta[property="og:title"]')
    ?.setAttribute("content", m.title);
  document
    .querySelector('meta[property="og:description"]')
    ?.setAttribute("content", m.description);
}

const reportHTML = (): string => {
  const err = (k: keyof typeof rep.err): string =>
    rep.err[k] ? `<p class="rp-err" id="rp-${k}-err">${rep.err[k]}</p>` : "";
  const bad = (k: keyof typeof rep.err): string =>
    rep.err[k] ? ' aria-invalid="true"' : "";
  const busy = rep.status === "sending";
  const blocked = !rep.text.trim() || busy || rep.status === "limit";
  const notice = rep.text.trim() && !isAgio(rep.text);
  const msg: Partial<Record<typeof rep.status, string>> = {
    sending: L("Enviando…", "Sending…"),
    limit: L(
      "Hoy ya llegaron muchos reportes. Tu texto sigue aquí; vuelve mañana.",
      "Too many reports came in today. Your text is still here; come back tomorrow.",
    ),
    offline: L(
      "Sin conexión. Tu texto sigue aquí.",
      "No connection. Your text is still here.",
    ),
    invalid: L(
      "No se pudo enviar. Revisa el texto y prueba otra vez.",
      "It could not be sent. Check the text and try again.",
    ),
  };
  const form = `<form id="rep" class="rp-form" novalidate>
        <fieldset class="rp-fields"${busy ? " disabled" : ""}>
          <div class="rp-field"><label for="rp-text">${L("Pega aquí el reporte de Agio", "Paste the Agio report here")}<span class="note" id="rp-text-hint">${L("Lo copias en el juego: Configuración > Acerca de Agio > Ver reporte.", "Copy it in the game: Settings > About Agio > View report.")}</span></label>
            <textarea id="rp-text" rows="12" placeholder="Agio 0.12.5 …" aria-describedby="rp-text-hint rp-notice rp-text-err"${bad("text")}>${esc(rep.text)}</textarea>
            <p class="rp-note" id="rp-notice"${notice ? "" : " hidden"}>${L("Este texto no parece un reporte de Agio. Puedes enviarlo igual.", "This text does not look like an Agio report. You can still send it.")}</p>${err("text")}</div>
          <div class="rp-field"><label for="rp-desc">${L("¿Qué estabas haciendo? (opcional)", "What were you doing? (optional)")}</label>
            <textarea id="rp-desc" rows="3" aria-describedby="rp-desc-count rp-desc-err"${bad("desc")}>${esc(rep.desc)}</textarea>
            <p class="note" id="rp-desc-count">${cps(rep.desc)} / ${MAX_DESC}</p>${err("desc")}</div>
          <div class="rp-field"><label for="rp-contact">${L("Contacto (opcional)", "Contact (optional)")}<span class="note" id="rp-contact-hint">${L("Correo o Discord, si quieres respuesta.", "Email or Discord, if you want a reply.")}</span></label>
            <input id="rp-contact" type="text" autocomplete="off" aria-describedby="rp-contact-hint rp-contact-err"${bad("contact")} value="${esc(rep.contact)}">${err("contact")}</div>
          <div class="rp-trap" hidden><label>${L("Web", "Website")}<input id="rp-website" name="website" tabindex="-1" autocomplete="off"></label></div>
        </fieldset>
        <div class="rp-status rp-${rep.status}" id="rp-status" role="status" tabindex="-1">${msg[rep.status] ?? ""}</div>
        <div class="rp-actions"><button class="main" type="submit" id="rp-send"${blocked ? " disabled" : ""}>${busy ? L("Enviando…", "Sending…") : rep.status === "offline" ? L("Reintentar", "Retry") : L("Enviar", "Send")}</button>
          <p class="note">${L("Se guarda 90 días y solo lo lee el autor de Agio. No pongas contraseñas.", "Kept for 90 days, read only by Agio's author. Do not include passwords.")}</p></div>
      </form>`;
  const done = `<div class="rp-done" id="rp-done" tabindex="-1"><h1>${L("Gracias", "Thank you")}</h1><p>${L("Leo todos los reportes; si dejaste un contacto, puede que te escriba.", "I read every report; if you left a contact, I may write to you.")}</p><div class="row"><button type="button" data-rep="again">${L("Enviar otro", "Send another")}</button></div></div>`;
  return `<section class="band rp"><div class="rp-card">${rep.status === "sent" ? done : `<h1 id="rp-title" tabindex="-1">${L("Reportar un error", "Report an error")}</h1>${form}`}</div></section>`;
};

/** Paints the whole page into #view, and takes the current mark off the site's menu (no entry is current here). */
export function render(): void {
  const main = $("#view");
  if (!main) return;
  main.innerHTML = reportHTML();
  document
    .querySelectorAll("#nav a[aria-current]")
    .forEach((a) => a.removeAttribute("aria-current"));
}

/** Updates only the parts that change while typing, so the page is not redrawn on every key. */
export function paint(): void {
  const send = $<HTMLButtonElement>("#rp-send");
  if (send)
    send.disabled =
      !rep.text.trim() || rep.status === "sending" || rep.status === "limit";
  const notice = $<HTMLElement>("#rp-notice");
  if (notice) notice.hidden = !(rep.text.trim() && !isAgio(rep.text));
  const count = $<HTMLElement>("#rp-desc-count");
  if (count) count.textContent = `${cps(rep.desc)} / ${MAX_DESC}`;
}

/** The header's language: "auto" follows the browser; the page, its title and its menu are set to it, and the page is painted again. */
export function setLang(choice: string): void {
  setLangPick(choice);
  document.documentElement.lang = currentLang();
  const langList = $<HTMLSelectElement>("#lang");
  if (langList) {
    langList.value = getLangPick();
    langList.options[0].text = L("Automático", "Automatic");
  }
  setMeta();
  render();
}
