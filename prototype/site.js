{
  // Agio website prototype: home, lists, skins and auction house on the hash. Sample data in data.js. Texts are L(es, en).
  const $ = (s, root = document) => root.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const store = {
    get(k, or) { try { return JSON.parse(localStorage.getItem("agio-web." + k)) ?? or; } catch { return or; } },
    set(k, v) { try { localStorage.setItem("agio-web." + k, JSON.stringify(v)); } catch { /* private mode: not kept */ } },
  };
  let lang = store.get("lang", "es") === "en" ? "en" : "es";
  const L = (es, en) => (lang === "en" ? en : es);
  const VIEWS = ["inicio", "listas", "subasta", "skins"];
  let view = "inicio";

  const money = (c) => {
    const g = Math.floor(c / G), s = Math.floor((c % G) / S);
    return `<span class="money">${g ? `${g.toLocaleString(lang)}<i>${L("o", "g")}</i> ` : ""}${s || !g ? `${s}<i class="s">${L("p", "s")}</i>` : ""}</span>`;
  };
  const itemOf = (id) => ITEMS.find((i) => i.id === id);
  const GLYPH = {
    cloth: "M4 7l8-3 8 3v10l-8 3-8-3zM4 7l8 3 8-3M12 10v10", metal: "M3 17l3-8h12l3 8zM6 9l2 8M18 9l-2 8",
    herb: "M12 21V9M12 13C5 13 4 8 4 5c5 0 8 3 8 8zM12 10c0-4 3-7 8-7 0 4-2 8-8 8", potion: "M9 3h6M10 3v6l-5 9a2 2 0 002 3h10a2 2 0 002-3l-5-9V3M7 15h10",
    element: "M12 3c1 5 6 6 6 12a6 6 0 01-12 0c0-3 2-4 2-7 2 1 3 2 4 4 1-3 1-6 0-9z", enchant: "M12 3l2 7 7 2-7 2-2 7-2-7-7-2 7-2z",
    gem: "M7 4h10l4 6-9 10L3 10zM3 10h18M9 10l3 10 3-10", leather: "M8 3l4 3 4-3 1 5 4 3-4 3v6l-5-2-5 2v-6l-4-3 4-3z",
  };
  const icon = (i) => `<svg class="ic q${i.q}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="${GLYPH[i.cat]}"/></svg>`;
  const item = (i) => `${icon(i)}<span class="q${i.q}n">${esc(i[lang])}</span>`;

  let toastTimer;
  const toast = (text) => {
    const t = $("#toast");
    t.textContent = text;
    t.classList.add("on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("on"), 3200);
  };
  const copy = async (text, done) => {
    try { await navigator.clipboard.writeText(text); toast(done); }
    catch { toast(L("No se pudo copiar. Selecciona el texto y cópialo a mano.", "Could not copy. Select the text and copy it by hand.")); }
  };

  // ---- Skins ----
  const skinOf = (a) => ({ id: a[0], name: a[1], shape: a[2], b: a[3], p: a[4], p2: a[5], t: a[6], d: a[7], a: a[8], o: a[9], g: a[10] });
  const ALL = SKINS.map(skinOf);
  const RADIUS = { sobria: 6, recta: 1, redondeada: 14 };
  const shapeName = (s) => ({ sobria: L("Sobria", "Sober"), recta: L("Recta", "Square"), redondeada: L("Redondeada", "Rounded") })[s];
  const vars = (s) => ["b", "p", "p2", "t", "d", "a", "o", "g"].map((k) => `--${k}:${s[k]}`).join(";") + `;--r:${RADIUS[s.shape]}px`;
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const hex = (c) => "#" + c.map((x) => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, "0")).join("");
  const mix = (a, b, p) => hex(rgb(a).map((x, i) => x + (rgb(b)[i] - x) * p));
  const lum = (h) => { const [r, g, b] = rgb(h).map((x) => (x / 255 <= 0.03928 ? x / 255 / 12.92 : ((x / 255 + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  // The player chooses four colours; the others are calculated from them.
  const build = (m) => ({ id: "own", name: m.name, shape: m.shape, b: m.back, t: m.text, a: m.accent, p: mix(m.back, m.text, 0.05), p2: mix(m.back, m.text, 0.12), d: mix(m.text, m.back, 0.25), o: contrast(m.accent, "#101010") > contrast(m.accent, "#ffffff") ? "#101010" : "#ffffff", g: lum(m.back) > 0.3 ? "#176b3a" : "#6cd49a" });
  const code = (m) => JSON.stringify({ format: "agio-skin", version: 1, name: m.name, shape: m.shape, back: m.back, text: m.text, accent: m.accent });
  const fromSkin = (s) => ({ name: s.name, shape: s.shape, back: s.b.toLowerCase(), text: s.t.toLowerCase(), accent: s.a.toLowerCase() });
  const readSkin = (text) => {
    let o;
    try { o = JSON.parse(text); } catch { return null; }
    const ok = o && o.format === "agio-skin" && o.version === 1 && typeof o.name === "string" && o.name.trim() && o.name.length <= 30 && Object.hasOwn(RADIUS, o.shape) && ["back", "text", "accent"].every((k) => /^#[0-9a-f]{6}$/i.test(o[k]));
    return ok ? { name: o.name.trim(), shape: o.shape, back: o.back, text: o.text, accent: o.accent } : null;
  };

  const wnd = (s) => {
    const rows = [0, 2, 5, 6, 9].map((n, i) => `<div class="ln${i ? "" : " on"}"><span>${esc(ITEMS[n][lang])}</span><span>${money(ITEMS[n].min)}</span></div>`).join("");
    const offers = [[85, 98], [91, 105], [97, 112], [104, 120]].map(([p, c], i) => `<div class="ln"><span class="${p < 100 ? "g" : "d"}">${p}%</span><span>${20 * (i + 1)}</span><span>${money(c * S)}</span><span class="bt">${L("Comprar", "Buy")}</span></div>`).join("");
    return `<div class="wnd" data-shape="${s.shape}" style="${vars(s)}"><b>${L("Casa de subastas", "Auction House")}</b><div class="in"><div class="pn">${rows}</div><div class="pn"><div class="ln"><b>${esc(ITEMS[0][lang])}</b><span class="d">${L("7 días", "7 days")}</span></div><svg viewBox="0 0 300 74" preserveAspectRatio="none" aria-hidden="true"><path d="M0 24 40 18 80 27 120 15 160 21 200 12 250 20 300 9" fill="none" stroke="var(--a)" stroke-width="2"/><path d="M0 52 40 46 80 58 120 49 160 61 200 50 250 64 300 57" fill="none" stroke="var(--g)" stroke-width="2"/></svg>${offers}</div></div><div class="ft"><b>${L("Comprar", "Buy")}</b><span>${L("Vender", "Sell")}</span><span>${L("Mis subastas", "My auctions")}</span></div></div>`;
  };
  const dots = (list, on) => `<div class="dots">${list.map((s) => `<button type="button" class="dot" data-skin="${s.id}" style="${vars(s)}" aria-pressed="${s.id === on}" aria-label="${esc(s.name)}" title="${esc(s.name)}"><i></i></button>`).join("")}</div>`;

  // ---- Lists ----
  // As in the addon: a list holds items and named groups of items, with no amount and no maximum price.
  const SAMPLE = [
    { name: "Gemas", items: [12361, 12364], groups: [{ name: "Encantamiento", items: [12363, 16204, 16203] }] },
    { name: "Farmeo de telas", items: [], groups: [{ name: "Telas", items: [14047, 14227] }, { name: "Cueros", items: [8170] }] },
  ];
  const text = (v, or) => String(v || or).trim().slice(0, 60) || or;
  // Any stored or pasted list in the page's own shape: nested groups become groups of the list, unknown items are counted.
  const tidy = (l, miss = { n: 0 }) => {
    const seen = new Set();
    const ids = (a) => (Array.isArray(a) ? a : []).map((i) => i?.id ?? i).filter((id) => (itemOf(id) ? !seen.has(id) && seen.add(id) : (miss.n++, false)));
    const walk = (a, deep = 0) => (Array.isArray(a) && deep < 8 ? a.flatMap((g) => [{ name: text(g?.name, L("Grupo", "Group")), items: ids(g?.items) }, ...walk(g?.groups, deep + 1)]) : []);
    return { name: text(l?.name, L("Lista", "List")), items: ids(l?.items), groups: walk(l?.groups) };
  };
  let lists = store.get("lists", SAMPLE), cur = 0, gone = null, query = "", pasting = false;
  lists = (Array.isArray(lists) ? lists : SAMPLE).map((l) => tidy(l));
  const save = () => store.set("lists", lists);
  const count = (l) => l.items.length + l.groups.reduce((n, g) => n + g.items.length, 0);
  const has = (l, id) => l.items.includes(id) || l.groups.some((g) => g.items.includes(id));
  const drop = (l, id) => { for (const g of [l, ...l.groups]) g.items = g.items.filter((x) => x !== id); };
  const exportList = (l) => { const items = (a) => a.map((id) => ({ id })); return JSON.stringify({ format: "agio-lists", version: 1, lists: [{ name: l.name, items: items(l.items), groups: l.groups.map((g) => ({ name: g.name, items: items(g.items) })) }] }); };
  const readLists = (raw) => {
    let o;
    try { o = JSON.parse(raw); } catch { return null; }
    if (!o || o.format !== "agio-lists" || o.version !== 1 || !Array.isArray(o.lists)) return null;
    const miss = { n: 0 };
    return { out: o.lists.slice(0, 50).map((l) => tidy(l, miss)), skipped: miss.n };
  };
  const addTo = (id) => {
    if (!lists.length) lists.push({ name: L("Mi lista", "My list"), items: [], groups: [] });
    cur = Math.min(cur, lists.length - 1);
    const l = lists[cur];
    if (has(l, id)) return toast(L(`Ya está en «${l.name}».`, `Already in “${l.name}”.`));
    l.items.push(id);
    save();
    toast(L(`Agregado a «${l.name}».`, `Added to “${l.name}”.`));
  };

  // ---- Auction house ----
  const HOUSES = [["horde", "Horda", "Horde", 1], ["alliance", "Alianza", "Alliance", 1.06], ["neutral", "Neutral", "Neutral", 1.31]];
  let house = "horde", cat = "", find = "", picked = 14047;
  const factor = () => HOUSES.find((h) => h[0] === house)[3];
  const price = (i, k) => Math.round((i[k] * factor()) / S) * S;
  const series = (i, k, wave) => Array.from({ length: 14 }, (_, d) => price(i, k) * (1 + wave * Math.sin((d + (i.id % 7)) * 1.3) + 0.03 * Math.cos(d * 2.1 + i.id) * (d < 13)));
  const chart = (i) => {
    const m = series(i, "mkt", 0.05), n = series(i, "min", 0.06);
    m[13] = price(i, "mkt"); n[13] = price(i, "min");
    const hi = Math.max(...m, ...n) * 1.04, lo = Math.min(...m, ...n) * 0.92;
    const line = (v) => v.map((x, d) => `${d ? "L" : "M"}${(d * 300) / 13} ${140 - ((x - lo) / (hi - lo)) * 130}`).join("");
    return `<svg class="chart" viewBox="0 0 300 150" preserveAspectRatio="none" role="img" aria-label="${L("Mercado y mínimo de los últimos 14 días", "Market and minimum of the last 14 days")}"><path d="${line(m)}" fill="none" stroke="var(--acc)" stroke-width="2" vector-effect="non-scaling-stroke"/><path d="${line(n)}" fill="none" stroke="var(--good)" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`;
  };

  let heroSkin = "noche", mine = store.get("skin", null), style = "all";
  mine = (mine && readSkin(code(mine))) || { name: "Mi skin", shape: "redondeada", back: "#1a1626", text: "#f4f0fa", accent: "#f2a65a" };

  const PAGES = {
    inicio: () => `
      <section class="band hero"><div>
        <h1>${L("Compra, vende y lleva tus cuentas en la subasta", "Buy, sell and keep your accounts at the auction house")}</h1>
        <p>${L("Agio es un addon para World of Warcraft: Forever. Reúne precios, listas de compra, correo y contabilidad en una misma ventana.", "Agio is an addon for World of Warcraft: Forever. It brings prices, buy lists, mail and accounting into one window.")}</p>
        <div class="row"><button class="main" type="button" disabled>${L("Descarga próximamente", "Download coming soon")}</button><a class="btn" href="#listas">${L("Crear una lista", "Make a list")}</a></div>
        <div><p class="note">${L("Prueba los colores que trae:", "Try its built-in colours:")}</p>${dots(ALL.filter((s) => BUILT_IN.includes(s.id)), heroSkin)}</div>
      </div><div id="heroWnd">${wnd(ALL.find((s) => s.id === heroSkin))}</div></section>
      <section class="band feat"><h2>${L("Qué hace Agio dentro del juego", "What Agio does in the game")}</h2><ul>${[
        [L("Comprar con contexto", "Buy with context"), L("Cada oferta muestra cuánto cuesta frente al precio de mercado.", "Each offer shows its price against the market.")],
        [L("Vender", "Sell"), L("Ves la competencia y lo que recibirás después de la comisión.", "See the competition and what you get after the fee.")],
        [L("Listas de compra", "Buy lists"), L("Tus objetos ordenados en grupos, con su precio mínimo y su % de mercado.", "Your items in groups, with their lowest price and % of market.")],
        [L("Contabilidad", "Accounting"), L("Ventas, compras, depósitos y oro de tus personajes.", "Sales, purchases, deposits and gold of your characters.")],
        [L("Correo", "Mail"), L("Recoge lo vendido y lo comprado sin abrir carta por carta.", "Collect sales and purchases without opening each letter.")],
        [L("Profesiones y farmeo", "Professions and farming"), L("Cuánto cuesta fabricar y cuánto vale lo que juntas.", "What crafting costs and what your loot is worth.")],
      ].map(([h, p]) => `<li><h3>${h}</h3><p>${p}</p></li>`).join("")}</ul></section>
      <section class="band copper split"><div><h2>${L("Prepara tus listas fuera del juego", "Prepare your lists outside the game")}</h2><p>${L("Ármalas aquí con precios a la vista, copia el texto y pégalo en Agio. No necesitas una cuenta.", "Build them here with prices in view, copy the text and paste it into Agio. No account needed.")}</p><a class="btn" href="#subasta">${L("Ver la subasta", "Browse the auction house")}</a></div>
        <div><h2>${L("Haz tu propia skin", "Make your own skin")}</h2><p>${L("Elige una forma y tres colores. Agio calcula el resto y te avisa si algo se lee mal.", "Choose a shape and three colours. Agio works out the rest and warns you if something is hard to read.")}</p><a class="btn" href="#skins">${L("Abrir el editor", "Open the editor")}</a></div></section>
      <section class="band split"><div><h2>Agio Sync</h2><p>${L("Una aplicación opcional para Windows que trae precios más recientes al addon. Agio funciona sin ella, con lo que ves en tu propia subasta.", "An optional Windows app that brings fresher prices to the addon. Agio works without it, using what you see at your own auction house.")}</p></div>
        <div><h2>${L("Preguntas", "Questions")}</h2>${[
          [L("¿Agio compra o vende solo?", "Does Agio buy or sell by itself?"), L("No. Cada compra y cada publicación necesita tu clic.", "No. Every purchase and every posting needs your click.")],
          [L("¿Cómo paso una lista de la página al juego?", "How do I take a list into the game?"), L("Copias su texto aquí y lo pegas en Agio, en la opción de importar listas.", "Copy its text here and paste it into Agio, in the import option of the lists.")],
          [L("¿Los precios de la página son en vivo?", "Are the prices on this site live?"), L("No. Son los últimos conocidos, y siempre verás de cuándo son.", "No. They are the last known ones, and you always see how old they are.")],
        ].map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join("")}</div></section>`,

    listas: () => {
      const l = lists[cur];
      const line = (id, at) => {
        const i = itemOf(id), pct = Math.round((i.min / i.mkt) * 100);
        const move = l.groups.length ? `<select data-move="${id}" id="move${id}" aria-label="${L("Mover a un grupo", "Move to a group")}: ${esc(i[lang])}"><option value="-1">${L("Sin grupo", "No group")}</option>${l.groups.map((g, n) => `<option value="${n}"${n === at ? " selected" : ""}>${esc(g.name)}</option>`).join("")}</select>` : "";
        return `<tr><td><span class="it">${item(i)}</span></td><td>${money(i.min)}</td><td class="${pct <= 100 ? "good" : "bad"}">${pct}%</td><td class="hide-s mv">${move}</td><td><button class="quiet" type="button" data-del="${id}" aria-label="${L("Quitar", "Remove")} ${esc(i[lang])}">×</button></td></tr>`;
      };
      const hits = query ? ITEMS.filter((i) => i[lang].toLowerCase().includes(query.toLowerCase())).slice(0, 6) : [];
      return `<section class="band tool"><div class="head"><div><h1>${L("Listas de compra", "Buy lists")}</h1><p>${L("Se guardan en este navegador. Precios de ejemplo.", "Saved in this browser. Sample prices.")}</p></div>
        <div class="row"><button type="button" data-do="paste">${L("Importar", "Import")}</button><button type="button" data-do="new">${L("Lista nueva", "New list")}</button></div></div>
        ${pasting ? `<div class="box"><label for="listText">${L("Pega el texto exportado desde Agio", "Paste the text exported from Agio")}<textarea id="listText" spellcheck="false" placeholder='{"format":"agio-lists","version":1,...}'></textarea></label><div class="row"><button class="main" type="button" data-do="import">${L("Importar", "Import")}</button><button class="quiet" type="button" data-do="paste">${L("Cancelar", "Cancel")}</button></div></div>` : ""}
        ${gone ? `<div class="row"><p>${L(`Eliminaste «${esc(gone.list.name)}».`, `You deleted “${esc(gone.list.name)}”.`)}</p><button type="button" data-do="undo">${L("Deshacer", "Undo")}</button></div>` : ""}
        <div class="cols"><div class="pick">${lists.map((x, n) => `<button type="button" data-list="${n}" aria-pressed="${n === cur}"><span>${esc(x.name)}</span><small>${count(x)}</small></button>`).join("")}</div>
        ${l ? `<div class="box"><div class="row"><label for="listName" style="flex:1 1 220px">${L("Nombre", "Name")}<input id="listName" maxlength="60" value="${esc(l.name)}"></label><label for="search" style="flex:1 1 220px">${L("Agregar un objeto", "Add an item")}<input id="search" type="search" value="${esc(query)}" placeholder="${L("Escribe su nombre", "Type its name")}" autocomplete="off"></label></div>
          <div class="found" id="hits">${hits.map((i) => `<button type="button" data-add="${i.id}">${item(i)}</button>`).join("")}</div>
          ${count(l) || l.groups.length ? `<table><thead><tr><th>${L("Objeto", "Item")}</th><th>${L("Mínimo", "Lowest")}</th><th>${L("% mercado", "% market")}</th><th class="hide-s">${l.groups.length ? L("Grupo", "Group") : ""}</th><th></th></tr></thead><tbody>${l.items.map((id) => line(id, -1)).join("")}${l.groups.map((g, n) => `<tr class="grp"><td colspan="5"><div class="row"><input id="grp${n}" data-group="${n}" maxlength="60" value="${esc(g.name)}" aria-label="${L("Nombre del grupo", "Group name")}"><small>${g.items.length}</small><button class="quiet" type="button" data-ungroup="${n}">${L("Quitar grupo", "Remove group")}</button></div></td></tr>${g.items.map((id) => line(id, n)).join("")}`).join("")}</tbody></table>` : `<p>${L("La lista está vacía. Busca un objeto o agrégalo desde la subasta.", "This list is empty. Search for an item or add one from the auction house.")}</p>`}
          <div class="row"><button type="button" data-do="group">${L("Grupo nuevo", "New group")}</button><button class="main" type="button" data-do="copy" style="margin-left:auto"${count(l) ? "" : " disabled"}>${L("Copiar para Agio", "Copy for Agio")}</button><button type="button" data-do="link"${count(l) ? "" : " disabled"}>${L("Copiar enlace", "Copy link")}</button></div>
          <div class="row"><button class="quiet" type="button" data-do="drop">${L("Eliminar lista", "Delete list")}</button></div></div>` : `<div class="box"><p>${L("Todavía no tienes listas. Crea una o importa las de Agio.", "You have no lists yet. Make one or import yours from Agio.")}</p></div>`}</div></section>`;
    },

    subasta: () => {
      const rows = ITEMS.filter((i) => (!cat || i.cat === cat) && i[lang].toLowerCase().includes(find.toLowerCase()));
      const p = itemOf(picked), pct = Math.round((p.min / p.mkt) * 100);
      return `<section class="band tool"><div class="head"><div><h1>${L("Subasta", "Auction house")}</h1><p>${L("Últimos precios conocidos: ejemplo de hace 40 minutos. Aquí no se compra.", "Last known prices: a sample from 40 minutes ago. Nothing is bought here.")}</p></div>
        <div class="seg" role="group" aria-label="${L("Casa", "House")}">${HOUSES.map((h) => `<button type="button" data-house="${h[0]}" aria-pressed="${h[0] === house}">${L(h[1], h[2])}</button>`).join("")}</div></div>
        <div class="cols right"><div class="box"><div class="row"><label for="find" style="flex:2 1 220px">${L("Buscar", "Search")}<input id="find" type="search" value="${esc(find)}" autocomplete="off"></label><label for="cat" style="flex:1 1 160px">${L("Categoría", "Category")}<select id="cat"><option value="">${L("Todas", "All")}</option>${CATS.map((c) => `<option value="${c[0]}"${c[0] === cat ? " selected" : ""}>${L(c[1], c[2])}</option>`).join("")}</select></label></div>
          ${rows.length ? `<table><thead><tr><th>${L("Objeto", "Item")}</th><th>${L("Mínimo", "Lowest")}</th><th class="hide-s">${L("Mercado", "Market")}</th><th class="hide-s">${L("En venta", "On sale")}</th><th></th></tr></thead><tbody>${rows.map((i) => `<tr class="${i.id === picked ? "sel" : ""}"><td><button class="it" type="button" data-pick="${i.id}">${item(i)}</button></td><td>${money(price(i, "min"))}</td><td class="hide-s">${money(price(i, "mkt"))}</td><td class="hide-s">${i.vol.toLocaleString(lang)}</td><td><button type="button" data-tolist="${i.id}" aria-label="${L("Agregar a la lista", "Add to list")}: ${esc(i[lang])}">+</button></td></tr>`).join("")}</tbody></table>` : `<p>${L("Ningún objeto coincide.", "No item matches.")}</p>`}</div>
        <aside class="box" id="detail"><div class="it">${icon(p)}<h2 style="font-size:22px">${esc(p[lang])}</h2></div><div><span class="big">${money(price(p, "min"))}</span><p class="good">${pct}% ${L("del precio de mercado", "of the market price")}</p></div>${chart(p)}<p class="note"><span style="color:var(--acc)">${L("Mercado", "Market")}</span> · <span class="good">${L("Mínimo", "Lowest")}</span> · ${L("últimos 14 días", "last 14 days")}</p>
          <dl><dt>${L("Mercado", "Market")}</dt><dd>${money(price(p, "mkt"))}</dd><dt>${L("En venta", "On sale")}</dt><dd>${p.vol.toLocaleString(lang)}</dd></dl><button class="main" type="button" data-tolist="${p.id}">${lists[cur] ? L(`Agregar a «${esc(lists[cur].name)}»`, `Add to “${esc(lists[cur].name)}”`) : L("Agregar a una lista", "Add to a list")}</button></aside></div></section>`;
    },

    skins: () => {
      const s = build(mine), c1 = contrast(mine.text, s.p2), c2 = contrast(mine.accent, mine.back), ok = c1 >= 4.5 && c2 >= 3;
      const shown = ALL.filter((x) => style === "all" || x.shape === style);
      const card = (x) => `<div style="${vars(x)}"><div class="mini" aria-hidden="true"><span><i></i><i></i><i></i></span><span><i></i><i class="g"></i><i class="a"></i></span></div><div class="row"><h3 style="margin-right:auto">${esc(x.name)}</h3><button type="button" data-copyskin="${x.id}">${L("Copiar", "Copy")}</button><button class="quiet" type="button" data-edit="${x.id}">${L("Editar", "Edit")}</button></div></div>`;
      const inside = shown.filter((x) => BUILT_IN.includes(x.id)), more = shown.filter((x) => !BUILT_IN.includes(x.id));
      return `<section class="band tool"><div class="head"><div><h1>Skins</h1><p>${L("Elige tres colores y una forma. Copia el texto y pégalo en Configuración > Apariencia.", "Choose three colours and a shape. Copy the text and paste it in Settings > Appearance.")}</p></div></div>
        <div class="cols right"><div id="skinWnd">${wnd(s)}</div><div class="box"><label for="skName">${L("Nombre", "Name")}<input id="skName" maxlength="30" value="${esc(mine.name)}"></label>
          <div class="seg" role="group" aria-label="${L("Forma", "Shape")}">${Object.keys(RADIUS).map((k) => `<button type="button" data-shape="${k}" aria-pressed="${k === mine.shape}" style="flex:1;padding-inline:8px">${shapeName(k)}</button>`).join("")}</div>
          ${[["back", L("Fondo", "Background")], ["text", L("Texto", "Text")], ["accent", L("Acento", "Accent")]].map(([k, n]) => `<label for="sk-${k}" style="display:flex;align-items:center;gap:12px"><input id="sk-${k}" data-col="${k}" type="color" value="${mine[k]}">${n}</label>`).join("")}
          <p id="skOk" class="${ok ? "good" : "bad"}">${ok ? L("Se lee bien.", "Easy to read.") : L("Cuesta leerla: separa más el fondo del texto o del acento.", "Hard to read: move the background away from the text or the accent.")}</p>
          <button class="main" type="button" data-do="skcopy">${L("Copiar para Agio", "Copy for Agio")}</button>
          <details><summary>${L("Importar una skin", "Import a skin")}</summary><label for="skText">${L("Pega su texto", "Paste its text")}<textarea id="skText" spellcheck="false"></textarea></label><p><button type="button" data-do="skimport" style="margin-top:10px">${L("Importar", "Import")}</button></p></details></div></div></section>
        <section class="band feat"><div class="head"><h2>${L("Colección de Agio", "The Agio collection")}</h2><div class="seg" role="group" aria-label="${L("Forma", "Shape")}">${["all", ...Object.keys(RADIUS)].map((k) => `<button type="button" data-style="${k}" aria-pressed="${k === style}" style="padding-inline:10px">${k === "all" ? L("Todas", "All") : shapeName(k)}</button>`).join("")}</div></div>
          <h3>${L("Vienen con el addon", "Included in the addon")}</h3><div class="gal">${inside.map(card).join("")}</div>
          <h3>${L("Para importar", "To import")}</h3><div class="gal">${more.map(card).join("")}</div></section>`;
    },
  };

  const draw = (keep) => {
    const f = keep && document.activeElement?.id, el = f && document.activeElement;
    let at = null;
    try { at = el ? el.selectionStart : null; } catch { /* number fields have no selection */ }
    document.documentElement.lang = lang;
    $("#nav").innerHTML = VIEWS.map((v) => `<a href="#${v}"${v === view ? ' aria-current="page"' : ""}>${{ inicio: L("Inicio", "Home"), listas: L("Listas", "Lists"), subasta: L("Subasta", "Auctions"), skins: "Skins" }[v]}</a>`).join("");
    document.querySelectorAll("[data-lang]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.lang === lang));
    $("#view").innerHTML = PAGES[view]();
    $("#foot").innerHTML = `<p>${L("Agio no está afiliado con Blizzard Entertainment ni respaldado por ella.", "Agio is not affiliated with or endorsed by Blizzard Entertainment.")}</p><p>${L("Prototipo: precios y ofertas inventados", "Prototype: invented prices and offers")} · © ${new Date().getFullYear()} Agio</p>`;
    const back = f && document.getElementById(f);
    if (back) { back.focus({ preventScroll: true }); try { if (at !== null) back.setSelectionRange(at, at); } catch { /* same */ } }
  };
  const route = () => {
    const h = location.hash.slice(1);
    view = VIEWS.includes(h) ? h : "inicio";
    draw();
    scrollTo(0, 0);
  };

  document.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const d = b.dataset;
    if (d.lang) { lang = d.lang; store.set("lang", lang); draw(); }
    else if (d.skin) { heroSkin = d.skin; $("#heroWnd").innerHTML = wnd(ALL.find((s) => s.id === heroSkin)); document.querySelectorAll("[data-skin]").forEach((x) => x.setAttribute("aria-pressed", x === b)); }
    else if (d.list) { cur = +d.list; query = ""; draw(); }
    else if (d.add) { addTo(+d.add); query = ""; draw(); $("#search")?.focus(); }
    else if (d.del) { drop(lists[cur], +d.del); save(); draw(); }
    else if (d.ungroup) { const l = lists[cur]; l.items.push(...l.groups.splice(+d.ungroup, 1)[0].items); save(); draw(); toast(L("Sus objetos quedan en la lista.", "Its items stay in the list.")); }
    else if (d.do === "group") { const l = lists[cur]; l.groups.push({ name: L("Grupo", "Group"), items: [] }); save(); draw(); $(`#grp${l.groups.length - 1}`).select(); }
    else if (d.tolist) { addTo(+d.tolist); draw(); }
    else if (d.pick) { picked = +d.pick; draw(); if (innerWidth <= 1000) $("#detail").scrollIntoView({ block: "start" }); }
    else if (d.house) { house = d.house; draw(); }
    else if (d.shape) { mine.shape = d.shape; store.set("skin", mine); draw(); }
    else if (d.style) { style = d.style; const y = scrollY; draw(); scrollTo(0, y); }
    else if (d.copyskin) { const s = ALL.find((x) => x.id === d.copyskin); copy(code(fromSkin(s)), L(`«${s.name}» copiada. Pégala en Agio.`, `“${s.name}” copied. Paste it into Agio.`)); }
    else if (d.edit) { mine = fromSkin(ALL.find((x) => x.id === d.edit)); store.set("skin", mine); draw(); scrollTo(0, 0); }
    else if (d.do === "paste") { pasting = !pasting; draw(); $("#listText")?.focus(); }
    else if (d.do === "new") { lists.push({ name: L("Lista nueva", "New list"), items: [], groups: [] }); cur = lists.length - 1; gone = null; save(); draw(); $("#listName").select(); }
    else if (d.do === "drop") { gone = { at: cur, list: lists[cur] }; lists.splice(cur, 1); cur = Math.max(0, cur - 1); save(); draw(); }
    else if (d.do === "undo") { lists.splice(gone.at, 0, gone.list); cur = gone.at; gone = null; save(); draw(); }
    else if (d.do === "copy") copy(exportList(lists[cur]), L("Lista copiada. Pégala en Agio.", "List copied. Paste it into Agio."));
    else if (d.do === "link") copy("https://agioah.com/listas#" + btoa(String.fromCharCode(...new TextEncoder().encode(exportList(lists[cur])))), L("Enlace de ejemplo copiado: funcionará cuando la página esté en línea.", "Sample link copied: it will work once the site is live."));
    else if (d.do === "import") {
      const r = readLists($("#listText").value);
      if (!r || !r.out.length) return toast(L("Ese texto no es una lista de Agio.", "That text is not an Agio list."));
      cur = lists.length; lists.push(...r.out); pasting = false; save(); draw();
      toast(r.skipped ? L(`Listas importadas: ${r.out.length}. Objetos fuera de los datos de ejemplo: ${r.skipped}.`, `Lists imported: ${r.out.length}. Items outside the sample data: ${r.skipped}.`) : L(`Listas importadas: ${r.out.length}.`, `Lists imported: ${r.out.length}.`));
    }
    else if (d.do === "skcopy") copy(code({ ...mine, name: mine.name.trim() || "Agio" }), L("Skin copiada. Pégala en Agio.", "Skin copied. Paste it into Agio."));
    else if (d.do === "skimport") { const s = readSkin($("#skText").value); if (!s) return toast(L("Ese texto no es una skin de Agio.", "That text is not an Agio skin.")); mine = s; store.set("skin", mine); draw(); toast(L("Skin importada.", "Skin imported.")); }
  });
  document.addEventListener("input", (e) => {
    const t = e.target, d = t.dataset;
    if (t.id === "listName") { lists[cur].name = t.value; save(); $(`[data-list="${cur}"] span`).textContent = t.value; }
    else if (t.id === "search") { query = t.value; draw(true); }
    else if (t.id === "find") { find = t.value; draw(true); }
    else if (t.id === "cat") { cat = t.value; draw(true); }
    else if (d.group) { lists[cur].groups[d.group].name = t.value; save(); }
    else if (t.id === "skName") { mine.name = t.value; store.set("skin", mine); }
    else if (d.col) { mine[d.col] = t.value; store.set("skin", mine); $("#skinWnd").innerHTML = wnd(build(mine)); }
  });
  // The colour window stays open while it is dragged: the readability line is redrawn when the choice ends.
  document.addEventListener("change", (e) => {
    const d = e.target.dataset;
    if (d.move) { const l = lists[cur]; drop(l, +d.move); (l.groups[e.target.value] || l).items.push(+d.move); save(); draw(true); }
    else if (d.col || d.group) draw(true);
  });
  addEventListener("hashchange", route);
  route();
}
