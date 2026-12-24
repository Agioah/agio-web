// The error report page. One file, two builds (scripts/build.mjs):
// - the prototype (prototype/index.html): the page is #report inside the prototype, the send is simulated and a control picks its result;
// - the public page /report (public/report.html): the page is its own and the send goes to the report service.
// __LIVE__ is false in the prototype (prototype/index.html declares it) and true in the public build (scripts/build.mjs).
(() => {
  "use strict";
  const $ = (s, root = document) => root.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  // The page language: site.js sets it in the prototype; this file sets it in the public page.
  const L = (es, en) => (document.documentElement.lang === "en" ? en : es);
  // The limits of the report service, counted in code points.
  const MAX_TEXT = 20000, MAX_DESC = 2000, MAX_CONTACT = 100;
  const ENDPOINT = "https://vault.agioah.com/v1/reports";
  const TIMEOUT_MS = 20000;
  const cps = (s) => [...s].length;
  const TOO_LONG = {
    text: () => L("El reporte pasa de 20.000 caracteres.", "The report is over 20,000 characters."),
    desc: () => L("Pasa de 2.000 caracteres. Acórtalo.", "It is over 2,000 characters. Shorten it."),
    contact: () => L("Pasa de 100 caracteres.", "It is over 100 characters."),
  };
  // The service names a field by its JSON name; the form names it by its id.
  const SERVER_FIELD = { report: "text", description: "desc", contact: "contact" };
  // The state lives here, so the text survives redraws and language changes. It is never stored or logged.
  const rep = { text: "", desc: "", contact: "", status: "idle", err: {}, sim: "ok" };
  const onReport = () => __LIVE__ || location.hash === "#report";
  // The first line of an addon report is "Agio 0.12.5" (a version number).
  const isAgio = (t) => /^Agio \d+(\.\d+)+/.test(t.trim().split("\n")[0]);

  const META = {
    es: { title: "Reportar un error · Agio", description: "Envía a Agio el reporte de un error que copiaste del juego. Solo lo lee el autor de Agio." },
    en: { title: "Report an error · Agio", description: "Send an error report copied from the game to Agio. Only the author of Agio reads it." },
  };
  const setMeta = () => {
    const m = META[document.documentElement.lang === "en" ? "en" : "es"];
    document.title = m.title;
    document.querySelector('meta[name="description"]')?.setAttribute("content", m.description);
    document.querySelector('meta[property="og:title"]')?.setAttribute("content", m.title);
    document.querySelector('meta[property="og:description"]')?.setAttribute("content", m.description);
  };
  const footerHTML = () => `<p>${L("Agio no está afiliado con Blizzard Entertainment ni respaldado por ella.", "Agio is not affiliated with or endorsed by Blizzard Entertainment.")}</p><p>${L("TradeSkillMaster, TSM y Auctionator son de sus autores; Agio no está afiliado con ellos.", "TradeSkillMaster, TSM and Auctionator belong to their owners; Agio is not affiliated with them.")}</p><p><a href="/">${L("Volver al inicio", "Back to the home page")}</a> · © ${new Date().getFullYear()} Agio</p>`;

  // The language of the public page: the choice of the header's list; "auto" is Spanish for Spanish browsers and English for the rest.
  const setLang = (choice) => {
    const pick = ["es", "en"].includes(choice) ? choice : "auto";
    const l = pick !== "auto" ? pick : (navigator.language || "").toLowerCase().startsWith("es") ? "es" : "en";
    document.documentElement.lang = l;
    try { localStorage.setItem("agio-web.lang", JSON.stringify(pick)); } catch { /* private mode: not kept */ }
    $("#lang").value = pick;
    $("#lang").options[0].text = L("Automático", "Automatic");
    setMeta();
    $("#foot").innerHTML = footerHTML();
    // The public report page repeats the header's menu in its footer (the static copy of the menu, without its id).
    if (__LIVE__) { const menu = document.querySelector("#nav").cloneNode(true); menu.removeAttribute("id"); $("#foot").prepend(menu); }
    render();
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
      invalid: L("No se pudo enviar. Revisa el texto y prueba otra vez.", "It could not be sent. Check the text and try again."),
    }[rep.status] || "";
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
        <div class="rp-status rp-${rep.status}" id="rp-status" role="status" tabindex="-1">${msg}</div>
        <div class="rp-actions"><button class="main" type="submit" id="rp-send"${blocked ? " disabled" : ""}>${busy ? L("Enviando…", "Sending…") : rep.status === "offline" ? L("Reintentar", "Retry") : L("Enviar", "Send")}</button>
          <p class="note">${L("Se guarda 90 días y solo lo lee el autor de Agio. No pongas contraseñas.", "Kept for 90 days, read only by Agio's author. Do not include passwords.")}</p></div>
      </form>`;
    const done = `<div class="rp-done" id="rp-done" tabindex="-1"><h1>${L("Gracias", "Thank you")}</h1><p>${L("Leo todos los reportes; si dejaste un contacto, puede que te escriba.", "I read every report; if you left a contact, I may write to you.")}</p><div class="row"><button type="button" data-rep="again">${L("Enviar otro", "Send another")}</button></div></div>`;
    // The prototype's result control: esbuild removes it from the public build (__LIVE__ is true there).
    const sim = __LIVE__ ? "" : `<aside class="rp-sim"><label for="rp-sim">${L("Prototipo: resultado del envío", "Prototype: send result")}</label><select id="rp-sim">${[["ok", L("Éxito", "Success")], ["limit", L("Límite diario", "Daily limit")], ["offline", L("Sin conexión", "No connection")]].map(([v, t]) => `<option value="${v}"${v === rep.sim ? " selected" : ""}>${t}</option>`).join("")}</select></aside>`;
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
    if (count) count.textContent = `${cps(rep.desc)} / ${MAX_DESC}`;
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

  // One request per press, no retries. The answers: 202 sent; 429 the daily limit; 400 a field too long (the message
  // goes to that field); 503, other 5xx, a network failure or the timeout: no connection. Nothing from the text is logged.
  const postReport = async () => {
    const body = { report: rep.text, description: rep.desc, locale: document.documentElement.lang === "en" ? "en" : "es", website: $("#rp-website")?.value ?? "" };
    if (rep.contact.trim()) body.contact = rep.contact.trim();
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(ENDPOINT, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), credentials: "omit", signal: ctrl.signal });
      if (res.status === 202) return "sent";
      if (res.status === 429) return "limit";
      if (res.status === 400) {
        const data = await res.json().catch(() => ({}));
        if (data.error === "field_too_long") return { field: SERVER_FIELD[data.field] || "text" };
        return "invalid";
      }
      if (res.status >= 500) return "offline";
      return "invalid";
    } catch (err) {
      // The kind of failure only: a network error or the timeout.
      console.warn("report: no connection", err?.name);
      return "offline";
    } finally {
      clearTimeout(timer);
    }
  };
  // The prototype's simulated send: the result is the one picked in its control.
  const simulated = () => new Promise((done) => setTimeout(() => done({ ok: "sent", limit: "limit", offline: "offline" }[rep.sim]), 900));

  const finish = (out) => {
    if (!onReport()) return;
    if (typeof out === "object") {
      rep.err = { [out.field]: TOO_LONG[out.field]() };
      rep.status = "idle";
      render();
      $(`#rp-${out.field}`)?.focus();
      return;
    }
    rep.status = out;
    render();
    $(out === "sent" ? "#rp-done" : "#rp-status").focus();
  };
  // Validates on send; the first problem gets the focus.
  const send = () => {
    if (rep.status === "sending") return;
    const e = {};
    if (!rep.text.trim()) e.text = L("Pega aquí el reporte de Agio.", "Paste the Agio report here.");
    else if (cps(rep.text) > MAX_TEXT) e.text = TOO_LONG.text();
    if (cps(rep.desc) > MAX_DESC) e.desc = TOO_LONG.desc();
    if (cps(rep.contact) > MAX_CONTACT) e.contact = TOO_LONG.contact();
    rep.err = e;
    const first = ["text", "desc", "contact"].find((k) => e[k]);
    if (first) { render(); $(`#rp-${first}`).focus(); return; }
    rep.status = "sending";
    render();
    $("#rp-status").focus();
    (__LIVE__ ? postReport() : simulated()).then(finish);
  };

  document.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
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
    if (e.target.id === "lang") {
      if (__LIVE__) setLang(e.target.value);
      // site.js has already redrawn the prototype for the change; this file puts the report back.
      else if (onReport()) render();
      return;
    }
    if (__LIVE__ || e.target.id !== "rp-sim") return;
    rep.sim = e.target.value;
    if (rep.status === "limit" || rep.status === "offline") { rep.status = "idle"; render(); $("#rp-sim").focus(); }
  });
  // site.js handles the route first (it was loaded first), so the home is drawn and this file replaces it.
  if (!__LIVE__) addEventListener("hashchange", () => {
    if (!onReport()) return;
    render();
    $("#rp-title")?.focus({ preventScroll: true });
  });

  if (__LIVE__) {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem("agio-web.lang")); } catch { /* none */ }
    setLang(saved);
  } else if (onReport()) {
    render();
    $("#rp-title")?.focus({ preventScroll: true });
  }
})();
