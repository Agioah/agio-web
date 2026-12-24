// The error report page (prototype only). It lives outside site.js so the public build does not change:
// site.js draws the home for routes it does not know, and this file takes over #view when the route is #report.
(() => {
  "use strict";
  const $ = (s, root = document) => root.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  // site.js sets the page language on every draw, so the report follows it.
  const L = (es, en) => (document.documentElement.lang === "en" ? en : es);
  const MAX_TEXT = 20000, MAX_DESC = 2000, MAX_CONTACT = 100;
  // The state lives here, so the text survives redraws and language changes.
  const rep = { text: "", desc: "", contact: "", status: "idle", err: {}, sim: "ok", timer: 0 };
  const onReport = () => location.hash === "#report";
  // The first line of an addon report is "Agio 0.12.5" (a version number).
  const isAgio = (t) => /^Agio \d+(\.\d+)+/.test(t.trim().split("\n")[0]);

  // The footer link: site.js redraws the footer on every change of view, so the link comes back each time.
  const footLink = () => {
    const foot = $("#foot");
    if (!foot || foot.querySelector(".rp-foot")) return;
    const p = document.createElement("p");
    p.className = "rp-foot";
    p.innerHTML = `<a href="#report">${L("Reportar un error", "Report an error")}</a>`;
    const give = foot.querySelector(".give");
    if (give) give.after(p); else foot.prepend(p);
  };

  const reportHTML = () => {
    const err = (k) => (rep.err[k] ? `<p class="rp-err" id="rp-${k}-err">${rep.err[k]}</p>` : "");
    const bad = (k) => (rep.err[k] ? ' aria-invalid="true"' : "");
    const busy = rep.status === "sending";
    const blocked = !rep.text.trim() || busy || rep.status === "limit";
    const notice = rep.text.trim() && !isAgio(rep.text);
    const msg = {
      sending: L("Enviando…", "Sending…"),
      limit: L("Hoy ya llegaron muchos reportes. Tu texto sigue aquí; vuelve mañana.", "Too many reports came in today. Your text is still here; come back tomorrow."),
      offline: L("Sin conexión. Tu texto sigue aquí.", "No connection. Your text is still here."),
    }[rep.status] || "";
    const form = `<form id="rep" class="rp-form" novalidate>
        <fieldset class="rp-fields"${busy ? " disabled" : ""}>
          <div class="rp-field"><label for="rp-text">${L("Pega aquí el reporte de Agio", "Paste the Agio report here")}<span class="note" id="rp-text-hint">${L("Lo copias en el juego: Configuración > Acerca de Agio > Ver reporte.", "Copy it in the game: Settings > About Agio > View report.")}</span></label>
            <textarea id="rp-text" rows="12" placeholder="Agio 0.12.5 …" aria-describedby="rp-text-hint rp-notice rp-text-err"${bad("text")}>${esc(rep.text)}</textarea>
            <p class="rp-note" id="rp-notice"${notice ? "" : " hidden"}>${L("Este texto no parece un reporte de Agio. Puedes enviarlo igual.", "This text does not look like an Agio report. You can still send it.")}</p>${err("text")}</div>
          <div class="rp-field"><label for="rp-desc">${L("¿Qué estabas haciendo? (opcional)", "What were you doing? (optional)")}</label>
            <textarea id="rp-desc" rows="3" maxlength="${MAX_DESC}" aria-describedby="rp-desc-count rp-desc-err"${bad("desc")}>${esc(rep.desc)}</textarea>
            <p class="note" id="rp-desc-count">${rep.desc.length} / ${MAX_DESC}</p>${err("desc")}</div>
          <div class="rp-field"><label for="rp-contact">${L("Contacto (opcional)", "Contact (optional)")}<span class="note" id="rp-contact-hint">${L("Correo o Discord, si quieres respuesta.", "Email or Discord, if you want a reply.")}</span></label>
            <input id="rp-contact" type="text" maxlength="${MAX_CONTACT}" autocomplete="off" aria-describedby="rp-contact-hint rp-contact-err"${bad("contact")} value="${esc(rep.contact)}">${err("contact")}</div>
          <div class="rp-trap" hidden><label>${L("Web", "Website")}<input name="website" tabindex="-1" autocomplete="off"></label></div>
        </fieldset>
        <div class="rp-status rp-${rep.status}" id="rp-status" role="status" tabindex="-1">${msg}</div>
        <div class="rp-actions"><button class="main" type="submit" id="rp-send"${blocked ? " disabled" : ""}>${busy ? L("Enviando…", "Sending…") : rep.status === "offline" ? L("Reintentar", "Retry") : L("Enviar", "Send")}</button>
          <p class="note">${L("Se guarda 90 días y solo lo lee el autor de Agio. No pongas contraseñas.", "Kept for 90 days, read only by Agio's author. Do not include passwords.")}</p></div>
      </form>`;
    const done = `<div class="rp-done" id="rp-done" tabindex="-1"><h1>${L("Gracias", "Thank you")}</h1><p>${L("Leo todos los reportes; si dejaste un contacto, puede que te escriba.", "I read every report; if you left a contact, I may write to you.")}</p><div class="row"><button type="button" data-rep="again">${L("Enviar otro", "Send another")}</button></div></div>`;
    const sim = `<aside class="rp-sim"><label for="rp-sim">${L("Prototipo: resultado del envío", "Prototype: send result")}</label><select id="rp-sim">${[["ok", L("Éxito", "Success")], ["limit", L("Límite diario", "Daily limit")], ["offline", L("Sin conexión", "No connection")]].map(([v, t]) => `<option value="${v}"${v === rep.sim ? " selected" : ""}>${t}</option>`).join("")}</select></aside>`;
    return `<section class="band rp"><div class="rp-card">${rep.status === "sent" ? done : `<h1 id="rp-title" tabindex="-1">${L("Reportar un error", "Report an error")}</h1>${form}`}</div>${sim}</section>`;
  };

  const render = () => {
    const main = $("#view");
    if (!main || !onReport()) return;
    main.innerHTML = reportHTML();
    // site.js marks the home as current for unknown routes; no menu entry is current on this page.
    document.querySelectorAll("#nav a[aria-current]").forEach((a) => a.removeAttribute("aria-current"));
  };
  // Updates only the parts that change while typing, so the page is not redrawn on every key.
  const paint = () => {
    const send = $("#rp-send");
    if (send) send.disabled = !rep.text.trim() || rep.status === "sending" || rep.status === "limit";
    const notice = $("#rp-notice");
    if (notice) notice.hidden = !(rep.text.trim() && !isAgio(rep.text));
    const count = $("#rp-desc-count");
    if (count) count.textContent = `${rep.desc.length} / ${MAX_DESC}`;
  };
  const input = (t) => {
    const key = { "rp-text": "text", "rp-desc": "desc", "rp-contact": "contact" }[t.id];
    if (!key) return;
    rep[key] = t.value;
    if (rep.err[key]) {
      // The error goes once the field changes; the field keeps the focus and the caret.
      delete rep.err[key];
      const at = t.selectionStart;
      render();
      const f = $(`#${t.id}`);
      f.focus({ preventScroll: true });
      try { f.setSelectionRange(at, at); } catch { /* no caret on this field */ }
      return;
    }
    paint();
  };
  // Validates, then simulates the send: the result is the one picked in the prototype's control.
  const send = () => {
    const e = {};
    if (!rep.text.trim()) e.text = L("Pega aquí el reporte de Agio.", "Paste the Agio report here.");
    else if (rep.text.length > MAX_TEXT) e.text = L("El reporte pasa de 20.000 caracteres.", "The report is over 20,000 characters.");
    if (rep.desc.length > MAX_DESC) e.desc = L("Pasa de 2.000 caracteres. Acórtalo.", "It is over 2,000 characters. Shorten it.");
    if (rep.contact.length > MAX_CONTACT) e.contact = L("Pasa de 100 caracteres.", "It is over 100 characters.");
    rep.err = e;
    const first = ["text", "desc", "contact"].find((k) => e[k]);
    if (first) { render(); $(`#rp-${first}`).focus(); return; }
    rep.status = "sending";
    render();
    $("#rp-status").focus();
    clearTimeout(rep.timer);
    rep.timer = setTimeout(() => {
      if (!onReport()) return;
      rep.status = { ok: "sent", limit: "limit", offline: "offline" }[rep.sim];
      render();
      $(rep.status === "sent" ? "#rp-done" : "#rp-status").focus();
    }, 900);
  };

  document.addEventListener("click", (e) => {
    const b = e.target.closest("button, [data-lang]");
    if (!b) return;
    // site.js has already redrawn the page for a language change; this file puts the report back.
    if (b.dataset.lang) { if (onReport()) render(); footLink(); return; }
    if (!onReport()) return;
    if (b.dataset.rep === "again") { rep.text = rep.desc = rep.contact = ""; rep.status = "idle"; rep.err = {}; render(); $("#rp-text").focus(); }
  });
  document.addEventListener("submit", (e) => {
    if (!onReport() || e.target.id !== "rep") return;
    e.preventDefault();
    send();
  });
  document.addEventListener("input", (e) => {
    if (onReport() && e.target.id?.startsWith("rp-")) input(e.target);
  });
  // The prototype control picks the next result; after a limit or no connection it also gets the page back to rest.
  document.addEventListener("change", (e) => {
    if (e.target.id !== "rp-sim") return;
    rep.sim = e.target.value;
    if (rep.status === "limit" || rep.status === "offline") { rep.status = "idle"; render(); $("#rp-sim").focus(); }
  });
  // site.js handles the route first (it was loaded first), so the home is drawn and this file replaces it.
  addEventListener("hashchange", () => {
    if (!onReport()) return;
    render();
    $("#rp-title")?.focus({ preventScroll: true });
  });
  const foot = $("#foot");
  if (foot) new MutationObserver(footLink).observe(foot, { childList: true });
  footLink();
  if (onReport()) { render(); $("#rp-title")?.focus({ preventScroll: true }); }
})();
