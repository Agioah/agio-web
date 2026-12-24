{
  // The whole site: every page. The prototype runs it with its sample data; the public build (scripts/build.mjs) with real data.
  const FULL = typeof __FULL__ === "undefined" || __FULL__;
  // LIVE is the public site: the Lists and Auction pages read the price files in /data/, and the pages are real addresses.
  const LIVE = typeof __LIVE__ !== "undefined" && __LIVE__;
  // AUCTION is the switch of the Auction page: scripts/build.mjs sets it for the public site; the prototype always has it.
  const AUCTION = typeof __AUCTION__ === "undefined" || __AUCTION__;
  // Agio website prototype: home, lists, skins and auction house on the hash. Sample data in data.js. Texts are L(es, en).
  const $ = (s, root = document) => root.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const store = {
    get(k, or) { try { return JSON.parse(localStorage.getItem("agio-web." + k)) ?? or; } catch { return or; } },
    set(k, v) { try { localStorage.setItem("agio-web." + k, JSON.stringify(v)); } catch { /* private mode: not kept */ } },
  };
  // The public page starts in Spanish for Spanish browsers and in English for the rest; the prototype starts in Spanish.
  // The visitor may choose another one in the header's list; "auto" (the default) goes back to this rule.
  const LANGS = ["es", "en"];
  const autoLang = () => (!LIVE || (navigator.language || "").toLowerCase().startsWith("es") ? "es" : "en");
  let langPick = store.get("lang", "auto");
  if (!LANGS.includes(langPick)) langPick = "auto";
  let lang = langPick === "auto" ? autoLang() : langPick;
  const L = (es, en) => (lang === "en" ? en : es);
  const VIEWS = FULL ? ["inicio", "listas", ...(AUCTION ? ["subasta"] : []), "skins"] : ["inicio"];
  let view = "inicio";

  // The whole price, as in the addon: from the first coin that counts down to the copper ("95g 00s 00c", "4s 48c", "7c").
  const money = (c) => {
    const n = Math.max(0, Math.round(c)), g = Math.floor(n / G), s = Math.floor((n % G) / S), k = n % S;
    const two = (v, first) => (first ? String(v) : String(v).padStart(2, "0"));
    return `<span class="money">${g ? `${g.toLocaleString(lang)}<i>g</i> ` : ""}${g || s ? `${two(s, !g)}<i class="s">s</i> ` : ""}${two(k, !g && !s)}<i class="c">c</i></span>`;
  };
  // The sample item of the prototype and of the home's example windows. The Lists and Auction pages use itemOf, which reads the catalogue.
  const sampleOf = (id) => ITEMS.find((i) => i.id === id) || (typeof READY_ITEMS !== "undefined" ? READY_ITEMS.get(id) : undefined);
  const itemOf = (id) => (LIVE ? liveItem(id) : sampleOf(id));
  const GLYPH = {
    cloth: "M4 7l8-3 8 3v10l-8 3-8-3zM4 7l8 3 8-3M12 10v10", metal: "M3 17l3-8h12l3 8zM6 9l2 8M18 9l-2 8",
    herb: "M12 21V9M12 13C5 13 4 8 4 5c5 0 8 3 8 8zM12 10c0-4 3-7 8-7 0 4-2 8-8 8", potion: "M9 3h6M10 3v6l-5 9a2 2 0 002 3h10a2 2 0 002-3l-5-9V3M7 15h10",
    element: "M12 3c1 5 6 6 6 12a6 6 0 01-12 0c0-3 2-4 2-7 2 1 3 2 4 4 1-3 1-6 0-9z", enchant: "M12 3l2 7 7 2-7 2-2 7-2-7-7-2 7-2z",
    gem: "M7 4h10l4 6-9 10L3 10zM3 10h18M9 10l3 10 3-10", leather: "M8 3l4 3 4-3 1 5 4 3-4 3v6l-5-2-5 2v-6l-4-3 4-3z",
    generic: "M5 5h14v14H5z",
  };
  // The generic drawing of an item: the same frame as an icon of the game.
  const drawing = (i) => `<svg class="ic q${i.q}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="${GLYPH[i.cat] || GLYPH.generic}"/></svg>`;
  // The real icons of the game (issue #276) come in sheets of up to a hundred, by category (ICON_SHEETS, made by the
  // build from scripts/icon-sheets.json; the first one is the home's own, for the sample items), so a page downloads two or three images and not one per item. Each icon is a window on its
  // sheet: the svg's viewBox shows one cell. ICON_BASE is the build's constant; the prototype has no sheets and draws the
  // items generically, as does an item with no icon or whose sheet failed. SAMPLE_ICONS maps the sample items to their icons.
  const ICON_BASE = typeof __ICON_BASE__ !== "undefined" ? __ICON_BASE__ : "";
  const SAMPLE_ICON = typeof SAMPLE_ICONS !== "undefined" ? SAMPLE_ICONS : new Map();
  const SHEETS = typeof ICON_SHEETS !== "undefined" ? ICON_SHEETS : { columns: 1, cell: 1, sheets: [] };
  const placesOf = (from, to) => new Map(SHEETS.sheets.slice(from, to).flatMap(([, icons], n) => icons.map((fdid, at) => [fdid, [from + n, at]])));
  const homePlace = placesOf(0, 1), iconPlace = placesOf(1);
  const sheetFailed = new Set();
  const RETRY_MS = 15000;
  const icon = (i) => {
    const place = ICON_BASE && (i.icon ? iconPlace.get(i.icon) : homePlace.get(SAMPLE_ICON.get(i.id)));
    if (!place || sheetFailed.has(place[0])) return drawing(i);
    const [n, at] = place, [name, icons] = SHEETS.sheets[n], c = SHEETS.cell;
    const x = (at % SHEETS.columns) * c, y = Math.floor(at / SHEETS.columns) * c;
    return `<svg class="ic real q${i.q}" viewBox="${x} ${y} ${c} ${c}" aria-hidden="true"><image href="${ICON_BASE}${name}.webp" width="${SHEETS.columns * c}" height="${Math.ceil(icons.length / SHEETS.columns) * c}" data-sheet="${n}" data-q="${i.q}" data-cat="${GLYPH[i.cat] ? i.cat : "generic"}"/></svg>`;
  };
  // A sheet that failed: its icons are swapped for the generic drawing, with the same frame, and a later redraw asks again.
  document.addEventListener("error", (e) => {
    const img = e.target;
    if (!(img instanceof SVGImageElement) || !img.dataset.sheet) return;
    const n = Number(img.dataset.sheet);
    if (!sheetFailed.has(n)) {
      sheetFailed.add(n);
      setTimeout(() => sheetFailed.delete(n), RETRY_MS);
    }
    const box = document.createElement("template");
    box.innerHTML = drawing({ q: img.dataset.q, cat: img.dataset.cat });
    img.closest("svg")?.replaceWith(box.content.firstElementChild);
  }, true);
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
  const RADIUS = { sobria: 4, recta: 1, redondeada: 10 }; // the addon's own corners; the rest of each shape is in site.css
  const shapeName = (s) => ({ sobria: L("Sobria", "Sober"), recta: L("Recta", "Square"), redondeada: L("Redondeada", "Rounded") })[s];
  const vars = (s) => ["b", "p", "p2", "t", "d", "a", "o", "g"].map((k) => `--${k}:${s[k]}`).join(";") + `;--r:${RADIUS[s.shape]}px`;
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const hex = (c) => "#" + c.map((x) => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, "0")).join("");
  const mix = (a, b, p) => hex(rgb(a).map((x, i) => x + (rgb(b)[i] - x) * p));
  const lum = (h) => { const [r, g, b] = rgb(h).map((x) => (x / 255 <= 0.04045 ? x / 255 / 12.92 : ((x / 255 + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  // The addon's rule for an imported skin (SkinFormat.Validate): a name of 1 to 30 characters without control characters, and a
  // text that reads on its back (contrast 4.5 or more). A skin that fails it is not offered for copy on the public site.
  const importable = (s) => { const name = String(s.name ?? ""), n = [...name.trim()].length; return n >= 1 && n <= 30 && !/[\u0000-\u001f]/.test(name) && contrast(s.text, s.back) >= 4.5; };
  // The player chooses four colours; the others are calculated from them.
  const build = (m) => ({ id: "own", name: m.name, shape: m.shape, b: m.back, t: m.text, a: m.accent, p: mix(m.back, m.text, 0.05), p2: mix(m.back, m.text, 0.12), d: mix(m.text, m.back, 0.25), o: contrast(m.accent, "#101010") > contrast(m.accent, "#ffffff") ? "#101010" : "#ffffff", g: lum(m.back) > 0.3 ? "#176b3a" : "#6cd49a" });
  const code = (m) => JSON.stringify({ format: "agio-skin", version: 1, name: m.name, shape: m.shape, back: m.back, text: m.text, accent: m.accent });
  const fromSkin = (s) => ({ name: s.name, shape: s.shape, back: s.b.toLowerCase(), text: s.t.toLowerCase(), accent: s.a.toLowerCase() });
  const readSkin = (text) => {
    let o;
    try { o = JSON.parse(text); } catch { return null; }
    // The addon's reader (Theme.SkinFormat): exactly the seven fields, the size, the shape, valid colours and a readable text.
    const keys = o && typeof o === "object" ? Object.keys(o).sort().join() : "";
    if (keys !== "accent,back,format,name,shape,text,version" || o.format !== "agio-skin" || o.version !== 1 || typeof o.name !== "string") return null;
    if (!Object.hasOwn(RADIUS, o.shape) || !["back", "text", "accent"].every((k) => /^#[0-9a-f]{6}$/i.test(o[k]))) return null;
    if (new TextEncoder().encode(text.trim()).length > 400) return null;
    const s = { name: o.name.trim(), shape: o.shape, back: o.back.toLowerCase(), text: o.text.toLowerCase(), accent: o.accent.toLowerCase() };
    return importable(s) ? s : null;
  };

  // The menu position of the sample window: the addon's three choices, in its order (welcome.js NAVS). It is one choice for
  // the whole page, kept in the browser; it is not part of a skin.
  const NAVS = [["tabs", "Pestañas abajo", "Bottom tabs"], ["side", "Barra lateral", "Side bar"], ["rail", "Barra de iconos", "Icon bar"]];
  let navPos = (() => { const v = store.get("nav", "tabs"); return NAVS.some((x) => x[0] === v) ? v : "tabs"; })();
  // Items of the window's menu: icon, name, and the shorter name of the icon bar.
  const navItems = () => [["cart", L("Comprar", "Buy"), L("Comprar", "Buy")], ["tag", L("Vender", "Sell"), L("Vender", "Sell")], ["target", "Sniper", "Sniper"], ["gavel", L("Mis subastas", "My auctions"), L("Subastas", "Auctions")]];
  // The stroke icons of the addon (app.js).
  const NAV_ICON = { cart: '<path d="M3 4h2l2.2 10.5h10.6L20 7H6.3"/><circle cx="9" cy="19" r="1.4"/><circle cx="17" cy="19" r="1.4"/>', tag: '<path d="M3 12V4h8l9 9-8 8z"/><circle cx="7.5" cy="8.5" r="1.3"/>', target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>', gavel: '<path d="M14 4l6 6M11 7l6 6M12.5 5.5l-6 6 3 3 6-6M8 13l-5 5 2 2 5-5M13 20h8"/>' };
  const navIcon = (k) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${NAV_ICON[k]}</svg>`;
  const menuRow = () => `<div class="menu-row"><p class="note">${L("Menús", "Menus")}</p><div class="seg wide menu" role="group" aria-label="${L("Menús", "Menus")}">${NAVS.map(([k, es, en]) => `<button type="button" data-nav="${k}" aria-pressed="${k === navPos}">${L(es, en)}</button>`).join("")}</div></div>`;

  const wnd = (s) => {
    const rows = [0, 2, 5, 6, 9].map((n, i) => `<div class="ln${i ? "" : " on"}"><span>${esc(ITEMS[n][lang])}</span><span>${money(ITEMS[n].min)}</span></div>`).join("");
    const offers = [[85, 98], [91, 105], [97, 112], [104, 120]].map(([p, c], i) => `<div class="ln"><span class="${p < 100 ? "g" : "d"}">${p}%</span><span>${20 * (i + 1)}</span><span>${money(c * S)}</span><span class="bt">${L("Comprar", "Buy")}</span></div>`).join("");
    const nav = (pos) => `<nav class="wnav ${pos}" aria-hidden="true">${navItems().map(([ic, name, short], i) => `<span class="${i ? "" : "on"}">${pos === "tabs" ? "" : navIcon(ic)}${pos === "rail" ? short : name}</span>`).join("")}</nav>`;
    return `<div class="wnd" data-shape="${s.shape}" data-menu="${navPos}" data-css="${vars(s)}"><b><i class="lg">A</i>${L("Casa de subastas", "Auction House")}</b><div class="wbody">${navPos === "tabs" ? "" : nav(navPos)}<div class="wmain"><div class="in"><div class="pn">${rows}</div><div class="pn"><div class="ln"><b>${esc(ITEMS[0][lang])}</b><span class="d">${L("7 días", "7 days")}</span></div><svg class="wchart" viewBox="0 0 300 74" preserveAspectRatio="none" aria-hidden="true"><path class="area" d="M0 24 40 18 80 27 120 15 160 21 200 12 250 20 300 9 V74 H0 Z" fill="var(--a)" opacity=".12"/><path d="M0 24 40 18 80 27 120 15 160 21 200 12 250 20 300 9" fill="none" stroke="var(--a)" stroke-width="2"/><path d="M0 52 40 46 80 58 120 49 160 61 200 50 250 64 300 57" fill="none" stroke="var(--g)" stroke-width="2"/></svg>${offers}</div></div>${navPos === "tabs" ? nav("tabs") : ""}</div></div></div>`;
  };
  const dots = (list, on) => `<div class="dots">${list.map((s) => `<button type="button" class="dot" data-skin="${s.id}" data-css="${vars(s)}" aria-pressed="${s.id === on}" aria-label="${esc(s.name)}" title="${esc(s.name)}"><i></i></button>`).join("")}</div>`;
  // ---- Skin colours: a wheel (angle = hue, distance = saturation), three dots, palettes, hex fields ----
  // The three colours are kept as hsl floats so that a full turn comes back to the same colours. Greys keep their last hue.
  const KEYS = ["back", "text", "accent"];
  const keyName = (k) => ({ back: L("Fondo", "Background"), text: L("Texto", "Text"), accent: L("Acento", "Accent") })[k];
  const PALETTES = [
    ["pastel", "Pastel", "Pastel", ["#fbf3ec", "#3a2f4a", "#c4628a"]],
    ["wave", "Wave", "Wave", ["#0b2a3c", "#e6f6ff", "#2ec4d6"]],
    ["cyberpunk", "Cyberpunk", "Cyberpunk", ["#0d0221", "#f5f0ff", "#ff2e88"]],
    ["forest", "Bosque", "Forest", ["#1b2a1f", "#e8f0dc", "#9bcf6a"]],
    ["sunset", "Atardecer", "Sunset", ["#2a1830", "#fbe9dc", "#ff8a4c"]],
    ["ice", "Hielo", "Ice", ["#e9f3fa", "#14283a", "#2a7fc1"]],
    ["wine", "Vino", "Wine", ["#2b0f17", "#f7e6e9", "#e07a8a"]],
    ["mono", "Monocromo", "Monochrome", ["#151515", "#f2f2f2", "#bdbdbd"]],
  ];
  let col = null, active = "accent", colMode = "together", wheelDrag = null;
  let hues = store.get("skinHues", {});
  const rad = (d) => (d * Math.PI) / 180;
  const wrap = (h) => ((h % 360) + 360) % 360;
  const clamp01 = (v) => Math.min(1, Math.max(0, v));
  const toHsl = (c, prev = 0) => {
    const [r, g, b] = rgb(c).map((x) => x / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    if (d < 1e-9) return { h: prev, s: 0, l };
    const s = d / (1 - Math.abs(2 * l - 1));
    const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return { h: wrap(h * 60), s, l };
  };
  const toHex = ({ h, s, l }) => {
    const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
    const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
    return hex([(r + m) * 255, (g + m) * 255, (b + m) * 255]);
  };
  // Takes the colours of the skin in mine (after a load, an import or an edit) and keeps the hue of greys.
  const ensure = () => {
    col = col || {};
    for (const k of KEYS) if (!col[k] || toHex(col[k]) !== mine[k]) col[k] = toHsl(mine[k], col[k]?.h ?? hues[k] ?? 0);
    sync();
  };
  const sync = () => { for (const k of KEYS) mine[k] = toHex(col[k]); };
  const okPair = () => contrast(mine.text, build(mine).p2) >= 4.5 && contrast(mine.accent, mine.back) >= 3;
  const nudge = (k, d) => { col[k].l = clamp01(col[k].l + d); mine[k] = toHex(col[k]); };
  // Together mode: when a pair fails, the text (then the accent) moves away from the background; if that is not enough,
  // the background moves the other way. Colours that already pass are not touched.
  const enforce = () => {
    if (okPair()) return;
    const dir = lum(mine.back) > 0.3 ? -1 : 1;
    for (let i = 0; i < 100 && contrast(mine.text, build(mine).p2) < 4.5; i++) nudge("text", dir * 0.01);
    for (let i = 0; i < 100 && contrast(mine.accent, mine.back) < 3; i++) nudge("accent", dir * 0.01);
    for (let i = 0; i < 100 && !okPair(); i++) nudge("back", -dir * 0.01);
  };
  // Moves the colour of dot k to hue h and saturation s. Together: the other two turn by the same angle and their
  // saturations scale by the same factor. keepHue: a pointer at the centre does not change the hue.
  const moveTo = (k, h, s, keepHue) => {
    const a = col[k], target = clamp01(s), h2 = keepHue && target < 0.02 ? a.h : wrap(h);
    const together = colMode === "together";
    const dh = wrap(h2 - a.h + 180) - 180, f = a.s > 0.02 ? target / a.s : null;
    if (together) for (const q of KEYS) if (q !== k) {
      col[q].h = wrap(col[q].h + dh);
      col[q].s = clamp01(f !== null ? col[q].s * f : col[q].s + (target - a.s));
    }
    a.h = h2; a.s = target;
    sync();
    if (together) enforce();
    sync();
  };
  const pointToHs = (wheel, e) => {
    const r = wheel.getBoundingClientRect(), x = e.clientX - (r.left + r.width / 2), y = e.clientY - (r.top + r.height / 2);
    return { h: wrap((Math.atan2(x, -y) * 180) / Math.PI), s: clamp01(Math.hypot(x, y) / (r.width * 0.42)) };
  };
  const dotAt = (k) => ({ x: 50 + 42 * col[k].s * Math.sin(rad(col[k].h)), y: 50 - 42 * col[k].s * Math.cos(rad(col[k].h)) });
  const saveSkin = () => {
    hues = Object.fromEntries(KEYS.map((k) => [k, col[k].h]));
    store.set("skin", mine);
    store.set("skinHues", hues);
  };
  // Repaints the wheel, the hex fields, the lightness and the sample window with CSS variables, without a full redraw.
  const paintPicker = () => {
    paintMark();
    const wheel = $("#wheel");
    if (!wheel) return;
    ensure();
    const s = build(mine), win = $("#skinWnd .wnd");
    if (win) for (const k of ["b", "p", "p2", "t", "d", "a", "o", "g"]) win.style.setProperty(`--${k}`, s[k]);
    for (const k of KEYS) {
      const d = wheel.querySelector(`[data-dot="${k}"]`), p = dotAt(k);
      d.style.left = `${p.x}%`;
      d.style.top = `${p.y}%`;
      d.style.background = mine[k];
      d.style.color = contrast(mine[k], "#111111") >= contrast(mine[k], "#ffffff") ? "#111111" : "#ffffff";
      d.classList.toggle("on", k === active);
      d.setAttribute("aria-valuenow", Math.round(col[k].h));
      d.setAttribute("aria-valuetext", L(`Tono ${Math.round(col[k].h)}°, saturación ${Math.round(col[k].s * 100)} %`, `Hue ${Math.round(col[k].h)}°, saturation ${Math.round(col[k].s * 100)}%`));
      const field = $(`[data-hex="${k}"]`);
      if (field && document.activeElement !== field) field.value = mine[k];
    }
    const pts = KEYS.map(dotAt), pairs = [[0, 1], [1, 2], [2, 0]];
    wheel.querySelectorAll("line").forEach((ln, i) => {
      const [a, b] = pairs[i];
      ln.setAttribute("x1", pts[a].x * 2.3); ln.setAttribute("y1", pts[a].y * 2.3);
      ln.setAttribute("x2", pts[b].x * 2.3); ln.setAttribute("y2", pts[b].y * 2.3);
    });
    const lum2 = $("#skL"), out = $("#skLv"), pct = Math.round(col[active].l * 100);
    if (lum2 && document.activeElement !== lum2) lum2.value = pct;
    if (out) out.textContent = `${pct} %`;
    document.querySelectorAll("[data-colmode]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.colmode === colMode)));
    const copyBtn = $('[data-do="skcopy"]');
    if (copyBtn && LIVE) copyBtn.disabled = !importable({ ...mine, name: mine.name.trim() || "Agio" });
    const good = okPair(), msg = $("#skOk");
    if (msg) {
      msg.className = good ? "good" : "bad";
      msg.textContent = good ? L("Se lee bien.", "Easy to read.") : L("Cuesta leerla: separa más el fondo del texto o del acento.", "Hard to read: move the background away from the text or the accent.");
    }
  };
  // The hex field of a colour is highlighted while its dot is under the pointer or focused.
  const linkHot = (k) => document.querySelectorAll("[data-hexrow]").forEach((x) => x.classList.toggle("hot", x.dataset.hexrow === k));
  const applyColours = (list) => {
    ensure();
    KEYS.forEach((k, i) => { col[k] = toHsl(list[i], col[k].h); });
    sync();
    saveSkin();
    paintPicker();
  };
  const randomColours = () => {
    ensure();
    const r = Math.random, bl = 0.08 + r() * 0.87;
    col.back = { h: r() * 360, s: 0.1 + r() * 0.5, l: bl };
    col.text = { h: r() * 360, s: 0.05 + r() * 0.3, l: bl < 0.5 ? 0.92 : 0.12 };
    col.accent = { h: r() * 360, s: 0.5 + r() * 0.45, l: 0.35 + r() * 0.3 };
    sync();
    enforce();
    sync();
    saveSkin();
    paintPicker();
  };
  // A typed colour: #rrggbb with or without the #. An invalid value changes nothing.
  const typeHex = (k, v) => {
    const m = /^#?([0-9a-f]{6})$/i.exec(v.trim());
    if (!m) return false;
    ensure();
    col[k] = toHsl(`#${m[1].toLowerCase()}`, col[k].h);
    sync();
    saveSkin();
    return true;
  };
  const colourPicker = () => `<div class="pk">
          <div class="pk-top">
            <div class="wheel" id="wheel">
              <svg class="links" viewBox="0 0 230 230" aria-hidden="true"><line/><line/><line/></svg>
              ${KEYS.map((k) => `<div class="pin${k === "accent" ? " pin-accent" : ""}" data-dot="${k}" data-letter="${keyName(k)[0]}" role="slider" tabindex="0" aria-label="${keyName(k)}" aria-valuemin="0" aria-valuemax="360"></div>`).join("")}
            </div>
            <div class="pk-side">
              <div class="hexes">${KEYS.map((k) => `<label class="hx" data-hexrow="${k}">${keyName(k)}<input data-hex="${k}" maxlength="7" spellcheck="false" autocomplete="off"></label>`).join("")}</div>
            </div>
          </div>
          <div class="seg wide" role="group" aria-label="${L("Modo", "Mode")}"><button type="button" data-colmode="together" aria-pressed="true">${L("Juntos", "Together")}</button><button type="button" data-colmode="one" aria-pressed="false">${L("Uno a uno", "One by one")}</button></div>
          <label class="lum">${L("Claridad", "Lightness")}<input id="skL" type="range" min="0" max="100" step="1" aria-label="${L("Claridad del color elegido", "Lightness of the chosen colour")}"><output id="skLv"></output></label>
          <div class="pals" role="group" aria-label="${L("Paletas", "Palettes")}">${PALETTES.map(([id, es, en, cs]) => `<button type="button" class="pal" data-pal="${id}">${cs.map((c) => `<i data-css="background:${c}"></i>`).join("")}${L(es, en)}</button>`).join("")}<button type="button" class="pal" data-pal="random">${L("Al azar", "Random")}</button></div>
        </div>`;

  // ---- Lists ----
  // A list holds named groups, and every item is in one of them (owner, 2026-12-23). No amount and no maximum price.
  const SAMPLE = [
    { name: "Gemas", groups: [{ name: "Piedras", items: [12361, 12364] }, { name: "Encantamiento", items: [12363, 16204, 16203] }] },
    { name: "Farmeo de telas", groups: [{ name: "Telas", items: [14047, 14227] }, { name: "Cueros", items: [8170] }] },
  ];
  // The longest name of a list or a group, typed or pasted: the same as in the addon.
  const NAME_MAX = 30;
  const text = (v, or) => String(v || or).trim().slice(0, NAME_MAX) || or;
  const newGroup = (items = []) => ({ name: L("Grupo", "Group"), items });
  // Any stored or pasted list in the page's own shape: nested groups become groups of the list, items without a group get
  // one, and unknown items are counted.
  // A known item: the sample's on the prototype; on the public site any positive id, since the catalogue may not have it.
  const known = (id) => (LIVE ? Number.isInteger(id) && id > 0 : Boolean(sampleOf(id)));
  const tidy = (l, miss = { n: 0 }) => {
    const seen = new Set();
    const ids = (a) => (Array.isArray(a) ? a : []).map((i) => i?.id ?? i).filter((id) => (known(id) ? !seen.has(id) && seen.add(id) : (miss.n++, false)));
    const walk = (a, deep = 0) => (Array.isArray(a) && deep < 8 ? a.flatMap((g) => [{ name: text(g?.name, L("Grupo", "Group")), items: ids(g?.items) }, ...walk(g?.groups, deep + 1)]) : []);
    const loose = ids(l?.items), groups = walk(l?.groups);
    return { name: text(l?.name, L("Lista", "List")), groups: loose.length || !groups.length ? [newGroup(loose), ...groups] : groups };
  };
  // The open list is remembered on the public site (LIVE): the Lists page and the auction's panel share it.
  let lists = store.get("lists", LIVE ? [] : SAMPLE), cur = LIVE ? Math.max(0, Math.floor(Number(store.get("listCur", 0)) || 0)) : 0, gone = null, query = "", pasting = false;
  // The ready-made list shown instead of an own list (prototype only), its DPS choice and the listing search.
  let readySel = null, readyVariant = "phys", listFind = "";
  lists = (Array.isArray(lists) ? lists : LIVE ? [] : SAMPLE).map((l) => tidy(l));
  cur = Math.min(cur, Math.max(0, lists.length - 1));
  const save = () => store.set("lists", lists);
  const count = (l) => l.groups.reduce((n, g) => n + g.items.length, 0);
  const has = (l, id) => l.groups.some((g) => g.items.includes(id));
  const drop = (l, id) => { for (const g of l.groups) g.items = g.items.filter((x) => x !== id); };
  const exportList = (l) => { const items = (a) => a.map((id) => ({ id })); return JSON.stringify({ format: "agio-lists", version: 1, lists: [{ name: l.name, items: [], groups: l.groups.map((g) => ({ name: g.name, items: items(g.items) })) }] }); };
  const readLists = (raw) => {
    let o;
    try { o = JSON.parse(raw); } catch { return null; }
    if (!o || o.format !== "agio-lists" || o.version !== 1 || !Array.isArray(o.lists)) return null;
    const miss = { n: 0 };
    return { out: o.lists.slice(0, 50).map((l) => tidy(l, miss)), skipped: miss.n };
  };
  const addTo = (id) => {
    if (!lists.length) lists.push({ name: L("Mi lista", "My list"), groups: [newGroup()] });
    cur = Math.min(cur, lists.length - 1);
    const l = lists[cur];
    if (has(l, id)) return toast(L(`Ya está en «${l.name}».`, `Already in “${l.name}”.`));
    l.groups[0].items.push(id);
    save();
    toast(L(`Agregado a «${l.name}».`, `Added to “${l.name}”.`));
  };

  // ---- Auction house ----
  // The addon's "Ver subasta": categories or best sellers and their items on the left, the price panel of the item on the right.
  const HOUSES = [["horde", "Horda", "Horde", 1, "#f59a9a"], ["alliance", "Alianza", "Alliance", 1.06, "#7db4f5"], ["neutral", "Blackwater", "Blackwater", 1.31, "#9aa2b4"]];
  const RANGES = [7, 14, 30, 60, 90];
  const SORTS = [["", "Manual", "Manual"], ["name", "Nombre", "Name"], ["price", "Precio", "Price"], ["pct", "% del mercado", "% of market"]];
  const LINES = [["min", "Mínimo", "Lowest", "var(--good)"], ["mkt", "Mercado", "Market", "var(--acc)"], ["hist", "Histórico", "Historical", "var(--text)"]];
  let house = "horde", cat = "", find = "", picked = LIVE ? null : 14047, listMode = "cats", order = "", range = 7;
  const opened = new Set(LIVE ? [] : [5]), hiddenLines = new Set();
  const factor = (h = house) => HOUSES.find((x) => x[0] === h)[3];
  const price = (i, k, h) => Math.round((i[k] * factor(h)) / S) * S;
  const pctOf = (i) => Math.round((i.min / i.mkt) * 100);
  const sales = (i) => 40 + ((i.id * 37) % 380);
  // A category key is "group" or "group/sub"; an item belongs to the sub-category with its own category.
  const inCat = (i, key) => { const [g, n] = key.split("/"), subs = TREE[g][2]; return n === undefined ? subs.some((x) => x[2] === i.cat) : subs[n][2] === i.cat; };
  // The invented history, one value per day, ending in today's price: always the same for an item.
  const series = (i, k, days) => Array.from({ length: days + 1 }, (_, n) => {
    const ago = days - n, w = { min: 0.07, mkt: 0.05, hist: 0.015 }[k], base = price(i, k === "min" ? "min" : "mkt");
    return base * (1 + (ago ? w * (Math.sin((ago + (i.id % 9)) * 1.3) + 0.6 * Math.cos(ago * 0.37 + i.id)) : 0));
  });
  const median = (v) => { const a = v.slice().sort((x, y) => x - y), m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
  const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length;
  const day = (ago) => new Date(Date.now() - ago * 864e5).toLocaleDateString(lang === "en" ? "en-GB" : "es", { day: "2-digit", month: "2-digit" });
  const chart = (i) => {
    const on = LINES.filter((x) => !hiddenLines.has(x[0])).map((x) => [x, series(i, x[0], range)]);
    if (!on.length) return `<p class="none">${L("Activa al menos una serie.", "Turn on at least one line.")}</p>`;
    const all = on.flatMap((x) => x[1]), hi = Math.max(...all) * 1.02, lo = Math.min(...all) * 0.96;
    // The area is filled under the market line, or under the first line still shown when the market is off.
    const fill = on.find((o) => o[0][0] === "mkt") || on[0];
    const line = (v) => v.map((x, d) => `${d ? "L" : "M"}${((d * 600) / range).toFixed(1)} ${(176 - ((x - lo) / (hi - lo)) * 168).toFixed(1)}`).join("");
    return `<svg class="chart" viewBox="0 0 600 180" preserveAspectRatio="none" role="img" aria-label="${L("Historial de precios", "Price history")}: ${esc(i[lang])}">${[45, 90, 135].map((y) => `<path d="M0 ${y}H600" stroke="var(--line)" vector-effect="non-scaling-stroke"/>`).join("")}${`<path class="area" d="${line(fill[1])}V180H0Z" fill="${fill[0][3]}" opacity=".2"/>`}${on.map(([x, v]) => `<path d="${line(v)}" fill="none" stroke="${x[3]}" stroke-width="2" vector-effect="non-scaling-stroke"/>`).join("")}</svg><div class="ends"><span>${day(range)}</span><span>${L("hoy", "today")}</span></div>`;
  };
  const tree = () => {
    const row = (key, name, sub, n) => {
      const g = sub ? "" : TREE[key][2].length ? `<button type="button" class="pm" data-open="${key}" aria-expanded="${opened.has(+key)}" aria-label="${L("Abrir o cerrar", "Open or close")}: ${name}">${opened.has(+key) ? "−" : "+"}</button>` : '<span class="pm"></span>';
      return `<div class="tr${sub ? " sub" : ""}">${g}<button type="button" data-cat="${key}" aria-pressed="${key === cat}"><span>${name}</span><small>${n}</small></button></div>`;
    };
    const n = (key) => ITEMS.filter((i) => inCat(i, key)).length;
    return `<div class="tree" data-keep="tree">${TREE.map((g, x) => row(String(x), L(g[0], g[1]), false, n(String(x))) + (opened.has(x) ? g[2].map((c, y) => row(`${x}/${y}`, L(c[0], c[1]), true, n(`${x}/${y}`))).join("") : "")).join("")}</div>`;
  };
  const browseList = () => {
    const q = find.trim().toLowerCase();
    let rows = q ? ITEMS.filter((i) => i[lang].toLowerCase().includes(q)) : listMode === "top" ? ITEMS.slice().sort((a, b) => sales(b) - sales(a)) : cat ? ITEMS.filter((i) => inCat(i, cat)) : [];
    if (order) rows = rows.slice().sort((a, b) => (order === "name" ? a[lang].localeCompare(b[lang], lang) : order === "price" ? a.min - b.min : a.min / a.mkt - b.min / b.mkt));
    if (!rows.length) return `<p class="none">${q ? L("Ningún objeto coincide.", "No item matches.") : cat ? L("No hay objetos en esta categoría.", "There are no items in this category.") : L("Elige una categoría para ver sus objetos.", "Choose a category to see its items.")}</p>`;
    return rows.map((i) => `<div class="li"><button type="button" data-pick="${i.id}" aria-pressed="${i.id === picked}">${item(i)}<span class="p">${money(price(i, "min"))}</span><span class="${pctOf(i) <= 100 ? "good" : "bad"}">${pctOf(i)}%</span></button>${lpAdd(i.id, i)}</div>`).join("");
  };
  const pricePanel = (i) => {
    const daily = series(i, "mkt", 60), med14 = median(daily.slice(-14)), cut = house === "neutral" ? 15 : 5, low = price(i, "min");
    const dl = (rows) => `<dl class="box">${rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join("")}</dl>`;
    const l = lists[cur], inList = l && has(l, i.id);
    return `<div class="phead"><div class="it">${icon(i)}<h2 class="q${i.q}n">${esc(i[lang])}</h2></div><button class="main" type="button" data-tolist="${i.id}">${inList ? L(`En «${esc(l.name)}»`, `In “${esc(l.name)}”`) : l ? L(`Agregar a «${esc(l.name)}»`, `Add to “${esc(l.name)}”`) : L("Agregar a una lista", "Add to a list")}</button></div>
      <label class="inl" for="range">${L("Periodo", "Period")}<select id="range">${RANGES.map((n) => `<option value="${n}"${n === range ? " selected" : ""}>${L(`Últimos ${n} días`, `Last ${n} days`)}</option>`).join("")}</select></label>
      <div>${chart(i)}</div>
      <div class="legend">${LINES.map((x) => `<button type="button" data-line="${x[0]}" aria-pressed="${!hiddenLines.has(x[0])}"><i data-css="background:${x[3]}"></i>${L(x[1], x[2])}</button>`).join("")}</div>
      <div class="facts"><div><h3>${L("Precio por casa", "Price by house")}</h3><div class="three">${HOUSES.map((h, n) => `<div class="card"><small><i data-css="background:${h[4]}"></i>${L(h[1], h[2])}</small><b>${money(price(i, "mkt", h[0]))}</b><small>${L(`hace ${n + 5} h`, `${n + 5} h ago`)}</small></div>`).join("")}</div>
        <div class="three">${[[L("Histórico", "Historical"), money(mean(daily))], [L("Ventas/día", "Sales/day"), sales(i)], [L("Ventas/h", "Sales/h"), Math.round(sales(i) / 24)]].map(([a, b]) => `<div class="card"><small>${a}</small><b>${b}</b></div>`).join("")}</div></div>
        ${dl([[L("Mínimo actual", "Current lowest"), money(low)], [L("Mediana 14 d", "Median 14 d"), money(med14)], [L("Mediana 60 d", "Median 60 d"), money(median(daily))], [L("En venta", "On sale"), i.vol.toLocaleString(lang)], [L("Fecha del dato", "Data from"), day(0)]])}
        ${dl([[L(`Neto tras ${cut}%`, `Net after ${cut}%`), money(price(i, "mkt") * (1 - cut / 100))], [L("Equilibrio", "Break-even"), money(med14 * (1 - cut / 100))]])}</div>`;
  };

  // ---- Public pages (LIVE): the price files in /data/, read when Lists or Auction opens ----
  // A file is downloaded once per page: its promise is kept, so a house changed back, a comparison or a second visit to the same
  // house reuses it. The hashed names and the HTTP cache do the rest; nothing is stored in the browser. A failure is logged and
  // shown with a retry. The home reads none of these files.
  const REGIONS = ["us", "eu", "kr", "tw"];
  const TYPES = [["normal", "Normal", "Normal"], ["pvp", "PvP", "PvP"], ["roleplay", "RP", "RP"], ["roleplay_pvp", "RP-PvP", "RP-PvP"]];
  const FACTIONS = [["alliance", "Alianza", "Alliance"], ["horde", "Horda", "Horde"], ["neutral", "Blackwater", "Blackwater"]];
  const QUALITY = [["0", "Gris", "Poor"], ["1", "Común", "Common"], ["2", "Poco común", "Uncommon"], ["3", "Raro", "Rare"], ["4", "Épico", "Epic"]];
  const PAGE_SIZE = 120;
  // The state of the page's data (cache: the downloads by file key; catalogue and rows: built once from them).
  const live = { cache: new Map(), catalogue: null, rows: new Map(), warned: new Set(), state: "loading", opt: null, house: null, shown: null };
  let quality = "", more = PAGE_SIZE, compareOn = false;
  const hoursAgo = (hour) => Math.max(0, Math.floor(Date.now() / 36e5 - hour));
  const num = (x, d = 1) => (x == null ? "—" : Number(x).toLocaleString(lang === "en" ? "en-GB" : "es", { maximumFractionDigits: d }));
  const cash = (c) => (c == null ? "—" : money(c));
  const typeName = (t) => { const x = TYPES.find(([k]) => k === t); return x ? L(x[1], x[2]) : t; };
  const factionName = (f) => { const x = FACTIONS.find(([k]) => k === f); return x ? L(x[1], x[2]) : f; };
  const houseName = (h) => `${h.region.toUpperCase()} · ${typeName(h.type)} · ${factionName(h.faction)}`;
  const ageText = (h) => {
    const when = new Date(h.hour * 36e5).toLocaleString(lang === "en" ? "en-GB" : "es", { dateStyle: "medium", timeStyle: "short" });
    return L(`Precios de hace ${hoursAgo(h.hour)} h (${when}).`, `Prices from ${hoursAgo(h.hour)} h ago (${when}).`);
  };
  // The download of one file under /data/. The entry is "loading", "ok" (with its value) or "error" (with its error).
  const fetched = (name, key) => {
    const known = live.cache.get(key);
    if (known) return known;
    const e = { state: "loading", value: null, error: null };
    live.cache.set(key, e);
    fetch(`/data/${name}`)
      .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
      .then((value) => { e.value = value; e.state = "ok"; }, (error) => {
        e.error = error;
        e.state = "error";
        console.error("agio: price data failed", { file: name, message: error?.message });
      })
      .then(() => { if (view === "listas" || view === "subasta") draw(true); });
    return e;
  };
  const indexEntry = () => fetched("index.json", "index");
  // The catalogue and the houses are named by the index, so they are asked for once it has arrived.
  const itemsEntry = () => {
    const ix = indexEntry();
    return ix.state === "ok" ? fetched(ix.value.items.file, "items") : { state: ix.state };
  };
  const houseEntry = (h) => fetched(h.file, `house:${h.key}`);
  // The choice of region, server type and house, as the index offers them. A choice the index does not have falls back to the
  // first one of its level, so the bars only ever offer houses that exist.
  const houseOptions = (ix, want) => {
    const regions = REGIONS.filter((r) => ix.houses.some((h) => h.region === r));
    const region = regions.includes(want.region) ? want.region : regions[0];
    const types = TYPES.filter(([t]) => ix.houses.some((h) => h.region === region && h.type === t));
    const type = types.some(([t]) => t === want.type) ? want.type : types[0]?.[0];
    const factions = FACTIONS.filter(([f]) => ix.houses.some((h) => h.region === region && h.type === type && h.faction === f));
    const faction = factions.some(([f]) => f === want.faction) ? want.faction : factions[0]?.[0];
    const house = ix.houses.find((h) => h.region === region && h.type === type && h.faction === faction) ?? null;
    return { regions, types, factions, region, type, faction, house };
  };
  const hpref = () => store.get("house", { region: "us", type: "normal", faction: "alliance" });
  // The house choice of Lists and Auction, remembered in this browser.
  const setHouse = (key, value) => {
    const e = indexEntry();
    if (e.state !== "ok") return;
    const o = houseOptions(e.value, { ...hpref(), [key]: value });
    store.set("house", { region: o.region, type: o.type, faction: o.faction });
  };
  // What a public page needs (the index, the catalogue and the chosen house) and how far it has got.
  const dataState = () => {
    const ix = indexEntry();
    const opt = ix.state === "ok" ? houseOptions(ix.value, hpref()) : null;
    const parts = [ix, itemsEntry(), opt?.house ? houseEntry(opt.house) : null].filter(Boolean);
    const state = parts.some((e) => e.state === "error") ? "error" : opt && parts.every((e) => e.state === "ok") ? "ok" : "loading";
    if (state === "ok") warnMissing(opt.house);
    return { state, opt };
  };
  // Before a public page is drawn: starts the downloads it needs and keeps the chosen house and the state.
  // `shown` keeps the last house drawn: while another one loads, the page keeps its rows and only the numbers wait.
  const wantLive = () => {
    const d = dataState();
    live.state = d.state;
    live.opt = d.opt;
    live.house = d.opt?.house ?? null;
    if (d.state === "ok") live.shown = live.house;
  };
  // The catalogue by id: names in both languages, quality, class and subclass, and the icon of its kind.
  const TRADE_GLYPH = { 5: "cloth", 6: "leather", 7: "metal", 9: "herb", 10: "element", 11: "gem", 12: "enchant" };
  const catalogue = () => {
    if (live.catalogue) return live.catalogue;
    const e = itemsEntry();
    if (e.state !== "ok") return null;
    // An items file from before the icon column has 7 fields per row: its icon is 0.
    live.catalogue = new Map(e.value.items.map(([id, es, en, q, lvl, cls, sub, fdid]) => [id, { id, es, en, q, lvl, cls, sub, icon: fdid || 0, cat: cls === 0 ? "potion" : cls === 7 ? TRADE_GLYPH[sub] : undefined }]));
    return live.catalogue;
  };
  // An item of the public pages. An id with no entry shows its number and a generic icon.
  const liveItem = (id) => (LIVE ? catalogue()?.get(id) : null) ?? READY_ITEMS.get(id) ?? sampleOf(id) ?? { id, es: `Objeto ${id}`, en: `Item ${id}`, q: 1, cat: undefined, cls: undefined, sub: undefined };
  // The prices of one house by item id, in copper: { min, mkt, listings, sales, asOf } (asOf: hours since 1970, UTC).
  const rowsOf = (h) => {
    if (live.rows.has(h.key)) return live.rows.get(h.key);
    const e = houseEntry(h);
    if (e.state !== "ok") return null;
    const m = new Map(e.value.rows.map(([id, min, mkt, listings, sales, asOf]) => [id, { min, mkt, listings, sales, asOf }]));
    live.rows.set(h.key, m);
    return m;
  };
  // Ids of a house with no catalogue entry: counted and logged once per house (no names, no user data).
  const warnMissing = (h) => {
    const cat = catalogue(), rows = rowsOf(h);
    if (!cat || !rows || live.warned.has(h.key)) return;
    live.warned.add(h.key);
    const count = [...rows.keys()].filter((id) => !cat.has(id) && !READY_ITEMS.has(id)).length;
    if (count) console.warn("agio: items without a catalogue entry", { house: h.key, count });
  };
  // The price of an item in the chosen house, or null. On the prototype: the sample's price.
  const priceOf = (id) => {
    if (!LIVE) { const i = sampleOf(id); return i && i.min ? { min: i.min, mkt: i.mkt } : null; }
    const m = live.house ? rowsOf(live.house) : null;
    return m?.get(id) ?? null;
  };
  const pctPrice = (p) => (p && p.mkt > 0 ? Math.round((p.min / p.mkt) * 100) : null);
  const pctCell = (p) => {
    const v = pctPrice(p);
    return v === null ? "—" : `<span class="${v <= 100 ? "good" : "bad"}">${v}%</span>`;
  };
  // A number of the chosen house: a placeholder while its prices load and a dash when they could not be loaded, so a number
  // of the previous house is never read as one of the new house.
  const WAIT = '<span class="wait" aria-hidden="true"></span>';
  const settled = (html) => (!LIVE || live.state === "ok" ? html : live.state === "error" ? "—" : WAIT);
  // The line under a title: how old the prices are, or the loading and error states with a retry (the lists work without them).
  const priceNote = () => {
    if (live.state === "error") return `<div class="row"><p class="bad" role="alert">${L("No se pudieron cargar los precios.", "The prices could not be loaded.")}</p><button type="button" data-do="retry">${L("Reintentar", "Retry")}</button></div>`;
    if (live.state !== "ok") return `<p class="note" role="status">${L("Cargando precios…", "Loading prices…")}</p>`;
    return `<p class="note">${ageText(live.house)}</p>`;
  };
  // The house choice of Lists and Auction: region, server type and house, only the ones the index has.
  const houseBar = (opt) => {
    if (!opt) return "";
    const group = (name, key, list) => `<div class="seg" role="group" aria-label="${esc(name)}">${list.map(([k, es, en]) => `<button type="button" data-hpick="${key}:${k}" aria-pressed="${k === opt[key]}">${L(es, en)}</button>`).join("")}</div>`;
    return `<div class="hbar">${group(L("Región", "Region"), "region", opt.regions.map((r) => [r, r.toUpperCase(), r.toUpperCase()]))}${group(L("Tipo de servidor", "Server type"), "type", opt.types)}${group(L("Casa", "House"), "faction", opt.factions)}</div>`;
  };
  // The auction categories of the public page: the game's item class and subclass numbers (Item.csv), checked against the item
  // names. Each subcategory is [es, en, class, subclasses]; an item belongs to the first one that lists its class and subclass.
  // Items of none of them are found by search, or under best sellers.
  const CATS = [
    ["Armas", "Weapons", [["Espadas", "Swords", 2, [7, 8]], ["Hachas", "Axes", 2, [0, 1]], ["Mazas", "Maces", 2, [4, 5]], ["Dagas", "Daggers", 2, [15]], ["Armas de asta y bastones", "Polearms and staves", 2, [6, 10]], ["Arcos y armas de fuego", "Bows and guns", 2, [2, 3, 18]], ["Varitas", "Wands", 2, [19]], ["Otras armas", "Other weapons", 2, [13, 14, 16, 20]], ["Munición", "Ammunition", 6, [2, 3]]]],
    ["Armaduras", "Armor", [["Telas", "Cloth", 4, [1]], ["Cuero", "Leather", 4, [2]], ["Mallas", "Mail", 4, [3]], ["Placas", "Plate", 4, [4]], ["Escudos y reliquias", "Shields and relics", 4, [6, 7, 8, 9]], ["Otras armaduras", "Other armor", 4, [0, 5]]]],
    ["Contenedores", "Containers", [["Bolsas", "Bags", 1, [0]], ["Bolsas especiales", "Special bags", 1, [1, 2, 3, 11]], ["Carcajes", "Quivers", 11, [2, 3]]]],
    ["Consumibles", "Consumables", [["Pociones", "Potions", 0, [1]], ["Elixires", "Elixirs", 0, [2]], ["Frascos", "Flasks", 0, [3]], ["Pergaminos", "Scrolls", 0, [4]], ["Comida y bebida", "Food and drink", 0, [5]], ["Potenciadores", "Enhancements", 0, [6]], ["Vendas", "Bandages", 0, [7]], ["Otros consumibles", "Other consumables", 0, [0, 8, 14]]]],
    ["Objetos de comercio", "Trade goods", [["Piezas y explosivos", "Parts and explosives", 7, [1]], ["Telas", "Cloth", 7, [5]], ["Cuero", "Leather", 7, [6]], ["Metal y piedra", "Metal and stone", 7, [7]], ["Carne", "Meat", 7, [8]], ["Hierbas", "Herbs", 7, [9]], ["Elementales", "Elemental", 7, [10]], ["Gemas", "Gems", 7, [11]], ["Encantamiento", "Enchanting", 7, [12]]]],
    ["Recetas", "Recipes", [["Peletería", "Leatherworking", 9, [1]], ["Sastrería", "Tailoring", 9, [2]], ["Ingeniería", "Engineering", 9, [3]], ["Herrería", "Blacksmithing", 9, [4]], ["Cocina", "Cooking", 9, [5]], ["Alquimia", "Alchemy", 9, [6]], ["Primeros auxilios", "First aid", 9, [7]], ["Encantamiento", "Enchanting", 9, [8]], ["Pesca", "Fishing", 9, [9]], ["Libros y otras", "Books and others", 9, [0]]]],
    ["Misceláneo", "Miscellaneous", [["Llaves", "Keys", 13, [0]], ["Objetos de misión", "Quest items", 12, [0]], ["Varios", "Miscellaneous", 15, [0, 1, 2, 3, 4, 5]], ["Reactivos", "Reagents", 5, [0]]]],
  ];
  const CAT_AT = new Map();
  CATS.forEach(([, , subs], g) => subs.forEach(([, , cls, list], s) => list.forEach((sub) => { if (!CAT_AT.has(`${cls}/${sub}`)) CAT_AT.set(`${cls}/${sub}`, `${g}/${s}`); })));
  const catOf = (i) => CAT_AT.get(`${i.cls}/${i.sub}`) ?? null;
  // A category key is "group" or "group/sub".
  const inLiveCat = (i, key) => { const k = catOf(i); return k !== null && (key.includes("/") ? k === key : k.startsWith(`${key}/`)); };
  // Items on sale in the house per category: the groups and the subcategories.
  const catCounts = (m) => {
    const n = new Map();
    for (const id of m.keys()) {
      const k = catOf(liveItem(id));
      if (k === null) continue;
      const g = k.split("/")[0];
      n.set(g, (n.get(g) ?? 0) + 1);
      n.set(k, (n.get(k) ?? 0) + 1);
    }
    return n;
  };
  const liveTree = (n) => {
    const row = (key, name, sub) => `<div class="tr${sub ? " sub" : ""}">${sub ? "" : `<button type="button" class="pm" data-open="${key}" aria-expanded="${opened.has(+key)}" aria-label="${L("Abrir o cerrar", "Open or close")}: ${esc(name)}">${opened.has(+key) ? "−" : "+"}</button>`}<button type="button" data-cat="${key}" aria-pressed="${key === cat}"><span>${esc(name)}</span><small>${settled(n.get(key))}</small></button></div>`;
    return `<div class="tree" data-keep="tree">${CATS.map(([es, en, subs], g) => {
      // Before the first house arrives every group shows, with its count waiting.
      if (n.size && !n.get(String(g))) return "";
      return row(String(g), L(es, en), false) + (opened.has(g) ? subs.map(([se, sen], s) => (!n.size || n.get(`${g}/${s}`) ? row(`${g}/${s}`, L(se, sen), true) : "")).join("") : "");
    }).join("")}</div>`;
  };
  // Every item of the house the page lists: a search (any ";" part of either name), else a category or the best sellers;
  // then the quality and the order.
  const liveRows = (m) => {
    const parts = exParts(find);
    let rows = [...m].map(([id, p]) => ({ id, p, i: liveItem(id) }));
    if (parts.length) rows = rows.filter(({ i }) => parts.some((p) => foldAll(i.es).includes(p) || foldAll(i.en).includes(p)));
    else if (listMode === "cats") rows = cat ? rows.filter(({ i }) => inLiveCat(i, cat)) : [];
    if (quality !== "") rows = rows.filter(({ i }) => String(i.q) === quality);
    if (order === "name") rows.sort((a, b) => a.i[lang].localeCompare(b.i[lang], lang));
    else if (order === "price") rows.sort((a, b) => a.p.min - b.p.min);
    else if (order === "pct") rows.sort((a, b) => (pctPrice(a.p) ?? Infinity) - (pctPrice(b.p) ?? Infinity));
    else if (listMode === "top" && !parts.length) rows.sort((a, b) => b.p.sales - a.p.sales);
    return rows;
  };
  const liveBrowse = (rows) => {
    if (!rows.length && live.state === "loading" && !live.shown && (listMode === "top" || cat || find.trim())) return `<div class="li"><span class="wait line"></span></div>`.repeat(6);
    if (!rows.length) return `<p class="none">${find.trim() ? L("Ningún objeto coincide.", "No item matches.") : listMode === "cats" ? L("Elige una categoría para ver sus objetos.", "Choose a category to see its items.") : L("No hay objetos.", "No items.")}</p>`;
    const shown = rows.slice(0, more), rest = Math.min(rows.length - shown.length, PAGE_SIZE);
    return shown.map(({ id, i, p }) => lpRow(id, i, p)).join("") + (rest > 0 ? `<div class="li"><button type="button" data-do="more">${L(`Mostrar ${rest} más`, `Show ${rest} more`)}</button></div>` : "");
  };
  // The same item in every house of its region. Each other house is downloaded here, when the visitor asks for the comparison.
  const compareTable = (id) => {
    const ix = indexEntry().value;
    if (!ix || !live.house) return "";
    // Always in the order of the house bar, so choosing another house moves no row; the chosen one is marked.
    const at = (x) => TYPES.findIndex(([k]) => k === x.type) * 10 + FACTIONS.findIndex(([k]) => k === x.faction);
    const rows = ix.houses.filter((x) => x.region === live.house.region).sort((a, b) => at(a) - at(b)).map((x) => {
      const e = houseEntry(x), m = e.state === "ok" ? rowsOf(x) : null;
      let cells = `<td>${WAIT}</td>`.repeat(3);
      if (e.state === "error") cells = `<td colspan="3" class="bad">${L("No se pudo cargar", "Could not load")}</td>`;
      else if (m) { const p = m.get(id) ?? null; cells = `<td>${cash(p?.min)}</td><td>${cash(p?.mkt)}</td><td>${pctCell(p)}</td>`; }
      return `<tr${x.key === live.house.key ? ' class="now" aria-current="true"' : ""}><th>${esc(houseName(x))}</th>${cells}</tr>`;
    }).join("");
    return `<table class="cmp"><thead><tr><th>${L("Casa", "House")}</th><th>${L("Mínimo", "Lowest")}</th><th>${L("Mercado", "Market")}</th><th>${L("% mercado", "% market")}</th></tr></thead><tbody>${rows}</tbody></table>`;
  };
  const livePanel = (id) => {
    if (id === null) return `<p class="none">${L("Elige un objeto para ver sus precios.", "Choose an item to see its prices.")}</p>`;
    const i = liveItem(id), p = priceOf(id), l = lists[cur], inList = Boolean(l && has(l, id));
    // Once it is in the open list, the button removes it again: the hidden words say so for a screen reader.
    const n = esc(l?.name ?? "");
    const add = inList ? `${L(`En «${n}»`, `In “${n}”`)}<span class="lp-sr">${L(", quitar", ", remove")}</span>` : l ? L(`Agregar a «${n}»`, `Add to “${n}”`) : L("Agregar a una lista", "Add to a list");
    // The box keeps its lines in every state: waiting, with prices, or without a price in this house.
    const facts = `<dl class="box">${[[L("Mínimo actual", "Current lowest"), settled(cash(p?.min))], [L("Mercado", "Market"), settled(cash(p?.mkt))], [L("% del mercado", "% of market"), settled(pctCell(p))], [L("Ofertas", "Offers"), settled(num(p?.listings, 0))], [L("Ventas por día", "Sales per day"), settled(num(p?.sales))], [L("Dato", "Data"), settled(p ? L(`hace ${hoursAgo(p.asOf)} h`, `${hoursAgo(p.asOf)} h ago`) : L("sin precio en esta casa", "no price in this house"))]].map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join("")}</dl>`;
    const other = compareOn ? compareTable(id) : `<div class="row"><button type="button" data-do="compare">${L("Comparar con las otras casas de la región", "Compare with the other houses of the region")}</button></div>`;
    return `<div class="phead"><div class="it">${icon(i)}<h2 class="q${i.q}n">${esc(i[lang])}</h2></div><button class="main" type="button" data-tolist="${id}">${add}</button></div>${facts}<h3>${L("Otras casas de la región", "Other houses of the region")}</h3>${other}`;
  };
  // ---- The buy lists beside the auction (LIVE) ----
  // The open list (cur, the same one as on the Lists page) shows in a panel on the right or the left, which can be hidden. The
  // side and the hidden state are kept in this browser. Without a choice the width decides: hidden under 1100 px, open above.
  const lpPref = store.get("listsPanel", {});
  let lp = { side: lpPref.side === "left" ? "left" : "right", hidden: typeof lpPref.hidden === "boolean" ? lpPref.hidden : null, newOpen: false, name: null, pending: null, flash: null };
  const lpShut = () => lp.hidden ?? innerWidth < 1100;
  const lpSave = () => store.set("listsPanel", { side: lp.side, hidden: lp.hidden });
  const lpIcon = (d, cls = "lp-i") => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  const listDefault = () => (lists.length ? L("Lista nueva", "New list") : L("Mi lista", "My list"));
  // The new-list form shows when it is asked for, and always while there is no list.
  const lpForm = () => lp.newOpen || !lists.length;
  // Scrolls the panel's list so that the row is in its middle. Only the list moves, not the page.
  const reveal = (id) => {
    const row = $(`[data-lrow="${id}"]`), box = $(`[data-keep="lpList"]`);
    if (!row || !box) return;
    const r = row.getBoundingClientRect(), b = box.getBoundingClientRect();
    box.scrollTop += r.top - b.top - (b.height - r.height) / 2;
  };
  // An added item is marked for a moment, by colour (no motion, so reduced motion loses nothing). A hidden panel says in a toast
  // which list the item went to.
  const marked = (id, name) => {
    lp.flash = id;
    setTimeout(() => { if (lp.flash === id) lp.flash = null; $(".lp-flash")?.classList.remove("lp-flash"); }, 1600);
    if (lpShut()) toast(L(`Agregado a «${name}».`, `Added to “${name}”.`));
  };
  // The item's button and its "+" add it to the open list, or remove it when it is there. With no list yet, the item waits while
  // the panel asks the name of the new list.
  const toggleList = (id, from) => {
    const l = lists[cur];
    if (!l) {
      lp.pending = id;
      lp.name = null;
      if (lpShut()) { lp.hidden = false; lpSave(); }
      draw();
      const f = $("#lpName");
      f?.focus();
      f?.select();
      return;
    }
    if (has(l, id)) {
      drop(l, id);
      save();
      draw();
    } else {
      l.groups[0].items.push(id);
      save();
      marked(id, l.name);
      draw();
      if (!lpShut()) reveal(id);
    }
    $(from === "ladd" ? `[data-ladd="${id}"]` : `[data-tolist="${id}"]`)?.focus({ preventScroll: true });
  };
  // A row of the auction's item list: the item, its lowest price and the "+" (a check when it is in the open list).
  const lpAdd = (id, i) => {
    const l = lists[cur] ?? null, inL = Boolean(l && has(l, id));
    const nm = esc(i[lang]), ln = esc(l?.name ?? "");
    const label = !l ? L(`Agregar «${nm}» a una lista`, `Add “${nm}” to a list`) : inL ? L(`Quitar «${nm}» de «${ln}»`, `Remove “${nm}” from “${ln}”`) : L(`Agregar «${nm}» a «${ln}»`, `Add “${nm}” to “${ln}”`);
    return `<button type="button" class="lp-add${inL ? " in" : ""}" data-ladd="${id}" aria-label="${label}">${lpIcon(inL ? "M5 12.5l4.5 4.5L19 7.5" : "M12 5v14M5 12h14", "lp-i")}</button>`;
  };
  const lpRow = (id, i, p) => `<div class="li"><button type="button" data-pick="${id}" aria-pressed="${id === picked}">${item(i)}<span class="p">${settled(cash(p.min))}</span><span>${settled(pctCell(p))}</span></button>${lpAdd(id, i)}</div>`;
  // The panel: the open list's items by group (as the Lists page shows them), its total, and the list choice with the new-list form.
  const lpPanel = () => {
    const l = lists[cur] ?? null, form = lpForm(), side = lp.side, other = side === "right" ? "left" : "right";
    const pend = lp.pending === null ? null : liveItem(lp.pending);
    const pn = pend ? esc(pend[lang]) : "";
    const sel = `<select id="lpSelect">${lists.map((x, n) => `<option value="${n}"${!form && n === cur ? " selected" : ""}>${esc(x.name)}</option>`).join("")}<option value="new"${form ? " selected" : ""}>${L("Nueva lista", "New list")}</option></select>`;
    const newForm = form ? `<form class="lp-form" id="lpForm"><label>${L("Nombre de la lista", "List name")}<input id="lpName" maxlength="${NAME_MAX}" value="${esc(lp.name ?? listDefault())}" autocomplete="off"></label>${pend ? `<p class="note">${L(`Se agregará «${pn}» al crearla.`, `“${pn}” will be added when it is created.`)}</p>` : ""}<div class="row"><button class="main" type="submit">${L("Crear lista", "Create list")}</button>${lists.length ? `<button type="button" data-lpcancel="cancel">${L("Cancelar", "Cancel")}</button>` : ""}</div></form>` : "";
    let body = `<p class="none">${L("Todavía no tienes listas. Crea una aquí, o importa las de Agio en la página de listas.", "You have no lists yet. Create one here, or import yours from Agio on the Lists page.")}</p>`;
    let foot = "";
    if (l) {
      let sum = 0, missing = 0;
      const groups = l.groups.map((g, n) => `<tr class="grp" data-at="${n}"><td colspan="4"><div class="row"><span class="lp-gn">${esc(g.name)}</span><small>${g.items.length}</small></div></td></tr>` + g.items.map((id) => {
        const i = liveItem(id), p = priceOf(id), nm = esc(i[lang]);
        if (p?.min != null) sum += p.min;
        else missing++;
        return `<tr data-item="${id}" data-at="${n}" data-lrow="${id}"${lp.flash === id ? ' class="lp-flash"' : ""}><td class="lp-grip" title="${L("Arrastra para cambiar de grupo", "Drag to change group")}" aria-hidden="true">${lpIcon("M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01", "lp-i lp-dots")}</td><td><button type="button" class="lp-pick" data-lpick="${id}" aria-pressed="${id === picked}">${item(i)}</button></td><td>${settled(cash(p?.min))}</td><td><button type="button" class="quiet lp-x" data-lpdel="${id}" aria-label="${L("Quitar", "Remove")} ${nm}">×</button></td></tr>`;
      }).join("")).join("");
      body = `${count(l) ? "" : `<p class="none">${L("Esta lista está vacía. Agrega objetos desde la lista de la izquierda.", "This list is empty. Add items from the list on the left.")}</p>`}<table class="lp-table" aria-label="${L("Objetos de la lista", "Items of the list")}"><tbody>${groups}</tbody></table>`;
      foot = `<p class="lp-total"><span>${L("Total", "Total")}</span>${settled(cash(sum))}</p><p class="note lp-miss">${missing ? settled(L(`faltan ${missing} precios`, `${missing} prices missing`)) : ""}</p>`;
    }
    const hideIcon = lpIcon(side === "right" ? "M9 6l6 6-6 6" : "M15 6l-6 6 6 6");
    const moveLabel = other === "left" ? L("Mover a la izquierda", "Move to the left") : L("Mover a la derecha", "Move to the right");
    const hideLabel = L("Ocultar listas de compra", "Hide buy lists");
    return `<section class="lp" id="lists" aria-labelledby="lpTitle"><div class="lp-head"><h2 id="lpTitle" tabindex="-1">${L("Listas de compra", "Buy lists")}</h2><div class="lp-tools"><button type="button" class="quiet lp-move" data-lpside="${other}" aria-label="${moveLabel}" title="${moveLabel}">${lpIcon("M4 8h13l-3-3M20 16H7l3 3")}</button><button type="button" class="quiet" data-lphide="hide" aria-label="${hideLabel}" title="${hideLabel}">${hideIcon}</button></div></div><label class="lp-sel">${L("Lista", "List")}${sel}</label>${newForm}<div class="lp-list" data-keep="lpList">${body}</div><div class="lp-foot">${foot}<a class="btn lp-edit" href="${pageHref("listas")}">${L("Editar lista", "Edit list")}</a></div></section>`;
  };
  // The panel when it is hidden: a slim edge button on its side, with the number of items in the open list.
  const lpEdge = () => {
    const n = lists[cur] ? count(lists[cur]) : 0;
    const into = lp.side === "right" ? "M15 6l-6 6 6 6" : "M9 6l6 6-6 6";
    return `<button type="button" class="lp-edge" id="lpShow" data-lpshow="show" aria-expanded="false" aria-label="${L(`Mostrar listas de compra (${n} objetos)`, `Show buy lists (${n} items)`)}">${lpIcon(into)}<span class="lp-et">${L("Listas", "Lists")}</span><b>${n}</b></button>`;
  };
  // The Auction page: the house's items on the left with the categories, the item's prices on the right.
  const liveSubasta = () => {
    const head = `<div class="head"><div><h1>${L("Ver subasta", "Browse auctions")}</h1>${priceNote()}</div>${houseBar(live.opt)}</div>`;
    // Another house still loading: the rows of the last one stay, with their numbers waiting (settled).
    const m = (live.shown && rowsOf(live.shown)) || new Map();
    const rows = liveRows(m);
    const open = !lpShut();
    const sideBox = `<div class="side">
          <input id="find" type="search" value="${esc(find)}" autocomplete="off" placeholder="${L("Buscar un objeto", "Search for an item")}" aria-label="${L("Buscar un objeto", "Search for an item")}">
          <div class="seg wide" role="group" aria-label="${L("Lista", "List")}">${[["cats", L("Categorías", "Categories")], ["top", L("Más vendidos", "Best sellers")]].map(([k, n]) => `<button type="button" data-mode="${k}" aria-pressed="${k === listMode}">${n}</button>`).join("")}</div>
          ${listMode === "cats" && !find.trim() ? liveTree(catCounts(m)) : ""}
          <label class="inl end" for="quality">${L("Calidad", "Quality")}<select id="quality">${[["", L("Todas", "All")], ...QUALITY.map(([k, es, en]) => [k, L(es, en)])].map(([k, t]) => `<option value="${k}"${k === quality ? " selected" : ""}>${t}</option>`).join("")}</select></label>
          <label class="inl end" for="order">${L("Orden", "Order")}<select id="order">${SORTS.map((x) => `<option value="${x[0]}"${x[0] === order ? " selected" : ""}>${L(x[1], x[2])}</option>`).join("")}</select></label>
          <div class="list" data-keep="list">${liveBrowse(rows)}</div></div>
`;
    const detail = `<div class="panel" id="detail">${livePanel(picked)}</div>`;
    const beside = open ? lpPanel() : lpEdge();
    const parts = lp.side === "left" ? [beside, sideBox, detail] : [sideBox, detail, beside];
    return `<section class="band tool">${head}<div class="browse ${lp.side === "left" ? "lp-l" : "lp-r"} ${open ? "lp-open" : "lp-shut"}">${parts.join("")}</div></section>`;
  };
  // The item search of the Lists page: every catalogue item whose names match (each ";" part must match one of the two names).
  const searchCatalogue = (q) => {
    const c = catalogue(), parts = exParts(q);
    return c ? [...c.values()].filter((i) => fits([i.es, i.en], parts)) : [];
  };
  // Imports the text of an agio-lists export as new lists. Returns { count, skipped, first }, or null when it is not one.
  const importLists = (raw) => {
    const r = readLists(raw);
    if (!r || !r.out.length) return null;
    const first = lists.length;
    lists.push(...r.out);
    save();
    return { count: r.out.length, skipped: r.skipped, first };
  };
  // A shared link (/listas#<base64 of an export>) adds its lists as new ones. The fragment is then removed, so a reload adds nothing.
  const importFromHash = () => {
    const hash = location.hash.slice(1);
    if (!hash) return;
    let text = "";
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(atob(hash), (c) => c.charCodeAt(0)));
    } catch (error) {
      console.warn("agio: shared link is not a list", { name: error?.name });
      history.replaceState(null, "", location.pathname);
      return toast(L("Ese enlace no es una lista de Agio.", "That link is not an Agio list."));
    }
    history.replaceState(null, "", location.pathname);
    const r = importLists(text);
    if (!r) return toast(L("Ese enlace no es una lista de Agio.", "That link is not an Agio list."));
    cur = r.first;
    readySel = null;
    toast(L(`Lista importada desde el enlace: ${r.count}.`, `List imported from the link: ${r.count}.`));
  };
  // Retries the downloads that failed: their entries go, and the page asks for them again when it is drawn.
  const retryData = () => {
    for (const [key, e] of live.cache) if (e.state === "error") live.cache.delete(key);
    draw();
  };
  // The public addresses. The prototype's are hash addresses.
  const pageHref = (v) => (LIVE ? (v === "inicio" ? "/" : `/${v}`) : `#${v}`);
  const pageOf = (path) => {
    const p = path.replace(/\.html$/, "").replace(/\/+$/, "");
    return VIEWS.find((v) => (v === "inicio" ? p === "" : p === `/${v}`)) ?? "inicio";
  };
  // The title and description of each page, by language (the built pages carry the Spanish ones; scripts/build.mjs).
  const META = {
    inicio: { es: ["Agio: todo tu oro, en un solo addon", "Agio reúne la subasta, el correo, las profesiones, el farmeo y la contabilidad de World of Warcraft: Forever. El addon no envía nada."], en: ["Agio: all your gold, in one addon", "Agio brings together the auction house, mail, professions, farming and accounting of World of Warcraft: Forever. The addon sends nothing."] },
    listas: { es: ["Listas de compra · Agio", "Arma tus listas de compra con los precios de la casa de subastas que elijas, y cópialas a Agio."], en: ["Buy lists · Agio", "Build your buy lists with the prices of the auction house you choose, and copy them into Agio."] },
    subasta: { es: ["Subasta · Agio", "Busca objetos con los precios de la casa de subastas que elijas: mínimo, mercado y ventas por día."], en: ["Auction house · Agio", "Search items with the prices of the auction house you choose: lowest, market and sales per day."] },
    skins: { es: ["Skins · Agio", "Elige tres colores y una forma para la ventana de Agio, y copia el texto para el addon."], en: ["Skins · Agio", "Choose three colours and a shape for the Agio window, and copy the text for the addon."] },
  };
  let heroSkin = (() => { const v = store.get("heroSkin", "noche"); return ALL.some((s) => s.id === v) ? v : "noche"; })(), mine = store.get("skin", null), style = "all";
  mine = (mine && readSkin(code(mine))) || { name: "Mi skin", shape: "redondeada", back: "#1a1626", text: "#f4f0fa", accent: "#f2a65a" };

  // ---- Home windows: six illustrations drawn in HTML, in the hero's skin and menu ----
  // Every text of these windows is in ILL_TEXT: one row per key, [Spanish, English]. Another language is one more value per row.
  const ILL_TEXT = {
    "f.buy.t": ["Compra lo más barato primero", "Buy the cheapest first"],
    "f.buy.p": ["Las ofertas salen de la más barata a la más cara, con la ganancia de cada una.", "Offers run from cheapest to dearest, with the profit of each one."],
    "f.buy.a": ["Ventana Comprar: ofertas ordenadas por precio y con su ganancia", "Buy window: offers sorted by price, each with its profit"],
    "f.sell.t": ["Vende sin perder oro", "Sell without losing gold"],
    "f.sell.p": ["Ves el precio de mercado y la competencia, y te avisa si un vendedor paga más.", "See the market price and the competition, and get a warning when a vendor pays more."],
    "f.sell.a": ["Ventana Vender: competencia y aviso de un vendedor que paga más", "Sell window: competition and a warning when a vendor pays more"],
    "f.sn.t": ["Busca ofertas bajo el mercado", "Find offers below market"],
    "f.sn.p": ["El Sniper encuentra las ofertas que están por debajo del precio de mercado.", "The Sniper finds offers below the market price."],
    "f.sn.a": ["Ventana Sniper con las ofertas que encontró", "Sniper window with the offers it found"],
    "f.list.t": ["Listas junto a la subasta", "Buy lists beside the auction"],
    "f.list.p": ["Tus listas de compra, con grupos, se abren junto a la casa de subastas.", "Your buy lists, with groups, open beside the auction house."],
    "f.list.a": ["Lista de compra con grupos junto a la casa de subastas", "Buy list with groups beside the auction house"],
    "f.mail.t": ["Correo y contabilidad", "Mail and accounting"],
    "f.mail.p": ["Recoge el buzón de una vez y mira cuánto ganaste y cuánto gastaste.", "Collect the inbox in one go and see what you earned and spent."],
    "f.mail.a": ["Ventana Buzón con las cartas de los personajes", "Mail window with the characters' letters"],
    "f.prof.t": ["Qué vale la pena fabricar", "What is worth crafting"],
    "f.prof.p": ["Mira qué recetas dejan ganancia antes de fabricarlas.", "See which recipes make a profit before you craft them."],
    "f.prof.a": ["Ventana Profesiones con la ganancia de cada receta", "Professions window with the profit of each recipe"],
    "win.ah": ["Casa de subastas", "Auction House"],
    "win.list": ["Favoritos", "Favorites"],
    "win.mail": ["Buzón", "Mailbox"],
    "win.correo": ["Correo", "Mail"],
    "win.prof": ["Profesiones", "Professions"],
    "tab.buy": ["Comprar", "Buy"],
    "tab.sell": ["Vender", "Sell"],
    "tab.sniper": ["Sniper", "Sniper"],
    "tab.mine": ["Mis subastas", "My auctions"],
    "tab.mineShort": ["Subastas", "Auctions"],
    "tab.letters": ["Buzón", "Inbox"],
    "tab.send": ["Envío", "Outbox"],
    "tab.alts": ["Alts", "Alts"],
    "tab.profit": ["Ganancia", "Profit"],
    "tab.craft": ["Fabricación", "Crafting"],
    "tab.craftShort": ["Fabricar", "Craft"],
    "reel.list": ["Listas", "Lists"],
    "reel.label": ["Ventanas de Agio", "Agio windows"],
    "reel.pause": ["Pausar", "Pause"],
    "reel.finder": ["Buscador", "Finder"],
    "win.finder": ["Buscar objeto", "Find item"],
    "f.alts.t": ["Cada cosa a su alt", "Everything to the right alt"],
    "f.alts.p": ["Elige un alt que reciba todo, reparte por categoría o decide objeto por objeto.", "Pick one alt to receive everything, split by category or decide item by item."],
    "f.alts.a": ["Ventana Alts: el alt de mercado, una categoría y un objeto con su destino", "Alts window: the market alt, a category and one item with their destination"],
    "f.finder.t": ["¿Qué personaje lo tiene?", "Which character has it?"],
    "f.finder.p": ["Busca un objeto y mira qué personaje lo guarda y dónde. Basta una parte del nombre.", "Search an item and see which character keeps it and where. Part of the name is enough."],
    "f.finder.a": ["Ventana Buscar objeto con las cantidades por personaje y lugar", "Find item window with the counts per character and place"],
    "alts.sub": ["3 alts en la cuenta · alt de mercado: Brumalt", "3 alts on the account · market alt: Brumalt"],
    "alts.star": ["★ MERCADO", "★ MARKET"],
    "alts.rule": ["1 regla", "1 rule"],
    "alts.mkt": ["Alt de mercado", "Market alt"],
    "alts.cat": ["Categoría: Tela", "Category: Cloth"],
    "alt.item": ["Objeto", "Item"],
    "alt.to": ["Va a", "Goes to"],
    "alt.why": ["Por qué", "Why"],
    "fin.owned": ["LO TIENES", "YOU HAVE"],
    "fin.units": ["u.", "u."],
    "fin.total": ["Total", "Total"],
    "fin.bag": ["Bolsas", "Bags"],
    "fin.bank": ["Banco", "Bank"],
    "fin.mail": ["Correo", "Mail"],
    "fin.auction": ["Subasta", "Auction"],
    "ex.find.t": ["Escribe como te salga", "Type it your way"],
    "ex.find.in": ["Prueba: runi; lino", "Try: rune; linen"],
    "ex.none": ["Ningún objeto coincide.", "No item matches."],
    "ex.farm.t": ["Cuenta el oro por hora", "Count the gold per hour"],
    "ex.gold": ["Oro por hora", "Gold per hour"],
    "ex.tip.t": ["Tus precios en el tooltip", "Your prices in the tooltip"],
    "ex.tip.mkt": ["Precio de mercado", "Market price"],
    "ex.tip.min": ["Mínimo hoy en subasta", "Today's AH low"],
    "ex.tip.stock": ["Stock en cuenta", "Account stock"],
    "ex.tip.npc": ["Venta a NPC", "Sell to vendor"],
    "ex.lang.t": ["Agio habla español e inglés.", "Agio speaks Spanish and English."],
    "ex.h": ["Y en cada ventana", "And in every window"],
    "ex.sample": ["Ejemplo con precios inventados", "Example with made-up prices"],
    "flow.h": ["Se lleva bien con tus otros addons", "Plays well with your other addons"],
    "flow.tsm": ["TradeSkillMaster", "TradeSkillMaster"],
    "flow.test": ["En pruebas", "In testing"],
    "flow.origin": ["Subasta · hace 40 min", "Auction · 40 min ago"],
    "flow.other": ["Otros addons", "Other addons"],
    "flow.l1": ["Usa los precios de su app cuando Agio Sync no tiene uno.", "Uses its app's prices when Agio Sync has none."],
    "flow.l2": ["Si no tienes Auctionator, Agio responde por él.", "Without Auctionator, Agio answers for it."],
    "fin.keys": ["Arriba/Abajo moverse · Tab autocompletar · Derecha expandir · Esc cerrar", "Up/Down move · Tab autocomplete · Right expand · Esc close"],
    "reel.play": ["Reproducir", "Play"],
    "tab.mats": ["Materiales", "Materials"],
    "tab.cd": ["Cooldowns", "Cooldowns"],
    "tab.unknown": ["Otros", "Other"],
    "buy.items": ["Objetos", "Items"],
    "buy.range": ["Últimos 7 días", "Last 7 days"],
    "buy.min": ["Mínimo", "Minimum"],
    "buy.market": ["Mercado", "Market"],
    "buy.done": ["Comprado", "Bought"],
    "btn.buy": ["Comprar", "Buy"],
    "btn.confirm": ["Confirmar", "Confirm"],
    "col.mkt": ["% merc.", "% mkt"],
    "col.sellers": ["Vend.", "Sellers"],
    "col.qty": ["Cant.", "Qty"],
    "col.unit": ["Precio/u", "Unit price"],
    "col.profit": ["Ganancia", "Profit"],
    "col.item": ["Objeto", "Item"],
    "col.recipe": ["Receta", "Recipe"],
    "col.cost": ["Costo", "Cost"],
    "col.sale": ["Venta", "Sale"],
    "sell.qty": ["Cantidad", "Quantity"],
    "sell.unit": ["Precio por unidad", "Price per unit"],
    "sell.dur": ["Duración", "Duration"],
    "sell.warn": ["Un vendedor paga más que tu precio", "A vendor pays more than your price"],
    "sell.comp": ["Competencia", "Competition"],
    "list.g1": ["Materiales de alquimia", "Alchemy materials"],
    "list.g2": ["Telas", "Cloth"],
    "list.foot": ["Precios del último escaneo", "Prices from the last scan"],
    "sn.title": ["Sniper", "Sniper"],
    "sn.gangs": ["Gangas", "Deals"],
    "sn.max": ["% Mercado máx.", "Max % of market"],
    "sn.run": ["Buscando ofertas", "Looking for offers"],
    "mail.sub": ["4 cartas", "4 letters"],
    "mail.sale": ["Venta", "Sale"],
    "mail.buy": ["Compra", "Purchase"],
    "mail.got": ["Recogida", "Collected"],
    "mail.total": ["Oro recogido", "Gold collected"],
    "prof.cat": ["Sastrería", "Tailoring"],
    "prof.best": ["Mejor", "Best"],
  };
  const tx = (k) => L(...ILL_TEXT[k]);
  const itemByName = (es) => ITEMS.find((i) => i.es === es);
  // An item row: the addon's icon with its quality frame, and the name in its quality colour.
  const it = (es) => `<span class="ill-it">${item(itemByName(es))}</span>`;
  // The tabs of each window: [icon or none, full name, short name for the icon bar, hidden when narrow]. The auction tabs are the sample window's.
  const TABS = {
    ah: [["cart", "tab.buy", "tab.buy"], ["tag", "tab.sell", "tab.sell"], ["target", "tab.sniper", "tab.sniper"], ["gavel", "tab.mine", "tab.mineShort"]],
    mail: [[null, "tab.letters", "tab.letters"], [null, "tab.send", "tab.send"], [null, "tab.alts", "tab.alts"]],
    prof: [[null, "tab.profit", "tab.profit"], [null, "tab.craft", "tab.craftShort", false, "tab.craftShort"], [null, "tab.mats", "tab.mats", true], [null, "tab.cd", "tab.cd", true], [null, "tab.unknown", "tab.unknown", true]],
  };
  // A tab's label: the addon's full name, or the short one where the window is narrow (`narrow`) or the icon bar is used (`short`).
  const illNav = (pos, tabs, on) => `<nav class="wnav ${pos}" aria-hidden="true">${tabs.map(([ic, k, short, small, narrow], i) => {
    const cls = [i === on ? "on" : "", small ? "ill-s" : ""].join(" ").trim();
    const label = pos === "rail" ? tx(short) : narrow ? `<span class="ill-long">${tx(k)}</span><span class="ill-narrow">${tx(narrow)}</span>` : tx(k);
    return `<span class="${cls}">${pos === "tabs" || !ic ? "" : navIcon(ic)}${label}</span>`;
  }).join("")}</nav>`;
  // The sample window's chrome around a body. `tabs` is null for a window without tabs; `on` is the active tab (-1 for none).
  // `foot` is an optional line under the body. The body keeps its own height, so the window is as tall as its content.
  const illWin = (s, title, tabs, on, body, foot = "") => {
    const nav = tabs ? illNav(navPos, tabs, on) : "";
    return `<div class="wnd ill-wnd" data-shape="${s.shape}" data-menu="${navPos}" data-css="${vars(s)}"><b><i class="lg">A</i>${title}</b><div class="wbody">${navPos === "tabs" ? "" : nav}<div class="wmain"><div class="in">${body}</div>${foot}${navPos === "tabs" ? nav : ""}</div></div></div>`;
  };
  const figure = (cls, label, win) => `<figure class="ill ${cls}" role="img" aria-label="${esc(label)}">${win}</figure>`;
  // Rolling digits: each digit is a column of 0-9 that rolls up to its value (CSS only, see ill-roll).
  const roll = (digits) => [...digits].map((d) => `<span class="ill-col"><span class="ill-strip" data-css="--to:${d}">${"0123456789".split("").map((n) => `<i>${n}</i>`).join("")}</span></span>`).join("");
  const CHART = { mkt: "M0 40 L30 34 L60 46 L90 22 L120 30 L150 18 L180 26 L210 14 L240 30 L270 20 L300 28", min: "M0 62 L30 58 L60 66 L90 50 L120 60 L150 52 L180 44 L210 58 L240 50 L270 56 L300 48" };
  const winChart = `<svg class="ill-chart" viewBox="0 0 300 90" preserveAspectRatio="none" aria-hidden="true"><path class="ill-area" d="${CHART.mkt} V90 H0 Z"/><path class="ill-line ill-mkt" d="${CHART.mkt}"/><path class="ill-line ill-min" d="${CHART.min}"/></svg>`;
  // The item list of a side panel; the first row is the chosen one and always shows.
  const winItems = (names) => names.map((n, i) => `<div class="ln${i ? "" : " on"}">${it(n)}<span>${money(itemByName(n).min)}</span></div>`).join("");

  const illBuy = (s) => {
    const offers = [[86, 2, 20, 9900, 20500], [91, 3, 20, 10500, 8500], [91, 1, 40, 10500, 17000], [93, 4, 80, 10700, 18000]];
    const cells = ([p, v, q, u, g]) => `<span class="${p < 100 ? "g" : "d"}">${p}%</span><span class="ill-s">${v}</span><span class="ill-s">${q}</span><span>${money(u)}</span><span class="g">+${money(g)}</span>`;
    const btn = `<span class="ill-btn"><span class="ill-b1">${tx("btn.buy")}</span><span class="ill-b2">${tx("btn.confirm")}</span></span>`;
    const head = `<div class="ill-r ill-hdr"><span>${tx("col.mkt")}</span><span class="ill-s">${tx("col.sellers")}</span><span class="ill-s">${tx("col.qty")}</span><span>${tx("col.unit")}</span><span>${tx("col.profit")}</span><span></span></div>`;
    const rows = offers.map((o, i) => (i
      ? `<div class="ill-r">${cells(o)}<span>${btn}</span></div>`
      : `<div class="ill-slot"><div class="ill-r ill-best">${cells(o)}<span>${btn}</span></div><span class="ill-done">${tx("buy.done")}</span></div>`)).join("");
    const body = `<div class="pn ill-side"><div class="ill-hd">${tx("buy.items")}</div>${winItems(["Tela rúnica", "Mena de torio", "Hierro negro", "Loto negro"])}</div>
      <div class="ill-main"><div class="ill-h">${it("Tela rúnica")}<span class="ill-m">${tx("buy.range")}</span></div>
      <div class="ill-legend"><span class="ill-k1">${tx("buy.min")}</span><span class="ill-k2">${tx("buy.market")}</span></div>${winChart}
      <div class="pn ill-tb">${head}${rows}</div></div>`;
    return figure("ill-buy", tx("f.buy.a"), illWin(s, tx("win.ah"), TABS.ah, 0, body));
  };

  const illSell = (s) => {
    const form = `<div class="ill-fh">${it("Polvo ilusorio")}</div><div class="ill-form"><div><small>${tx("sell.qty")}</small><b>30</b></div><div><small>${tx("sell.unit")}</small><b class="ill-price"><span class="ill-ph">—</span><span class="ill-pv">${money(13500)}</span></b></div><div><small>${tx("sell.dur")}</small><b>8h</b></div></div>`;
    const warn = `<div class="ill-warn"><span>${tx("sell.warn")}</span>${money(14200)}</div>`;
    const comp = [[93, 3, 12, 13500], [97, 1, 8, 14100], [100, 2, 6, 14500], [104, 1, 20, 15100]];
    const rows = comp.map(([p, v, q, u]) => `<div class="ill-r"><span class="g">${p}%</span><span class="ill-s">${v}</span><span class="ill-s">${q}</span><span>${money(u)}</span></div>`).join("");
    const head = `<div class="ill-r ill-hdr"><span>${tx("col.mkt")}</span><span class="ill-s">${tx("col.sellers")}</span><span class="ill-s">${tx("col.qty")}</span><span>${tx("col.unit")}</span></div>`;
    const body = `<div class="pn ill-side"><div class="ill-hd">${tx("buy.items")}</div>${winItems(["Polvo ilusorio", "Tela rúnica", "Hierro negro", "Seda de araña"])}</div>
      <div class="ill-main">${form}${warn}<div class="ill-hd">${tx("sell.comp")}</div><div class="pn ill-tb">${head}${rows}</div></div>`;
    return figure("ill-sell", tx("f.sell.a"), illWin(s, tx("win.ah"), TABS.ah, 1, body));
  };

  const illSn = (s) => {
    const found = [["Tela rúnica", 85, 2400], ["Hierro negro", 93, 6200], ["Loto negro", 93, 5 * G + 40 * S], ["Esmeralda enorme", 94, 2 * G + 20 * S]];
    // The percentage column is the first to go when the window is narrow, so the names keep their width.
    const rows = found.map(([n, p, g], i) => `<div class="ill-r ill-drop" data-css="--i:${i}">${it(n)}<span class="g ill-s">${p}%</span><span>${money(itemByName(n).min)}</span><span class="g">+${money(g)}</span></div>`).join("");
    const head = `<div class="ill-r ill-hdr"><span>${tx("col.item")}</span><span class="ill-s">${tx("col.mkt")}</span><span>${tx("col.unit")}</span><span>${tx("col.profit")}</span></div>`;
    const body = `<div class="pn ill-side ill-sn-side"><div class="ill-kv"><span>${tx("sn.max")}</span><b>80%</b></div><span class="ill-chip">${tx("sn.run")}</span></div>
      <div class="ill-main"><div class="ill-h"><b>${tx("sn.title")}</b><span class="ill-m">${tx("sn.gangs")} 4</span></div><div class="pn ill-tb">${head}${rows}</div></div>`;
    return figure("ill-sn", tx("f.sn.a"), illWin(s, tx("win.ah"), TABS.ah, 2, body));
  };

  const illList = (s) => {
    const row = (n, p) => `<div class="ln">${it(n)}<span>${p}</span></div>`;
    const added = `<div class="ln ill-new">${it("Frasco de titanes")}<span class="ill-price"><span class="ill-ph">—</span><span class="ill-pv">${money(35 * G)}</span></span></div>`;
    const body = `<div class="ill-main"><div class="ill-hd">${tx("list.g1")}</div>${row("Loto negro", money(88 * G))}${row("Mena de torio", money(1 * G + 95 * S))}${added}
      <div class="ill-hd">${tx("list.g2")}</div>${row("Tela rúnica", money(98 * S))}</div>`;
    return figure("ill-list", tx("f.list.a"), illWin(s, tx("win.list"), null, -1, body, `<div class="ill-wfoot">${tx("list.foot")}</div>`));
  };

  const illMail = (s) => {
    // Sales bring gold, so they add to the total. Purchases bring items: they show the item and how many.
    const letters = [["sale", "Hierro negro", 8 * G + 40 * S], ["buy", "Mena de torio", 4], ["sale", "Seda de araña", 14 * G], ["buy", "Cuero rugoso", 2]];
    const total = letters.reduce((t, [kind, , v]) => (kind === "sale" ? t + v : t), 0);
    const rows = letters.map(([kind, n, v], i) => `<div class="ln"><span class="ill-subj">${tx(kind === "sale" ? "mail.sale" : "mail.buy")}: ${esc(itemByName(n)[lang])}</span><span class="ill-val">${kind === "sale" ? money(v) : `${icon(itemByName(n))}<span class="ill-qty">×${v}</span>`}</span><span class="ill-got" data-css="--i:${i}">${tx("mail.got")}</span></div>`).join("");
    const gold = String(Math.floor(total / G)), silver = String(Math.floor((total % G) / S)).padStart(2, "0"), copper = String(total % S).padStart(2, "0");
    const body = `<div class="ill-main"><div class="ill-h"><b>${tx("win.mail")}</b><span class="ill-m">${tx("mail.sub")}</span></div>${rows}
      <div class="ill-foot"><span>${tx("mail.total")}</span><span class="money">${roll(gold)}<i>g</i> ${roll(silver)}<i class="s">s</i> ${roll(copper)}<i class="c">c</i></span></div></div>`;
    return figure("ill-mail", tx("f.mail.a"), illWin(s, tx("win.correo"), TABS.mail, 0, body));
  };

  const illProf = (s) => {
    // Each recipe's cost is the sum of its materials' prices; its sale is the product's price. Rows are sorted by profit.
    const RECIPES = [["Capa de seda de araña", [["Seda de araña", 2]]], ["Bolsa de tela rúnica", [["Tela rúnica", 2]]], ["Pantalones de lino", [["Tela de lino", 4]]], ["Guantes de lino", [["Tela de lino", 2]]]];
    const recipes = RECIPES.map(([n, mats]) => {
      const cost = mats.reduce((t, [m, q]) => t + itemByName(m).min * q, 0), sale = itemByName(n).min;
      return { n, cost, sale, profit: sale - cost };
    }).sort((a, b) => b.profit - a.profit);
    // The page first shows them in the reverse order, then each row slides to its place.
    const start = RECIPES.map(([n]) => n).reverse();
    const rows = recipes.map((r, j) => `<div class="ill-r ill-pr" data-css="--from:${(start.indexOf(r.n) - j) * 30}px"><span class="ill-it">${item(itemByName(r.n))}</span><span class="ill-s">${money(r.cost)}</span><span class="ill-s">${money(r.sale)}</span><span class="g">+${money(r.profit)}${j ? "" : ` <em class="ill-tag" title="${tx("prof.best")}"><span class="ill-tag-word">${tx("prof.best")}</span><span class="ill-tag-star" aria-hidden="true">★</span></em>`}</span></div>`).join("");
    const head = `<div class="ill-r ill-hdr"><span>${tx("col.recipe")}</span><span class="ill-s">${tx("col.cost")}</span><span class="ill-s">${tx("col.sale")}</span><span>${tx("col.profit")}</span></div>`;
    const body = `<div class="ill-main"><div class="ill-hd">${tx("prof.cat")}</div><div class="pn ill-tb ill-tb-prof">${head}${rows}</div></div>`;
    return figure("ill-prof", tx("f.prof.a"), illWin(s, tx("win.prof"), TABS.prof, 0, body));
  };

  // The six windows in the hero's skin, in the page's reading order.
  // Alts (Correo, tab Alts): where each bag item goes, by the addon's order: item, category, search, then the market alt.
  // Demo: the market alt takes everything; a category goes to Venka, then one item to Sorin. Base state: all three levels.
  const illAlts = (s) => {
    const plan = [
      ["Tela rúnica", "ill-step1", "Venka", "alts.cat"],
      ["Tela de lino", "ill-step1", "Venka", "alts.cat"],
      ["Mena de torio", "ill-step2", "Sorin", "alt.item"],
      ["Hierro negro", "", "", ""],
      ["Cuero rugoso", "", "", ""],
    ];
    const rows = plan.map(([n, step, alt, why]) => {
      const to = alt ? `<span class="ill-to"><span class="ill-m1">Brumalt</span><span class="ill-m2">${alt}</span></span>` : `<span class="ill-to"><span>Brumalt</span></span>`;
      const reason = alt ? `<span class="ill-why"><span class="ill-m1">${tx("alts.mkt")}</span><span class="ill-m2">${tx(why)}</span></span>` : `<span class="ill-why"><span>${tx("alts.mkt")}</span></span>`;
      return `<div class="ill-r ill-ar${step ? " " + step : ""}"><span class="ill-it">${it(n)}</span>${to}${reason}</div>`;
    }).join("");
    const alts = `<div class="ill-altl"><div class="ln on"><span>Brumalt</span><span class="ill-tagmk">${tx("alts.star")}</span></div><div class="ln"><span>Venka</span><span>${tx("alts.rule")}</span></div><div class="ln"><span>Sorin</span><span>${tx("alts.rule")}</span></div></div>`;
    const body = `<div class="ill-main"><div class="ill-h"><b>${tx("tab.alts")}</b><span class="ill-m">${tx("alts.sub")}</span></div><div class="ill-altsb">${alts}<div class="pn ill-tb ill-tb-alts"><div class="ill-r ill-hdr"><span>${tx("alt.item")}</span><span>${tx("alt.to")}</span><span>${tx("alt.why")}</span></div>${rows}</div></div></div>`;
    return figure("ill-alts", tx("f.alts.a"), illWin(s, tx("win.correo"), TABS.mail, 2, body));
  };

  // The item finder: owned items only, by character and by source (the finder's sources), no prices.
  // Demo: the box types "runi" (the list shows Tela rúnica), then "; lino" and Tela de lino comes in. Base state: both.
  const illFinder = (s) => {
    const src = (list) => list.map(([k, n]) => `${tx(`fin.${k}`)} ${n}`).join(" · ");
    const who = [["Brumalt", [["bag", 12], ["bank", 40]]], ["Venka", [["bag", 3], ["mail", 5]]], ["Sorin", [["auction", 8]]]];
    const details = who.map(([c, l]) => `<div class="ill-det"><span>${c}</span><span>${src(l)}</span></div>`).join("") + `<div class="ill-det ill-dtot"><span>${tx("fin.total")}</span><span>68 ${tx("fin.units")}</span></div>`;
    const row = (n, units, cls) => `<div class="ill-r ill-fr${cls ? " " + cls : ""}">${it(n)}<span class="g">${units} ${tx("fin.units")}</span></div>`;
    const count = `<span class="ill-cnt"><span class="ill-c1">1</span><span class="ill-c2">2</span></span>`;
    const body = `<div class="ill-main"><div class="ill-box"><span class="ill-q1">runi</span><span class="ill-q2">runi; lino</span></div><div class="ill-h"><b>${tx("fin.owned")} · ${count}</b></div><div class="pn ill-tb ill-tb-fin">${row("Tela rúnica", 52 + 8 + 8, "")}${details}${row("Tela de lino", 40, "ill-fadd")}</div></div>`;
    return figure("ill-finder", tx("f.finder.a"), illWin(s, tx("win.finder"), null, -1, body, `<div class="ill-foot"><span>${tx("fin.keys")}</span></div>`));
  };

  const REEL = ["buy", "sell", "sn", "list", "mail", "alts", "finder", "prof"];
  const reelName = { buy: "tab.buy", sell: "tab.sell", sn: "tab.sniper", list: "reel.list", mail: "win.mail", alts: "tab.alts", finder: "reel.finder", prof: "win.prof" };
  const reelFigs = () => {
    const s = ALL.find((x) => x.id === heroSkin);
    return { buy: illBuy(s), sell: illSell(s), sn: illSn(s), list: illList(s), mail: illMail(s), alts: illAlts(s), finder: illFinder(s), prof: illProf(s) };
  };

  // ---- Home reel: one window at a time. Each window plays its demo, rests, and the next one comes ----
  // The bar under a name is the timer: its CSS animation lasts one cycle (.reel-tab.on .reel-bar b) and its end moves the reel on,
  // so no JavaScript timer runs and nothing is left behind when the view or the language changes.
  // A pause stops the bar, the demo and the entry together (.is-paused in CSS). `holds` lists why the reel waits.
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const reel = { at: 0, manual: false, paused: false, holds: new Set(["offscreen"]) };
  let reelGo = false, reelIO = null, lastView = null, swipe = null;
  const PAUSE_ICON = '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>';
  const PLAY_ICON = '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4l13 8-13 8z"/></svg>';
  // The six names with their bars, the play button, the windows and their captions. Each stack is one grid cell, so its height is the tallest one.
  const reelHTML = () => {
    const figs = reelFigs();
    const tabs = REEL.map((k, i) => {
      const on = i === reel.at;
      return `<button class="reel-tab${on ? " on" : ""}" type="button" role="tab" id="rt-${k}" aria-controls="rp-${k}" aria-selected="${on}" tabindex="${on ? 0 : -1}" data-reel="${i}"><span class="reel-name">${tx(reelName[k])}</span><span class="reel-bar" aria-hidden="true"><b></b></span></button>`;
    }).join("");
    const pics = REEL.map((k, i) => {
      const on = i === reel.at;
      return `<div class="reel-fig${on ? " on" : ""}${on && reelGo ? " go" : ""}" role="tabpanel" id="rp-${k}" aria-labelledby="rt-${k}" tabindex="0">${figs[k]}</div>`;
    }).join("");
    const caps = REEL.map((k, i) => `<div class="reel-cap${i === reel.at ? " on" : ""}"><h3>${tx(`f.${k}.t`)}</h3><p>${tx(`f.${k}.p`)}</p></div>`).join("");
    return `<div class="reel" id="reel"><div class="reel-top"><div class="reel-tabs" role="tablist" aria-label="${tx("reel.label")}">${tabs}</div><button class="reel-ctl" type="button" data-reel-ctl></button></div><div class="reel-stage"><div class="reel-figs">${pics}</div><div class="reel-caps">${caps}</div></div></div>`;
  };
  // The play state on the page: the class that pauses the CSS, and the icon and name of the button.
  const reelSync = () => {
    const el = document.getElementById("reel");
    if (!el) return;
    el.classList.toggle("is-paused", reel.paused || reel.holds.size > 0);
    const running = !reel.paused && !reel.manual, ctl = el.querySelector("[data-reel-ctl]"), label = running ? tx("reel.pause") : tx("reel.play");
    ctl.innerHTML = running ? PAUSE_ICON : PLAY_ICON;
    ctl.setAttribute("aria-label", label);
    ctl.title = label;
  };
  const hold = (why, on) => { reel.holds[on ? "add" : "delete"](why); reelSync(); };
  // Shows window i: its tab, its window and caption, and its demo as it comes in. `replay` restarts the same window.
  const reelShow = (i, replay) => {
    const el = document.getElementById("reel");
    if (!el) return;
    const changed = i !== reel.at;
    reel.at = i;
    const tabs = el.querySelectorAll(".reel-tab"), pics = el.querySelectorAll(".reel-fig"), caps = el.querySelectorAll(".reel-cap");
    tabs.forEach((t, n) => { const on = n === i; t.classList.toggle("on", on); t.setAttribute("aria-selected", String(on)); t.tabIndex = on ? 0 : -1; });
    pics.forEach((p) => p.classList.remove("go"));
    pics.forEach((p, n) => p.classList.toggle("on", n === i));
    caps.forEach((p, n) => p.classList.toggle("on", n === i));
    if (!changed && replay) { const b = tabs[i].querySelector("b"); b.style.animation = "none"; void b.offsetWidth; b.style.animation = ""; }
    if (!still.matches) { void pics[i].offsetWidth; pics[i].classList.add("go"); }
    reelSync();
  };
  // A window chosen by hand: it plays once and stays until play is pressed.
  const reelPick = (i) => { reel.manual = true; reel.paused = false; reelShow(i, true); };
  // Pause and play. Play after a hand choice moves on from that window, which plays its demo again first.
  const reelToggle = () => {
    if (reel.paused) reel.paused = false;
    else if (reel.manual) { reel.manual = false; reelShow(reel.at, true); return; }
    else reel.paused = true;
    reelSync();
  };
  // Runs after each render: a new visit plays the demos, a language or skin change shows the final state at once.
  // The view-wide listeners below find the reel by its id, so a re-render needs no cleanup.
  const reelBind = () => {
    reelIO?.disconnect();
    reelIO = null;
    const el = document.getElementById("reel");
    if (!el) return;
    const stage = el.querySelector(".reel-stage");
    reel.holds.delete("pointer");
    reel.holds.delete("focus");
    if (stage.matches(":hover")) reel.holds.add("pointer");
    if (stage.contains(document.activeElement)) reel.holds.add("focus");
    if ("IntersectionObserver" in window) {
      reel.holds.add("offscreen");
      reelIO = new IntersectionObserver(([en]) => hold("offscreen", !en.isIntersecting), { threshold: 0.25 });
      reelIO.observe(el);
    } else reel.holds.delete("offscreen");
    reelSync();
  };
  // When the bar of the shown window ends, the reel moves on, unless a visitor chose the window or paused it.
  document.addEventListener("animationend", (e) => {
    if (e.animationName !== "reel-fill" || reel.manual || reel.paused || !e.target.closest?.("#reel")) return;
    reelShow((reel.at + 1) % REEL.length, false);
  });
  document.addEventListener("visibilitychange", () => hold("hidden", document.hidden));
  if (document.hidden) reel.holds.add("hidden");
  document.addEventListener("pointerover", (e) => { if (e.target.closest?.(".reel-stage")) hold("pointer", true); });
  document.addEventListener("pointerout", (e) => { if (e.target.closest?.(".reel-stage") && !e.relatedTarget?.closest?.(".reel-stage")) hold("pointer", false); });
  document.addEventListener("focusin", (e) => { if (e.target.closest?.(".reel-stage")) hold("focus", true); });
  document.addEventListener("focusout", (e) => { if (e.target.closest?.(".reel-stage") && !e.relatedTarget?.closest?.(".reel-stage")) hold("focus", false); });
  // Arrow keys, Home and End move along the names; a swipe left or right on a phone does the same.
  document.addEventListener("keydown", (e) => {
    const t = e.target.closest?.(".reel-tab");
    if (!t) return;
    const n = REEL.length, i = +t.dataset.reel;
    const to = { ArrowRight: (i + 1) % n, ArrowLeft: (i + n - 1) % n, Home: 0, End: n - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    reelPick(to);
    document.getElementById(`rt-${REEL[to]}`).focus();
  });
  document.addEventListener("pointerdown", (e) => { swipe = e.pointerType === "touch" && e.target.closest?.(".reel-stage") ? { x: e.clientX, y: e.clientY } : null; });
  document.addEventListener("pointerup", (e) => {
    if (!swipe) return;
    const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
    swipe = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) reelPick((reel.at + (dx < 0 ? 1 : REEL.length - 1)) % REEL.length);
  });

  // ---- Extras and the addons flow: miniatures of the addon's own windows, painted with the hero's skin ----
  // Inline styles are not written into the markup: data-css holds them and hydrate() sets them with CSSOM after each render.
  const hydrate = (root = document) => {
    const els = [...root.querySelectorAll("[data-css]")];
    if (root.matches?.("[data-css]")) els.unshift(root);
    for (const el of els) {
      for (const decl of el.dataset.css.split(";")) {
        const i = decl.indexOf(":");
        if (i > 0) el.style.setProperty(decl.slice(0, i).trim(), decl.slice(i + 1).trim());
      }
    }
  };
  // The skin the hero shows: its variables and shape paint every [data-frame] block, so a new colour shows at once.
  const frameSkin = () => ALL.find((x) => x.id === heroSkin) || ALL[0];
  const frameCss = () => vars(frameSkin());
  // Smart search as the addon does it: ";" splits the parts, case and accents are ignored, any part that matches shows the item.
  const foldOne = (c) => c.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const foldAll = (s) => [...s].map(foldOne).join("");
  const exParts = (q) => q.split(";").map((p) => foldAll(p.trim())).filter(Boolean);
  const EX_IDS = [14047, 14227, 10620, 11370, 3860, 13468, 9187, 13510, 7068, 16204, 8170, 90001];
  // Marks the matched letters of a name. Each letter folds to one character, so the match indexes line up with the letters.
  const markName = (name, parts) => {
    const chars = [...name], joined = chars.map(foldOne).join(""), mask = chars.map(() => false);
    for (const p of parts) {
      let i = joined.indexOf(p);
      while (i >= 0) { for (let k = i; k < i + p.length; k++) mask[k] = true; i = joined.indexOf(p, i + 1); }
    }
    let out = "", on = false;
    chars.forEach((c, k) => {
      if (mask[k] !== on) { out += on ? "</mark>" : "<mark>"; on = mask[k]; }
      out += esc(c);
    });
    return out + (on ? "</mark>" : "");
  };
  const exRows = (q) => {
    const parts = exParts(q);
    const hits = EX_IDS.map(itemOf).filter((i) => !parts.length || parts.some((p) => foldAll(i[lang]).includes(p)));
    if (!hits.length) return `<li class="ex-none">${tx("ex.none")}</li>`;
    return hits.map((i) => `<li>${icon(i)}<span>${markName(i[lang], parts)}</span></li>`).join("");
  };
  // Digits of the farm counter: the home windows' roll (CSS only), resting on the final value.
  const rollEx = (digits) => [...digits].map((d) => `<span class="ill-col"><span class="ill-strip" data-css="--to:${d}">${"0123456789".split("").map((n) => `<i>${n}</i>`).join("")}</span></span>`).join("");
  // A window with the addon's chrome (logo, title, body); the skin variables come from the enclosing [data-frame] block.
  const winFr = (title, body) => `<div class="wnd" data-shape="${frameSkin().shape}" data-menu="${navPos}"><b><i class="lg">A</i>${title}</b><div class="wbody"><div class="wmain"><div class="in">${body}</div></div></div></div>`;
  const frame = (cls, body) => `<section class="band ${cls}" data-frame data-css="${frameCss()}">${body}</section>`;
  const ROW = 14047, LOW = 9800, MKT = 11500, NPC = 1200;
  // Extras: each piece has its name above its panel; the search takes the left two thirds and both rows.
  const extrasHTML = () => {
    return frame("extras-band", `<h2>${tx("ex.h")}</h2>
      <div class="ex-grid">
        <figure class="ex ex-find"><figcaption>${tx("ex.find.t")}</figcaption>${winFr(tx("win.finder"), `<input id="ex-find" type="search" value="" autocomplete="off" aria-label="${esc(tx("win.finder"))}" placeholder="${esc(tx("ex.find.in"))}"><ul class="ex-res" id="ex-res" aria-live="polite">${exRows("")}</ul>`)}</figure>
        <figure class="ex ex-farm" id="farm"><figcaption>${tx("ex.farm.t")}</figcaption>${winFr("Farm", `<div class="fm"><small class="note">${tx("ex.gold")}</small><b class="fm-v">${rollEx("2")}<i>g</i>${rollEx("35")}<i>s</i>${rollEx("00")}<i>c</i></b></div>`)}</figure>
        <figure class="ex ex-tip"><figcaption>${tx("ex.tip.t")}</figcaption><div class="tt"><div class="tt-name"><span class="it">${item(itemOf(ROW))}</span></div>
          <div class="tt-l"><span>${tx("ex.tip.mkt")}</span><b>${money(MKT)}</b></div>
          <div class="tt-l"><span>${tx("ex.tip.min")}</span><b>${money(LOW)}</b></div>
          <div class="tt-l"><span>${tx("ex.tip.stock")}</span><b>68 ${tx("fin.units")}</b></div>
          <div class="tt-l"><span>${tx("ex.tip.npc")}</span><b>${money(NPC)}</b></div></div></figure>
      </div>
      <p class="ex-lang-line">${tx("ex.lang.t")}</p>`);
  };
  // Addons: TradeSkillMaster, the Agio window (the main piece) and another addon's tooltip, all centred on one line.
  // Each side keeps its name above its panel without moving the panel off the line.
  const flowHTML = () => frame("flow-band", `<h2>${tx("flow.h")}</h2>
      <div class="flow" id="flow">
        <div class="fl-side fl-p1"><p class="fl-name">${tx("flow.tsm")}<span class="fl-tag">${tx("flow.test")}</span></p>
          <div class="fl-panel"><div class="fl-row"><span class="it">${item(itemOf(ROW))}</span><span>${money(LOW)}</span></div></div></div>
        <div class="fl-link l1"><span class="fl-chip">${money(LOW)}</span><p class="fl-cap">${tx("flow.l1")}</p></div>
        <div class="fl-main">${winFr(tx("win.ah"), `<div class="fl-row"><span class="it">${item(itemOf(ROW))}</span><span>${money(LOW)}</span></div><p class="fl-src">${tx("flow.origin")}</p>`)}</div>
        <div class="fl-link l2"><span class="fl-chip">${money(LOW)}</span><p class="fl-cap">${tx("flow.l2")}</p></div>
        <div class="fl-side fl-p2"><p class="fl-name">${tx("flow.other")}</p>
          <div class="tt"><div class="tt-name"><span class="it">${item(itemOf(ROW))}</span></div><div class="tt-l"><span>${tx("ex.tip.min")}</span><b>${money(LOW)}</b></div></div></div>
      </div>`);
  // Once, when a block enters the screen: the chips travel and the farm counts. Reduced motion, or no observer: the final state stays.
  let homeIO = null;
  const homeLeave = () => { homeIO?.disconnect(); homeIO = null; };
  const homeBind = () => {
    homeLeave();
    if (still.matches || !("IntersectionObserver" in window)) return;
    const enter = { flow: "in", farm: "go" };
    homeIO = new IntersectionObserver((entries) => entries.forEach((en) => {
      if (!en.isIntersecting) return;
      homeIO.unobserve(en.target);
      en.target.classList.add(enter[en.target.id]);
    }), { threshold: 0.5 });
    for (const id of Object.keys(enter)) { const el = document.getElementById(id); if (el) homeIO.observe(el); }
  };
  // A skin change repaints the frames in place (variables and shape), without redrawing the page.
  const frameSkins = () => document.querySelectorAll("[data-frame]").forEach((el) => {
    el.dataset.css = frameCss();
    el.querySelectorAll("[data-shape]").forEach((w) => { w.dataset.shape = frameSkin().shape; });
    hydrate(el);
  });
  document.addEventListener("input", (e) => {
    if (e.target.id === "ex-find") document.getElementById("ex-res").innerHTML = exRows(e.target.value);
  });

  // ---- Ready-made lists (prototype only: ready-data.js is not in the public build, so FULL alone turns them on) ----
  // The three cheap dungeon lists first (healer, tank, DPS), then the rest in their order.
  const READY = FULL && typeof READY_LISTS !== "undefined" ? [...READY_LISTS].sort((x, y) => (y.cheap ? 1 : 0) - (x.cheap ? 1 : 0)) : [];
  const readyItemList = FULL && typeof READY_ITEMS !== "undefined" ? [...READY_ITEMS.values()] : [];
  const readyOf = (key) => READY.find((x) => x.key === key) || null;
  const nm = (o) => o[lang];
  const uniqueIds = (groups) => [...new Set(groups.flatMap((g) => g.items.map((i) => i.id)))];
  // The unit price of a ready-made item: the lowest price of the chosen house (public), or the sample's reference (prototype).
  const unitOf = (i) => (LIVE ? (priceOf(i.id)?.min ?? null) : Math.round((i.ref * factor()) / S) * S);
  // The sum of groups (an item without a price counts nothing) and how many items have none.
  const rSum = (groups) => groups.reduce((a, g) => a + g.items.reduce((b, i) => b + (unitOf(i) ?? 0) * (i.qty || 1), 0), 0);
  const rMissing = (groups) => groups.reduce((a, g) => a + g.items.filter((i) => unitOf(i) === null).length, 0);
  const readyTotal = (groups) => settled(`${money(rSum(groups))}${rMissing(groups) ? ` · ${L(`faltan ${rMissing(groups)} precios`, `${rMissing(groups)} prices missing`)}` : ""}`);
  // The approximate cost on a row: a dungeon list is all of its groups; the DPS list is a range, Physical or Casters with Emergency.
  const readyCost = (l) => {
    if (LIVE && live.state !== "ok") return settled("");
    if (l.role !== "dps") return money(rSum(l.groups));
    const a = rSum(readyGroups(l, "phys")), b = rSum(readyGroups(l, "magic"));
    return `${money(Math.min(a, b))}–${money(Math.max(a, b))}`;
  };
  const readyDate = () => new Date(READY_PRICES_DATE + "T12:00:00").toLocaleDateString(lang === "en" ? "en-GB" : "es", { day: "numeric", month: "short", year: "numeric" });
  // A search of ";" parts: every part must match one of the names (accents and case ignored, as the examples search).
  const fits = (names, parts) => parts.every((p) => names.some((n) => foldAll(n).includes(p)));
  const itemNames = (ids) => ids.flatMap((id) => { const i = itemOf(id); return i ? [i.es, i.en] : []; });
  const readyNames = (l) => [l.name.es, l.name.en, ...l.groups.flatMap((g) => g.items.flatMap((i) => [i.es, i.en]))];
  const readyRow = (l, on) => {
    const sub = l.cheap ? `<small class="rl-sub">${LIVE ? L("Total", "Total") : L("Aprox.", "Approx.")} ${readyCost(l)}</small>`
      : l.key === "raid_consumes" ? `<small class="rl-sub">${L("Ya viene en Agio", "Comes with Agio")}</small>` : "";
    return `<button type="button" data-ready="${l.key}" aria-pressed="${on}"><span class="rl-name"><span>${esc(nm(l.name))}</span>${sub}</span><small>${uniqueIds(l.groups).length}</small></button>`;
  };
  const readyGroupBox = (g) => `<div class="rl-group"><div class="rl-gh"><h3>${esc(nm(g.name))}</h3><small>${L("Total", "Total")} ${money(rSum([g]))}</small></div>${g.items.map((i) =>
    `<div class="rl-row"><span class="it">${item(i)}</span><span class="rl-meta">${i.qty ? `<span>×${i.qty}</span>` : ""}<span>${settled(cash(unitOf(i)))}</span><b>${settled(cash(unitOf(i) === null ? null : unitOf(i) * (i.qty || 1)))}</b></span></div>`).join("")}</div>`;
  // The opened ready-made list: read-only, in the place of an own list. Its prices follow the house chosen here.
  const readyBox = (l) => {
    const groups = readyGroups(l, readyVariant), n = uniqueIds(groups).length;
    const houses = LIVE ? "" : `<div class="seg" role="group" aria-label="${L("Casa", "House")}">${HOUSES.map((h) => `<button type="button" data-house="${h[0]}" aria-pressed="${h[0] === house}">${L(h[1], h[2])}</button>`).join("")}</div>`;
    const variants = l.role === "dps" ? `<div class="seg" role="group" aria-label="${L("Elige", "Choose")}">${[["phys", L("Físico", "Physical")], ["magic", L("Mágico", "Casters")]].map(([k, t]) => `<button type="button" data-rvariant="${k}" aria-pressed="${k === readyVariant}">${t}</button>`).join("")}</div>` : "";
    return `<div class="box rl-box"><div class="list-head"><h2 class="grow rl-title">${esc(nm(l.name))}</h2><div class="list-acts"><button class="main" type="button" data-do="rcopy">${L("Copiar para Agio", "Copy for Agio")}</button><button type="button" data-do="rsave">${L("Guardar en mis listas", "Save to my lists")}</button></div></div>
      <div class="rl-tools">${houses}${variants}</div>
      <p class="note">${L("En Agio: pestaña Comprar, icono Listas, «Importar como nueva».", "In Agio: Buy tab, Lists icon, «Import as new».")}</p>
      <p class="note">${LIVE ? `${L(`${n} objetos · total `, `${n} items · total `)}${readyTotal(groups)}` : `${L(`${n} objetos · aprox. `, `${n} items · approx. `)}${money(rSum(groups))} · ${L("precios del", "prices of")} ${readyDate()}`}</p>
      ${groups.map(readyGroupBox).join("")}
      <div class="rl-back-row"><button class="quiet rl-back" type="button" data-do="rback">← ${L("Listas", "Lists")}</button></div></div>`;
  };
  // The left column of the Lists page: the search, the player's lists, then the ready-made ones.
  const sideLists = () => {
    const parts = exParts(listFind);
    const own = lists.map((x, n) => ({ x, n })).filter(({ x }) => !parts.length || fits([x.name, ...itemNames(x.groups.flatMap((g) => g.items))], parts));
    const ready = READY.filter((l) => !parts.length || fits(readyNames(l), parts));
    const ownRows = own.map(({ x, n }) => `<button type="button" data-list="${n}" aria-pressed="${!readySel && n === cur}"><span>${esc(x.name)}</span><small>${count(x)}</small></button>`).join("");
    const none = !lists.length ? `<p class="note">${L("Todavía no tienes listas. Crea una o importa las de Agio.", "You have no lists yet. Make one or import yours from Agio.")}</p>` : "";
    return `<div class="rl-side"><input id="listFind" type="search" value="${esc(listFind)}" autocomplete="off" placeholder="${L("Buscar lista u objeto", "Search a list or item")}" aria-label="${L("Buscar lista u objeto", "Search a list or item")}">
      <div class="pick">${ownRows}</div>${own.length || !lists.length ? "" : `<p class="note">${L("Ninguna lista tuya coincide.", "None of your lists match.")}</p>`}${none}
      ${ready.length ? `<h3 class="rl-head">${L("Listas hechas", "Ready-made lists")}</h3><div class="pick">${ready.map((l) => readyRow(l, readySel === l.key)).join("")}</div>` : `<p class="note">${L("Ninguna lista hecha coincide.", "No ready-made list matches.")}</p>`}</div>`;
  };

  const PAGES = {
    inicio: () => `
      <section class="band hero"><div class="hero-copy">
        <h1>${L("Todo tu oro, en un solo addon", "All your gold, in one addon")}</h1>
        <p>${L("Agio reúne la subasta, el correo, las profesiones, el farmeo y la contabilidad de World of Warcraft: Forever. Te muestra qué comprar, a cuánto vender y qué fabricar; tú decides cada clic.", "Agio brings together the auction house, mail, professions, farming and accounting of World of Warcraft: Forever. It shows you what to buy, what price to sell at and what to craft; every click is yours.")}</p>
        <div class="row"><button class="main" type="button" disabled>${L("Descarga próximamente", "Download coming soon")}</button>${FULL ? `<a class="btn" href="${pageHref("listas")}">${L("Crear una lista", "Make a list")}</a>` : ""}</div>
      </div>
        <div class="hero-set"><div><p class="note">${L("Prueba los colores que trae:", "Try its built-in colours:")}</p>${dots(ALL.filter((s) => BUILT_IN.includes(s.id)), heroSkin)}</div>${menuRow()}</div>
        <div class="hero-reel">${reelHTML()}<p class="note ex-sample">${tx("ex.sample")}</p></div></section>
      ${extrasHTML()}
      ${flowHTML()}
      <section class="band split"><div><h2>Agio Sync</h2><p>${L("Agio funciona solo. La app opcional Agio Sync añade historial de precios y precios de otras casas de subastas.", "Agio works on its own. The optional app Agio Sync adds price history and prices from other auction houses.")}</p><button class="main" type="button" disabled>${L("Descarga próximamente", "Download coming soon")}</button><ul class="sync-facts">${[[L("Opcional y gratis", "Optional and free"), "M12 3a9 9 0 100 18 9 9 0 000-18zM8.5 12.2l2.4 2.4 4.6-5.2"], [L("Código abierto próximamente", "Source code coming soon"), "M8 8l-4 4 4 4M16 8l4 4-4 4M14 5l-4 14"], [L("Funciona en segundo plano", "Works in the background"), "M12 3a9 9 0 100 18 9 9 0 000-18zM12 7.5V12l3 2"]].map(([t, d]) => `<li><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>${t}</li>`).join("")}</ul></div>
        <div><h2>${L("Preguntas", "Questions")}</h2>${[
          [L("¿Agio compra o vende solo?", "Does Agio buy or sell by itself?"), L("No. Cada compra y cada publicación necesita tu clic.", "No. Every purchase and every posting needs your click.")],
          [L("¿Necesito TSM o Agio Sync?", "Do I need TSM or Agio Sync?"), L("No. Agio funciona con tus propios escaneos. Con TSM o Agio Sync tiene más precios.", "No. Agio works with your own scans. With TSM or Agio Sync it has more prices.")],
          [L("¿Cómo paso una lista de la página al juego?", "How do I take a list into the game?"), L("Copia su texto aquí. En Agio, abre la lista con «Editar como texto» y elige «Importar como nueva».", "Copy its text here. In Agio, open the list with “Edit as text” and choose “Import as new”.")],
          [L("¿Los precios de la página son en vivo?", "Are the prices on this site live?"), L("No. Son los últimos conocidos, y siempre verás de cuándo son.", "No. They are the last known ones, and you always see how old they are.")],
        ].filter((_, k) => FULL || k < 2).map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join("")}</div></section>
      ${FULL ? `<section class="band copper split"><div><h2>${L("Prepara tus listas fuera del juego", "Prepare your lists outside the game")}</h2><p>${AUCTION ? L("Créalas en Listas, o en Subasta como en el juego: busca un objeto y agrégalo. Luego copia el texto y pégalo en Agio. No necesitas una cuenta.", "Make them in Lists, or in Auctions as in the game: find an item and add it. Then copy the text and paste it into Agio. No account needed.") : L("Ármalas aquí con precios a la vista, copia el texto y pégalo en Agio. No necesitas una cuenta.", "Build them here with prices in view, copy the text and paste it into Agio. No account needed.")}</p><div class="row"><a class="btn main" href="${pageHref("listas")}">${L("Crear una lista", "Make a list")}</a>${AUCTION ? `<a class="btn" href="${pageHref("subasta")}">${L("Agregar desde la subasta", "Add from the auctions")}</a>` : ""}</div></div>
        <div><h2>${L("Haz tu propia skin", "Make your own skin")}</h2><p>${L("Elige una forma y tres colores. Agio calcula el resto y te avisa si algo se lee mal.", "Choose a shape and three colours. Agio works out the rest and warns you if something is hard to read.")}</p><a class="btn" href="${pageHref("skins")}">${L("Abrir el editor", "Open the editor")}</a></div></section>
` : ""}
      <section class="band privacy"><p>${L("El addon no envía nada. Agio Sync puede compartir los precios de tus propios escaneos, y puedes desactivarlo.", "The addon sends nothing. Agio Sync can share the prices of your own scans, and you can turn it off.")}</p></section>`,

    ...(FULL ? {
    listas: () => {
      if (!lists.length && !readySel && READY.length) readySel = READY[0].key;
      const rl = readyOf(readySel);
      const l = rl ? null : lists[cur];
      const line = (id, at) => {
        const i = itemOf(id), p = priceOf(id);
        return `<tr data-item="${id}" data-at="${at}"><td><span class="it">${item(i)}</span></td><td>${settled(cash(p?.min))}</td><td>${settled(pctCell(p))}</td><td><button class="quiet" type="button" data-del="${id}" aria-label="${L("Quitar", "Remove")} ${esc(i[lang])}">×</button></td></tr>`;
      };
      const hits = query ? (LIVE ? searchCatalogue(query) : [...ITEMS, ...readyItemList].filter((i) => i[lang].toLowerCase().includes(query.toLowerCase()))).slice(0, 6) : [];
      return `<section class="band tool"><div class="head"><div><h1>${L("Listas de compra", "Buy lists")}</h1><p>${LIVE ? L("Se guardan en este navegador. Precios de la casa que elijas.", "Saved in this browser. Prices of the house you choose.") : L("Se guardan en este navegador. Precios de ejemplo.", "Saved in this browser. Sample prices.")}</p>${LIVE ? priceNote() : ""}</div>
        <div class="row"><button type="button" data-do="paste">${L("Importar", "Import")}</button><button type="button" data-do="new">${L("Lista nueva", "New list")}</button></div></div>
        ${LIVE ? houseBar(live.opt) : ""}
        ${pasting ? `<div class="box"><label for="listText">${L("Pega el texto exportado desde Agio", "Paste the text exported from Agio")}<textarea id="listText" spellcheck="false" placeholder='{"format":"agio-lists","version":1,...}'></textarea></label><div class="row"><button class="main" type="button" data-do="import">${L("Importar", "Import")}</button><button class="quiet" type="button" data-do="paste">${L("Cancelar", "Cancel")}</button></div></div>` : ""}
        ${gone ? `<div class="row"><p>${L("Lista eliminada", "List deleted")}</p><button type="button" data-do="undo">${L("Deshacer", "Undo")}</button></div>` : ""}
        <div class="cols">${sideLists()}
        ${rl ? readyBox(rl) : l ? `<div class="box"><div class="list-head"><label for="listName" class="grow">${L("Nombre", "Name")}<input id="listName" maxlength="${NAME_MAX}" value="${esc(l.name)}"></label><div class="list-acts"><button class="main" type="button" data-do="copy"${count(l) ? "" : " disabled"}>${L("Copiar para Agio", "Copy for Agio")}</button><button type="button" data-do="link"${count(l) ? "" : " disabled"}>${L("Copiar enlace", "Copy link")}</button><button class="quiet del" type="button" data-do="drop" title="${L("Eliminar lista", "Delete list")}" aria-label="${L("Eliminar lista", "Delete list")}"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg><span class="lbl">${L("Eliminar lista", "Delete list")}</span></button></div></div><label for="search">${L("Agregar un objeto", "Add an item")}<input id="search" type="search" value="${esc(query)}" placeholder="${L("Escribe su nombre", "Type its name")}" autocomplete="off"></label>
          <div class="found" id="hits">${hits.map((i) => `<button type="button" data-add="${i.id}">${item(i)}</button>`).join("")}</div>
          <table><thead><tr><th>${L("Objeto", "Item")}</th><th>${L("Mínimo", "Lowest")}</th><th>${L("% mercado", "% market")}</th><th></th></tr></thead><tbody>${l.groups.map((g, n) => `<tr class="grp" data-at="${n}"><td colspan="4"><div class="row"><input id="grp${n}" data-group="${n}" maxlength="${NAME_MAX}" value="${esc(g.name)}" aria-label="${L("Nombre del grupo", "Group name")}"><small>${g.items.length}</small>${l.groups.length > 1 ? `<button class="quiet" type="button" data-ungroup="${n}" title="${L("Quitar; sus objetos pasan a otro grupo", "Remove; its items move to another group")}" aria-label="${L("Quitar el grupo", "Remove the group")} ${esc(g.name)}">×</button>` : ""}</div></td></tr>${g.items.map((id) => line(id, n)).join("")}`).join("")}<tr class="add"><td colspan="4"><button class="quiet" type="button" data-do="group">+ ${L("Grupo nuevo", "New group")}</button></td></tr></tbody></table>
          ${l.groups.length > 1 && count(l) ? `<p class="note">${L("Arrastra un objeto para cambiarlo de grupo.", "Drag an item to move it to another group.")}</p>` : ""}
          </div>` : `<div class="box"><p>${L("Todavía no tienes listas. Crea una o importa las de Agio.", "You have no lists yet. Make one or import yours from Agio.")}</p></div>`}</div></section>`;
    },

    subasta: () => `<section class="band tool"><div class="head"><div><h1>${L("Ver subasta", "Browse auctions")}</h1><p>${L("Los mismos precios que ves en Agio. Ejemplo de hace 40 minutos; aquí no se compra.", "The same prices you see in Agio. A sample from 40 minutes ago; nothing is bought here.")}</p></div>
        <div class="seg" role="group" aria-label="${L("Casa", "House")}">${HOUSES.map((h) => `<button type="button" data-house="${h[0]}" aria-pressed="${h[0] === house}">${L(h[1], h[2])}</button>`).join("")}</div></div>
        <div class="browse ${lp.side === "left" ? "lp-l" : "lp-r"} ${lpShut() ? "lp-shut" : "lp-open"}">${lp.side === "left" ? (lpShut() ? lpEdge() : lpPanel()) : ""}<div class="side"><input id="find" type="search" value="${esc(find)}" autocomplete="off" placeholder="${L("Buscar un objeto", "Search for an item")}" aria-label="${L("Buscar un objeto", "Search for an item")}">
          <div class="seg wide" role="group" aria-label="${L("Lista", "List")}">${[["cats", L("Categorías", "Categories")], ["top", L("Más vendidos", "Best sellers")]].map(([k, n]) => `<button type="button" data-mode="${k}" aria-pressed="${k === listMode}">${n}</button>`).join("")}</div>
          ${listMode === "cats" && !find.trim() ? tree() : ""}
          <label class="inl end" for="order">${L("Orden", "Order")}<select id="order">${SORTS.map((x) => `<option value="${x[0]}"${x[0] === order ? " selected" : ""}>${L(x[1], x[2])}</option>`).join("")}</select></label>
          <div class="list" data-keep="list">${browseList()}</div></div>
          <div class="panel" id="detail">${pricePanel(itemOf(picked))}</div>${lp.side === "right" ? (lpShut() ? lpEdge() : lpPanel()) : ""}</div></section>`,

    skins: () => {
      ensure();
      const s = build(mine);
      const shown = (LIVE ? ALL.filter((x) => importable(fromSkin(x))) : ALL).filter((x) => style === "all" || x.shape === style);
      const card = (x) => `<div data-css="${vars(x)}"><div class="mini" data-shape="${x.shape}" aria-hidden="true"><b><i class="lg">A</i>Agio</b><span><i></i><i></i><i></i></span><span><i></i><i class="g"></i><i class="a"></i></span></div><div class="row"><h3 data-css="margin-right:auto">${esc(x.name)}</h3>${LIVE && BUILT_IN.includes(x.id) ? `<span class="note">${L("Ya viene en Agio", "Comes with Agio")}</span>` : `<button type="button" data-copyskin="${x.id}">${L("Copiar", "Copy")}</button>`}<button class="quiet" type="button" data-edit="${x.id}">${L("Editar", "Edit")}</button></div></div>`;
      const inside = shown.filter((x) => BUILT_IN.includes(x.id)), more = shown.filter((x) => !BUILT_IN.includes(x.id));
      return `<section class="band tool"><div class="head"><div><h1>Skins</h1><p>${L("Elige tres colores y una forma. Copia el texto y pégalo en Configuración > Apariencia.", "Choose three colours and a shape. Copy the text and paste it in Settings > Appearance.")}</p></div></div>
        <div class="cols right"><div class="look"><div id="skinWnd">${wnd(s)}</div><div class="box">${menuRow()}</div></div><div class="box"><label for="skName">${L("Nombre", "Name")}<input id="skName" maxlength="30" value="${esc(mine.name)}"></label>
          <div class="shapes" role="group" aria-label="${L("Forma", "Shape")}">${Object.keys(RADIUS).map((k) => `<button type="button" data-shape="${k}" aria-pressed="${k === mine.shape}" data-css="${vars({ ...s, shape: k })}"><span class="mini" data-shape="${k}" aria-hidden="true"><b><i class="lg">A</i>Agio</b><span><i></i><i></i></span><span><i class="g"></i><i class="a"></i></span></span>${shapeName(k)}</button>`).join("")}</div>

          ${colourPicker()}
          <p id="skOk"></p>
          <button class="main" type="button" data-do="skcopy"${LIVE && !importable({ ...mine, name: mine.name.trim() || "Agio" }) ? " disabled" : ""}>${L("Copiar para Agio", "Copy for Agio")}</button>
          <details><summary>${L("Importar una skin", "Import a skin")}</summary><label for="skText">${L("Pega su texto", "Paste its text")}<textarea id="skText" spellcheck="false"></textarea></label><p><button type="button" data-do="skimport" data-css="margin-top:10px">${L("Importar", "Import")}</button></p></details></div></div></section>
        <section class="band feat"><div class="head"><h2>${L("Colección de Agio", "The Agio collection")}</h2><div class="seg" role="group" aria-label="${L("Forma", "Shape")}">${["all", ...Object.keys(RADIUS)].map((k) => `<button type="button" data-data-css="${k}" aria-pressed="${k === style}" data-css="padding-inline:10px">${k === "all" ? L("Todas", "All") : shapeName(k)}</button>`).join("")}</div></div>
          <h3>${L("Vienen con el addon", "Included in the addon")}</h3><div class="gal">${inside.map(card).join("")}</div>
          <h3>${L("Para importar", "To import")}</h3><div class="gal">${more.map(card).join("")}</div></section>`;
    },
    } : {}),
  };

  // The pages of the public site: the prototype's, with the Lists and Auction pages on real data.
  const LIVE_PAGES = { inicio: PAGES.inicio, listas: PAGES.listas, skins: PAGES.skins, ...(AUCTION ? { subasta: liveSubasta } : {}) };
  // The Agio mark in the header takes the accent of the skin the visitor chose: the hero's dot, or the skin being edited in #skins.
  // Under 3:1 against the header it would not read, so the site's own accent is used instead.
  const paintMark = () => {
    const root = getComputedStyle(document.documentElement);
    const shell = root.getPropertyValue("--shell").trim(), own = root.getPropertyValue("--acc").trim();
    const chosen = view === "skins" && mine ? mine.accent : ALL.find((s) => s.id === heroSkin)?.a;
    const colour = chosen && contrast(chosen, shell) >= 3 ? chosen : own;
    document.querySelectorAll(".brand-mark").forEach((m) => { m.style.color = colour; });
  };
  // The public page's title and description follow the language (the prototype keeps its own title).
  // The title and description of the page, in the page's language (the public site; the prototype keeps its own title).
  const setMeta = () => {
    const [t, d] = META[view][lang];
    document.title = t;
    document.querySelector('meta[name="description"]')?.setAttribute("content", d);
    document.querySelector('meta[property="og:title"]')?.setAttribute("content", t);
    document.querySelector('meta[property="og:description"]')?.setAttribute("content", d);
  };
  const draw = (keep) => {
    const fresh = view !== lastView;
    lastView = view;
    const f = keep && document.activeElement?.id, el = f && document.activeElement;
    let at = null;
    try { at = el ? el.selectionStart : null; } catch { /* number fields have no selection */ }
    document.documentElement.lang = lang;
    if (LIVE) setMeta();
    const tops = [...document.querySelectorAll("[data-keep]")].map((x) => [x.dataset.keep, x.scrollTop]);
    if (!LIVE) $("#nav").innerHTML = VIEWS.map((v) => `<a href="#${v}"${v === view ? ' aria-current="page"' : ""}>${{ inicio: L("Inicio", "Home"), listas: L("Listas", "Lists"), subasta: L("Subasta", "Auctions"), skins: "Skins" }[v]}</a>`).join("");
    $("#lang").value = langPick;
    $("#lang").options[0].text = L("Automático", "Automatic");
    if (fresh && view === "inicio") { reel.at = 0; reel.manual = false; reel.paused = false; }
    reelGo = fresh && !still.matches;
    homeLeave();
    if (LIVE && (view === "listas" || view === "subasta")) wantLive();
    $("#view").innerHTML = (LIVE ? LIVE_PAGES : PAGES)[view]();
    if (LIVE) store.set("listCur", cur);
    hydrate();
    paintMark();
    reelBind();
    if (view === "inicio") homeBind();
    if (view === "skins") paintPicker();
    const cup = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9h13v6a5 5 0 01-5 5H9a5 5 0 01-5-5zM17 10h1.500a2.500 2.500 0 010 5H17M8 3v2.500M12.500 3v2.500"/></svg>`;
    if (!LIVE) $("#coffee").innerHTML = `${cup}<span>${L("Invítame un café", "Buy me a coffee")}</span>`;
    for (const [k, y] of tops) { const x = $(`[data-keep="${k}"]`); if (x) x.scrollTop = y; }
    const back = f && document.getElementById(f);
    if (back) { back.focus({ preventScroll: true }); try { if (at !== null) back.setSelectionRange(at, at); } catch { /* same */ } }
  };
  const route = () => {
    if (LIVE) view = pageOf(location.pathname);
    else routeHash();
    draw();
    scrollTo(0, 0);
  };
  const routeHash = () => {
    const [h, key] = location.hash.slice(1).split("/");
    if (FULL && h === "hechas") { view = "listas"; readySel = readyOf(key) ? key : null; readyVariant = "phys"; }
    else view = VIEWS.includes(h) ? h : "inicio";
  };

  document.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const d = b.dataset;
    if (d.skin) { heroSkin = d.skin; reelGo = false; $("#reel").outerHTML = reelHTML(); reelBind(); hydrate(); frameSkins(); store.set("heroSkin", heroSkin); paintMark(); document.querySelectorAll("[data-skin]").forEach((x) => x.setAttribute("aria-pressed", x === b)); }
    else if (d.reel) reelPick(+d.reel);
    else if (d.reelCtl !== undefined) reelToggle();
    else if (d.ready) { readySel = d.ready; readyVariant = "phys"; draw(); $(`[data-ready="${d.ready}"]`)?.focus({ preventScroll: true }); if (innerWidth <= 820) $(".rl-box")?.scrollIntoView({ block: "start" }); }
    else if (d.rvariant) { readyVariant = d.rvariant; draw(); $(`[data-rvariant="${d.rvariant}"]`)?.focus({ preventScroll: true }); }
    else if (d.list) { cur = +d.list; readySel = null; query = ""; draw(); }
    else if (d.add) { addTo(+d.add); query = ""; draw(); $("#search")?.focus(); }
    else if (d.del) { drop(lists[cur], +d.del); save(); draw(); }
    else if (d.ungroup) { const l = lists[cur], [g] = l.groups.splice(+d.ungroup, 1), to = l.groups[Math.max(0, d.ungroup - 1)]; to.items.push(...g.items); save(); draw(); if (g.items.length) toast(L(`Sus objetos pasaron a «${to.name}».`, `Its items moved to “${to.name}”.`)); }
    else if (d.do === "group") { const l = lists[cur]; l.groups.push(newGroup()); save(); draw(); $(`#grp${l.groups.length - 1}`).select(); }
    else if (d.lpside) { lp.side = d.lpside; lpSave(); draw(); $(".lp-move")?.focus({ preventScroll: true }); }
    else if (d.lphide) { lp.hidden = true; lpSave(); draw(); $("#lpShow")?.focus({ preventScroll: true }); }
    else if (d.lpshow) { lp.hidden = false; lpSave(); draw(); $("#lpTitle")?.focus({ preventScroll: true }); }
    else if (d.lpick) { picked = +d.lpick; compareOn = false; draw(); $(`[data-lpick="${picked}"]`)?.focus({ preventScroll: true }); if (innerWidth <= 820) $("#detail")?.scrollIntoView({ block: "start" }); }
    else if (d.lpdel) { const k = [...document.querySelectorAll("[data-lpdel]")].indexOf(b); drop(lists[cur], +d.lpdel); save(); draw(); const left = [...document.querySelectorAll("[data-lpdel]")]; (left[k] ?? left[k - 1] ?? $("#lpSelect"))?.focus({ preventScroll: true }); }
    else if (d.lpcancel) { lp.newOpen = false; lp.name = null; draw(); $("#lpSelect")?.focus({ preventScroll: true }); }
    else if (d.ladd) toggleList(+d.ladd, "ladd");
    else if (d.tolist) toggleList(+d.tolist, "tolist");
    else if (d.pick) { picked = +d.pick; compareOn = false; draw(); $(`[data-pick="${picked}"]`)?.focus({ preventScroll: true }); if (innerWidth <= 820) $("#detail").scrollIntoView({ block: "start" }); }
    else if (d.hpick) { const [k, v] = d.hpick.split(":"); setHouse(k, v); draw(); $(`[data-hpick="${d.hpick}"]`)?.focus({ preventScroll: true }); }
    else if (d.house) { house = d.house; draw(); }
    else if (d.mode) { listMode = d.mode; draw(); }
    else if (d.open) { if (!opened.delete(+d.open)) opened.add(+d.open); draw(); $(`[data-open="${d.open}"]`).focus(); }
    else if (d.cat) { cat = d.cat; if (!cat.includes("/")) opened.add(+cat); draw(); $(`[data-cat="${cat}"]`).focus(); }
    else if (d.line) { if (!hiddenLines.delete(d.line)) hiddenLines.add(d.line); draw(); $(`[data-line="${d.line}"]`).focus(); }
    else if (d.shape) { mine.shape = d.shape; store.set("skin", mine); draw(); }
    else if (d.nav) { navPos = d.nav; store.set("nav", navPos); draw(); $(`[data-nav="${navPos}"]`).focus(); }
    else if (d.colmode) { colMode = d.colmode; paintPicker(); }
    else if (d.pal) { if (d.pal === "random") randomColours(); else applyColours(PALETTES.find((x) => x[0] === d.pal)[3]); }
    else if (d.style) { style = d.style; const y = scrollY; draw(); scrollTo(0, y); }
    else if (d.copyskin) { const s = ALL.find((x) => x.id === d.copyskin); copy(code(fromSkin(s)), L(`«${s.name}» copiada. Pégala en Agio.`, `“${s.name}” copied. Paste it into Agio.`)); }
    else if (d.edit) { mine = fromSkin(ALL.find((x) => x.id === d.edit)); store.set("skin", mine); draw(); scrollTo(0, 0); }
    else if (FULL && d.do === "coffee") toast(L("Aquí se abrirá la página de Ko-fi cuando exista la cuenta.", "This will open the Ko-fi page once the account exists."));
    else if (d.do === "more") { more += PAGE_SIZE; draw(true); }
    else if (d.do === "compare") { compareOn = true; draw(); }
    else if (d.do === "retry") retryData();
    else if (d.do === "paste") { pasting = !pasting; draw(); $("#listText")?.focus(); }
    else if (d.do === "new") { lists.push({ name: L("Lista nueva", "New list"), groups: [newGroup()] }); cur = lists.length - 1; readySel = null; gone = null; save(); draw(); $("#listName").select(); }
    else if (d.do === "drop") { gone = { at: cur, list: lists[cur] }; lists.splice(cur, 1); cur = Math.max(0, cur - 1); save(); draw(); }
    else if (d.do === "undo") { lists.splice(gone.at, 0, gone.list); cur = gone.at; readySel = null; gone = null; save(); draw(); }
    else if (d.do === "rcopy") copy(readyDocument(readyOf(readySel), lang, readyVariant), L("Lista copiada. Pégala en Agio.", "List copied. Paste it into Agio."));
    else if (d.do === "rsave") {
      // An editable copy of the ready-made list: its name is made unique, it is selected and saved; the others stay as they are.
      const r = readyOf(readySel), base = nm(r.name);
      let name = base;
      for (let n = 2; lists.some((x) => x.name === name); n++) { const tail = ` (${n})`; name = [...base].slice(0, NAME_MAX - tail.length).join("") + tail; }
      lists.push(tidy({ name, groups: readyGroups(r, readyVariant).map((g) => ({ name: nm(g.name), items: [...new Set(g.items.map((i) => i.id))] })) }));
      cur = lists.length - 1; readySel = null; gone = null; save(); draw();
      toast(L(`Lista guardada: «${name}».`, `List saved: “${name}”.`));
    }
    else if (d.do === "rback") $(".rl-side")?.scrollIntoView({ block: "start" });
    else if (d.do === "copy") copy(exportList(lists[cur]), L("Lista copiada. Pégala en Agio.", "List copied. Paste it into Agio."));
    else if (d.do === "link") copy((LIVE ? location.origin : "https://agioah.com") + "/listas#" + btoa(String.fromCharCode(...new TextEncoder().encode(exportList(lists[cur])))), LIVE ? L("Enlace copiado.", "Link copied.") : L("Enlace de ejemplo copiado: funcionará cuando la página esté en línea.", "Sample link copied: it will work once the site is live."));
    else if (d.do === "import") {
      const r = importLists($("#listText").value);
      if (!r) return toast(L("Ese texto no es una lista de Agio.", "That text is not an Agio list."));
      cur = r.first; readySel = null; pasting = false; draw();
      toast(r.skipped ? L(`Listas importadas: ${r.count}. Objetos fuera de los datos de ejemplo: ${r.skipped}.`, `Lists imported: ${r.count}. Items outside the sample data: ${r.skipped}.`) : L(`Listas importadas: ${r.count}.`, `Lists imported: ${r.count}.`));
    }
    else if (d.do === "skcopy") copy(code({ ...mine, name: mine.name.trim() || "Agio" }), L("Skin copiada. Pégala en Agio.", "Skin copied. Paste it into Agio."));
    else if (d.do === "skimport") { const s = readSkin($("#skText").value); if (!s) return toast(L("Ese texto no es una skin de Agio.", "That text is not an Agio skin.")); mine = s; store.set("skin", mine); draw(); toast(L("Skin importada.", "Skin imported.")); }
  });
  document.addEventListener("input", (e) => {
    const t = e.target, d = t.dataset;
    if (t.id === "lpName") lp.name = t.value;
    else if (t.id === "listName") { lists[cur].name = t.value; save(); $(`[data-list="${cur}"] span`).textContent = t.value; }
    else if (t.id === "search") { query = t.value; draw(true); }
    else if (t.id === "listFind") { listFind = t.value; draw(true); }
    else if (t.id === "find") { find = t.value; more = PAGE_SIZE; draw(true); }
    else if (t.id === "quality") { quality = t.value; more = PAGE_SIZE; draw(true); }
    else if (t.id === "order") { order = t.value; more = PAGE_SIZE; draw(true); }
    else if (t.id === "range") { range = +t.value; draw(true); }
    else if (d.group) { lists[cur].groups[d.group].name = t.value; save(); }
    else if (t.id === "skName") { mine.name = t.value; store.set("skin", mine); }
    else if (t.id === "skL") { ensure(); col[active].l = t.value / 100; sync(); if (colMode === "together") enforce(); sync(); paintPicker(); }
    else if (d.hex) { if (typeHex(d.hex, t.value)) { t.removeAttribute("aria-invalid"); t.classList.remove("bad"); paintPicker(); } else { t.setAttribute("aria-invalid", "true"); t.classList.add("bad"); } }
  });
  // The new-list form of the panel: the list is created with the typed name (or the default), and a waiting item goes into it.
  document.addEventListener("submit", (e) => {
    if (e.target.id !== "lpForm") return;
    e.preventDefault();
    const name = text(lp.name, listDefault()), id = lp.pending;
    lists.push({ name, groups: [newGroup()] });
    cur = lists.length - 1;
    lp.newOpen = false;
    lp.name = null;
    lp.pending = null;
    if (id !== null) { lists[cur].groups[0].items.push(id); save(); marked(id, name); }
    else save();
    draw();
    if (id !== null && !lpShut()) reveal(id);
    $("#lpSelect")?.focus({ preventScroll: true });
  });
  // The colour window stays open while it is dragged: the readability line is redrawn when the choice ends.
  document.addEventListener("change", (e) => {
    const d = e.target.dataset;
    if (e.target.id === "lpSelect") {
      if (e.target.value === "new") { lp.newOpen = true; lp.name = null; draw(); const f = $("#lpName"); f?.focus(); f?.select(); }
      else { cur = +e.target.value; lp.newOpen = false; lp.name = null; draw(); $("#lpSelect")?.focus({ preventScroll: true }); }
      return;
    }
    if (e.target.id === "lang") {
      langPick = LANGS.includes(e.target.value) ? e.target.value : "auto";
      lang = langPick === "auto" ? autoLang() : langPick;
      store.set("lang", langPick);
      draw();
      return;
    }
    // A group's name needs no new drawing: one here would swallow the click that ended the typing.
    if (e.target.id === "skL") saveSkin();
    if (d.hex) { e.target.value = mine[d.hex]; e.target.removeAttribute("aria-invalid"); e.target.classList.remove("bad"); }
  });
  // Items change group by dragging, as in the addon: the whole group under the pointer lights up and takes the item.
  // The mouse drags after a few pixels; a finger holds the row first, so that the page still scrolls.
  let drag = null;
  const mark = (at) => document.querySelectorAll("tr[data-at]").forEach((x) => x.classList.toggle("drop", at !== null && x.dataset.at === at));
  const lift = () => {
    const ghost = document.createElement("div");
    ghost.className = "ghost";
    ghost.innerHTML = item(itemOf(drag.id));
    document.body.append(ghost);
    drag.ghost = ghost;
    drag.row.classList.add("held");
    follow();
  };
  const follow = () => {
    drag.ghost.style.translate = `${drag.x + 12}px ${drag.y + 8}px`;
    const at = document.elementFromPoint(drag.x, drag.y)?.closest("tr[data-at]")?.dataset.at ?? null;
    drag.at = at === drag.row.dataset.at ? null : at;
    mark(drag.at);
  };
  const letGo = (put) => {
    if (!drag) return;
    const { id, at, ghost, row, timer } = drag;
    drag = null;
    clearTimeout(timer);
    ghost?.remove();
    row.classList.remove("held");
    mark(null);
    if (!put || !ghost || at === null) return;
    const l = lists[cur];
    drop(l, id);
    l.groups[at].items.push(id);
    save();
    draw();
  };
  document.addEventListener("pointerdown", (e) => {
    const row = e.button === 0 && !e.target.closest("button, input") && e.target.closest("tr[data-item]");
    if (!row || drag) return;
    drag = { id: +row.dataset.item, row, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, pointer: e.pointerId, at: null };
    if (e.pointerType !== "mouse") drag.timer = setTimeout(lift, 300);
  });
  document.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.pointer) return;
    drag.x = e.clientX; drag.y = e.clientY;
    if (drag.ghost) return follow();
    if (Math.hypot(drag.x - drag.x0, drag.y - drag.y0) < 6) return;
    if (e.pointerType === "mouse") lift(); else letGo(false);
  });
  document.addEventListener("pointerup", (e) => { if (e.pointerId === drag?.pointer) letGo(true); });
  document.addEventListener("pointercancel", () => letGo(false));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") letGo(false); });
  document.addEventListener("touchmove", (e) => { if (drag?.ghost) e.preventDefault(); }, { passive: false });
  document.addEventListener("contextmenu", (e) => { if (drag) e.preventDefault(); });
  // The wheel: a drag keeps the pointer (capture) and only repaints; the colours are saved when the drag ends.
  document.addEventListener("pointerdown", (e) => {
    const wheel = e.target.closest("#wheel");
    if (!wheel || e.button !== 0) return;
    const dot = e.target.closest("[data-dot]");
    if (dot) { active = dot.dataset.dot; dot.focus({ preventScroll: true }); }
    ensure();
    wheelDrag = { id: e.pointerId, wheel };
    try { wheel.setPointerCapture(e.pointerId); } catch { /* a synthetic pointer cannot be captured; the drag still follows the page */ }
    const p = pointToHs(wheel, e);
    moveTo(active, p.h, p.s, true);
    paintPicker();
  });
  document.addEventListener("pointermove", (e) => {
    if (!wheelDrag || e.pointerId !== wheelDrag.id) return;
    const p = pointToHs(wheelDrag.wheel, e);
    moveTo(active, p.h, p.s, true);
    paintPicker();
  });
  const endWheel = (e) => { if (wheelDrag && e.pointerId === wheelDrag.id) { wheelDrag = null; saveSkin(); } };
  document.addEventListener("pointerup", endWheel);
  document.addEventListener("pointercancel", endWheel);
  // Keyboard on a dot: left and right turn the hue, up and down change the saturation.
  document.addEventListener("keydown", (e) => {
    const dot = e.target.closest?.("[data-dot]");
    const step = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, 0.03], ArrowDown: [0, -0.03] }[e.key];
    if (!dot || !step) return;
    e.preventDefault();
    ensure();
    active = dot.dataset.dot;
    const a = col[active];
    moveTo(active, a.h + step[0], clamp01(a.s + step[1]), false);
    saveSkin();
    paintPicker();
  });
  document.addEventListener("focusin", (e) => {
    const dot = e.target.closest?.("[data-dot]"), field = e.target.closest?.("[data-hex]");
    if (dot && active !== dot.dataset.dot) { active = dot.dataset.dot; paintPicker(); }
    if (field && active !== field.dataset.hex) { active = field.dataset.hex; paintPicker(); }
    if (dot || field) linkHot(dot ? dot.dataset.dot : field.dataset.hex);
  });
  document.addEventListener("focusout", (e) => { if (e.target.closest?.("[data-dot], [data-hex]")) linkHot(null); });
  document.addEventListener("pointerover", (e) => { const dot = e.target.closest?.("[data-dot]"); linkHot(dot ? dot.dataset.dot : null); });  // The sample window sticks below the header: its real height is kept in --top.
  const setTop = () => document.documentElement.style.setProperty("--top", `${$(".top").offsetHeight}px`);
  addEventListener("resize", setTop);
  setTop();
  if (LIVE) {
    // A shared link on the lists page: its lists come in once. A link pasted into the open page is read on the change of fragment.
    const shared = (redraw) => { if (pageOf(location.pathname) === "listas" && location.hash.length > 1) { importFromHash(); if (redraw) draw(); } };
    shared(false);
    addEventListener("hashchange", () => shared(true));
  }
  else addEventListener("hashchange", route);
  route();
}
