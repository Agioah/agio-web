// The ready-made lists page (issue #260), prototype only: #hechas (the gallery) and #hechas/<key> (one list). It is reached
// from the Lists page with a link added to its header. The data is in ready-data.js; this file only draws and copies.
// It is not part of the public build (scripts/build.mjs does not bundle it).
(() => {
  "use strict";
  const $ = (s, root = document) => root.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const lng = () => (document.documentElement.lang === "en" ? "en" : "es");
  const L = (es, en) => (lng() === "en" ? en : es);
  const nm = (o) => o[lng()];
  // The same houses and factors as the auction house of site.js.
  const HOUSES = [["horde", "Horda", "Horde", 1], ["alliance", "Alianza", "Alliance", 1.06], ["neutral", "Blackwater", "Blackwater", 1.31]];
  const FILTERS = [["all", "Todo", "All"], ["raid", "Raid", "Raid"], ["dungeon", "Mazmorra", "Dungeon"], ["prof", "Profesiones", "Professions"], ["pvp", "PvP", "PvP"], ["bags", "Bolsas", "Bags"]];
  // The icon glyphs of site.js (the auction house uses the same ones by category).
  const GLYPH = {
    cloth: "M4 7l8-3 8 3v10l-8 3-8-3zM4 7l8 3 8-3M12 10v10", metal: "M3 17l3-8h12l3 8zM6 9l2 8M18 9l-2 8",
    herb: "M12 21V9M12 13C5 13 4 8 4 5c5 0 8 3 8 8zM12 10c0-4 3-7 8-7 0 4-2 8-8 8", potion: "M9 3h6M10 3v6l-5 9a2 2 0 002 3h10a2 2 0 002-3l-5-9V3M7 15h10",
    element: "M12 3c1 5 6 6 6 12a6 6 0 01-12 0c0-3 2-4 2-7 2 1 3 2 4 4 1-3 1-6 0-9z", enchant: "M12 3l2 7 7 2-7 2-2 7-2-7-7-2 7-2z",
    gem: "M7 4h10l4 6-9 10L3 10zM3 10h18M9 10l3 10 3-10", leather: "M8 3l4 3 4-3 1 5 4 3-4 3v6l-5-2-5 2v-6l-4-3 4-3z",
  };
  const state = { house: "horde", filter: "all", query: "", variant: "phys" };
  const store = {
    get(k, or) { try { return JSON.parse(localStorage.getItem("agio-web." + k)) ?? or; } catch { return or; } },
    set(k, v) { try { localStorage.setItem("agio-web." + k, JSON.stringify(v)); } catch { /* private mode: not kept */ } },
  };

  const factor = (h = state.house) => HOUSES.find((x) => x[0] === h)[3];
  const price = (ref, h) => Math.round((ref * factor(h)) / S) * S;
  // The same money format as site.js.
  const money = (c) => {
    const g = Math.floor(c / G), s = Math.floor((c % G) / S);
    return `<span class="money">${g ? `${g.toLocaleString(lng())}<i>${L("o", "g")}</i> ` : ""}${s || !g ? `${s}<i class="s">${L("p", "s")}</i>` : ""}</span>`;
  };
  const dateText = () => new Date(READY_PRICES_DATE + "T12:00:00").toLocaleDateString(lng() === "en" ? "en-GB" : "es", { day: "numeric", month: "short", year: "numeric" });
  const icon = (i) => `<svg class="ic q${i.q}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="${GLYPH[i.cat]}"/></svg>`;
  const norm = (s) => String(s).normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
  const unique = (groups) => {
    const seen = new Map();
    for (const g of groups) for (const i of g.items) if (!seen.has(i.id)) seen.set(i.id, i);
    return [...seen.values()];
  };
  const groupsOf = (l) => readyGroups(l, state.variant);
  const unitOf = (i) => price(i.ref, state.house);
  const sumOf = (groups) => groups.reduce((a, g) => a + g.items.reduce((b, i) => b + unitOf(i) * (i.qty || 1), 0), 0);
  // The cost on a card: a dungeon list is all of its groups; the DPS list is a range, Physical or Casters plus Emergency.
  const costOf = (l) => {
    if (l.role !== "dps") return money(sumOf(l.groups));
    const a = sumOf(readyGroups(l, "phys")), b = sumOf(readyGroups(l, "magic"));
    return `${money(Math.min(a, b))}–${money(Math.max(a, b))}`;
  };
  const terms = (q) => norm(q).split(";").map((t) => t.trim()).filter(Boolean);
  const matches = (l, ts) => ts.every((t) =>
    norm(l.name.es).includes(t) || norm(l.name.en).includes(t) || unique(l.groups).some((i) => norm(i.es).includes(t) || norm(i.en).includes(t)));
  const shown = () => {
    const ts = terms(state.query);
    return sortedLists().filter((l) => (state.filter === "all" || l.kind === state.filter) && matches(l, ts));
  };
  // The three cheap dungeon lists first (healer, tank, DPS), then the rest in their order.
  const sortedLists = () => [...READY_LISTS.filter((l) => l.cheap), ...READY_LISTS.filter((l) => !l.cheap)];

  const houseSeg = () => `<div class="seg" role="group" aria-label="${L("Casa", "House")}">${HOUSES.map((h) =>
    `<button type="button" data-rl-house="${h[0]}" data-rl-key="house-${h[0]}" aria-pressed="${h[0] === state.house}">${L(h[1], h[2])}</button>`).join("")}</div>`;

  const card = (l) => {
    const items = unique(l.groups);
    const icons = items.slice(0, 6).map(icon).join("");
    const cost = l.cheap ? `<p class="rl-cost">${L("Aprox.", "Approx.")} ${costOf(l)}</p>` : "";
    const badge = l.key === "raid_consumes" ? `<p class="rl-badge">${L("Ya viene en Agio", "Comes with Agio")}</p>` : "";
    return `<article class="rl-card">${badge}<h2><a href="#hechas/${l.key}">${esc(nm(l.name))}</a></h2>
      <div class="rl-icons" aria-hidden="true">${icons}</div>
      <p class="note">${L(`${items.length} objetos`, `${items.length} items`)}</p>${cost}</article>`;
  };
  const results = () => {
    const found = shown();
    return found.length ? found.map(card).join("") : `<p class="box">${L("Ninguna lista coincide.", "No list matches.")}</p>`;
  };

  const gallery = () => `<section class="band tool rl" data-rl-page="gallery">
    <div class="head"><div><h1>${L("Listas hechas", "Ready-made lists")}</h1>
      <p>${L(`Para copiar a Agio. Precios aprox. del ${dateText()}.`, `To copy into Agio. Approx. prices of ${dateText()}.`)}</p></div>
      <div class="rl-tools">${houseSeg()}</div></div>
    <div class="rl-bar"><input id="rl-find" type="search" value="${esc(state.query)}" autocomplete="off" data-rl-key="find"
      placeholder="${L("Buscar lista u objeto", "Search a list or item")}" aria-label="${L("Buscar lista u objeto", "Search a list or item")}">
      <div class="rl-chips" role="group" aria-label="${L("Tipo", "Type")}">${FILTERS.map(([k, es, en]) =>
        `<button type="button" data-rl-filter="${k}" data-rl-key="f-${k}" aria-pressed="${k === state.filter}">${L(es, en)}</button>`).join("")}</div></div>
    <div class="rl-grid" id="rl-results">${results()}</div></section>`;

  const row = (i) => `<div class="rl-row"><span class="it">${icon(i)}<span class="q${i.q}n">${esc(nm(i))}</span></span>
    <span class="rl-meta">${i.qty ? `<span>×${i.qty}</span>` : ""}<span>${money(unitOf(i))}</span><b>${money(unitOf(i) * (i.qty || 1))}</b></span></div>`;
  const groupBox = (g) => `<div class="box rl-group"><div class="rl-gh"><h3>${esc(nm(g.name))}</h3>
    <small>${L("Total", "Total")} ${money(sumOf([g]))}</small></div>${g.items.map(row).join("")}</div>`;

  const detail = (l) => {
    const groups = groupsOf(l);
    const variants = l.role === "dps" ? `<div class="seg" role="group" aria-label="${L("Elige", "Choose")}">${[["phys", L("Físico", "Physical")], ["magic", L("Mágico", "Casters")]].map(([k, n]) =>
      `<button type="button" data-rl-variant="${k}" data-rl-key="v-${k}" aria-pressed="${k === state.variant}">${n}</button>`).join("")}</div>` : "";
    const hint = L("En Agio: pestaña Comprar, icono Listas, «Importar como nueva».", "In Agio: Buy tab, Lists icon, «Import as new».");
    return `<section class="band tool rl" data-rl-page="detail">
      <div class="head"><div><a class="back" href="#hechas">← ${L("Todas las listas", "All lists")}</a><h1>${esc(nm(l.name))}</h1>
        <p>${L(`${unique(groups).length} objetos · aprox. `, `${unique(groups).length} items · approx. `)}${money(sumOf(groups))}</p></div>
        <div class="rl-tools">${houseSeg()}</div></div>
      <div class="cols right"><div class="rl-col">${variants}${groups.map(groupBox).join("")}</div>
        <aside class="box rl-act"><p class="note">${hint}</p>
          <button class="main" type="button" data-rl="copy" data-rl-key="copy">${L("Copiar para Agio", "Copy for Agio")}</button>
          <button type="button" data-rl="save" data-rl-key="save">${L("Guardar en mis listas", "Save to my lists")}</button>
          <p class="note">${L(`Precios aprox. del ${dateText()}.`, `Approx. prices of ${dateText()}.`)}</p>
          <p id="rl-msg" role="status"></p></aside></div></section>`;
  };

  const current = () => {
    const [, key] = location.hash.slice(1).split("/");
    return key ? READY_LISTS.find((x) => x.key === key) || null : null;
  };
  const isReady = () => /^#hechas(\/|$)/.test(location.hash);
  const markNav = () => document.querySelectorAll("#nav a").forEach((a) => (a.getAttribute("href") === "#listas" ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")));

  // Draws the page. The key of the control that was used stays focused, so the keyboard keeps its place.
  const paint = (focusKey) => {
    const view = $("#view");
    if (!view) return;
    const l = current();
    view.innerHTML = l ? detail(l) : gallery();
    markNav();
    if (focusKey) $(`[data-rl-key="${focusKey}"]`)?.focus({ preventScroll: true });
  };
  const say = (text) => { const m = $("#rl-msg"); if (m) m.textContent = text; };

  const copyList = async () => {
    const l = current();
    const text = readyDocument(l, lng(), state.variant);
    try {
      await navigator.clipboard.writeText(text);
      say(L("Copiado. Pégalo en Agio.", "Copied. Paste it into Agio."));
    } catch (err) {
      console.warn("ready lists: copy refused", err?.name);
      say(L("No se pudo copiar aquí. Selecciona el texto de abajo.", "Could not copy here. Select the text below."));
      if (!$(".rl-text")) $(".rl-act")?.insertAdjacentHTML("beforeend", `<textarea class="rl-text" readonly spellcheck="false" aria-label="${L("Texto para Agio", "Text for Agio")}">${esc(text)}</textarea>`);
      $(".rl-text")?.select();
    }
  };
  // The site's own lists (agio-web.lists) are read when the Lists page starts, so the page reloads on the Lists page.
  const saveList = () => {
    const l = current();
    const all = Array.isArray(store.get("lists", [])) ? store.get("lists", []) : [];
    const base = nm(l.name);
    let name = base;
    for (let n = 2; all.some((x) => x.name === name); n++) {
      const tail = ` (${n})`;
      name = [...base].slice(0, 30 - tail.length).join("") + tail;
    }
    const groups = groupsOf(l).map((g) => ({ name: nm(g.name), items: [...new Set(g.items.map((i) => i.id))] }));
    store.set("lists", [...all, { name, groups }]);
    location.hash = "#listas";
    location.reload();
  };

  const onClick = (e) => {
    const t = e.target.closest("[data-rl-house],[data-rl-filter],[data-rl-variant],[data-rl]");
    if (!t) return;
    if (t.dataset.rlHouse) { state.house = t.dataset.rlHouse; paint(t.dataset.rlKey); }
    else if (t.dataset.rlFilter) { state.filter = t.dataset.rlFilter; paint(t.dataset.rlKey); }
    else if (t.dataset.rlVariant) { state.variant = t.dataset.rlVariant; paint(t.dataset.rlKey); }
    else if (t.dataset.rl === "copy") copyList();
    else if (t.dataset.rl === "save") saveList();
  };
  const onInput = (e) => {
    if (e.target.id !== "rl-find") return;
    state.query = e.target.value;
    $("#rl-results").innerHTML = results();
  };

  // The Lists page gets the link; this page is drawn whenever its route is open and the view has no page of its own.
  const injectLink = () => {
    const row = $("#view .tool .head .row");
    if (!row || row.querySelector(".rl-to")) return;
    const a = document.createElement("a");
    a.className = "btn rl-to";
    a.href = "#hechas";
    a.textContent = L("Listas hechas", "Ready-made lists");
    row.append(a);
  };
  const check = () => {
    if (isReady()) { if (!$("#view .rl")) paint(); }
    else if (location.hash === "#listas") injectLink();
  };
  const view = $("#view");
  view.addEventListener("click", onClick);
  view.addEventListener("input", onInput);
  new MutationObserver(check).observe(view, { childList: true });
  check();
})();
