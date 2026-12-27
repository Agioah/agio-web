// The home page: its markup (renderHome), the draw steps around it (enterHome before the render, afterDrawHome after it)
// and its listeners (initHome): the hero's skin dots, the reel and the finder's search, through the modules of the home.
// Exports: renderHome(), questions(), enterHome(fresh), afterDrawHome(), initHome().
import { getView, pageHref } from "@/scripts/app/view";
import { paintMark } from "@/scripts/app/meta";
import { ALL, dots, heroSkin, isBuiltIn, menuRow, setHeroSkin } from "@/scripts/skins/window";
import { CURSEFORGE_URL } from "@/config/site";
import { L } from "@/scripts/lib/i18n";
import { enterReel, initReel, reelBind, reelHTML, rerenderReel } from "./reel";
import { exRows, extrasHTML, flowHTML, frameSkins, homeBind, homeLeave, hydrate } from "./extras";
import { tx } from "./texts";

/** The questions of the home page and their answers, in the current language. The page shows them, and the build's FAQ data
 * is made from the same list. */
export function questions(): readonly (readonly [question: string, answer: string])[] {
  return [
    [L("¿Agio compra o vende solo?", "Does Agio buy or sell by itself?"), L("No. Cada compra y cada publicación necesita tu clic.", "No. Every purchase and every posting needs your click.")],
    [L("¿Necesito TSM o Agio Sync?", "Do I need TSM or Agio Sync?"), L("No. Agio funciona con tus propios escaneos. Con TSM o Agio Sync tiene más precios.", "No. Agio works with your own scans. With TSM or Agio Sync it has more prices.")],
    [L("¿Cómo paso una lista de la página al juego?", "How do I take a list into the game?"), L("Copia su texto aquí. En Agio, abre la lista con «Editar como texto» y elige «Importar como nueva».", "Copy its text here. In Agio, open the list with “Edit as text” and choose “Import as new”.")],
    [L("¿Los precios de la página son en vivo?", "Are the prices on this site live?"), L("No. Son los últimos conocidos, y siempre verás de cuándo son.", "No. They are the last known ones, and you always see how old they are.")],
    [L("¿En qué idiomas está Agio?", "Which languages does Agio have?"), L("En español, inglés, alemán, francés, italiano, portugués, ruso, coreano y chino simplificado y tradicional. Agio usa el idioma de tu juego, y puedes elegir otro en la configuración.", "English, Spanish, German, French, Italian, Portuguese, Russian, Korean, and Simplified and Traditional Chinese. It uses the language of your game, and you can choose another in the settings.")],
  ];
}

/** The markup of the home page: the hero with its reel, the extras, the addons flow, the sync band, the questions and the
 * privacy line. */
export function renderHome(): string {
  return `
      <section class="band hero"><div class="hero-copy">
        <h1>${L("Todo tu oro, en un solo addon", "All your gold, in one addon")}</h1>
        <p>${L("Agio reúne la subasta, el correo, las profesiones, el farmeo y la contabilidad de World of Warcraft: Forever. Te muestra qué comprar, a cuánto vender y qué fabricar; tú decides cada clic.", "Agio brings together the auction house, mail, professions, farming and accounting of World of Warcraft: Forever. It shows you what to buy, what price to sell at and what to craft; every click is yours.")}</p>
        <div class="row"><a class="btn main" href="${CURSEFORGE_URL}" target="_blank" rel="noopener noreferrer" aria-label="${L("Descargar en CurseForge (abre CurseForge en una pestaña nueva)", "Get it on CurseForge (opens CurseForge in a new tab)")}">${L("Descargar en CurseForge", "Get it on CurseForge")}</a><a class="btn" href="${pageHref("listas")}">${L("Crear una lista", "Make a list")}</a></div>
        <p class="note">${L("Disponible en 10 idiomas", "Available in 10 languages")}</p>
      </div>
        <div class="hero-set"><div><p class="note">${L("Prueba los colores que trae:", "Try its built-in colours:")}</p>${dots(ALL.filter((s) => isBuiltIn(s)), heroSkin())}</div>${menuRow()}</div>
        <div class="hero-reel">${reelHTML()}<p class="note ex-sample">${tx("ex.sample")}</p></div></section>
      ${extrasHTML()}
      ${flowHTML()}
      <section class="band split"><div><h2>Agio Sync</h2><p>${L("Agio funciona solo. La app opcional Agio Sync añade historial de precios y precios de otras casas de subastas.", "Agio works on its own. The optional app Agio Sync adds price history and prices from other auction houses.")}</p><a class="btn main" href="/download/agio-sync">${L("Descargar Agio Sync (Windows)", "Download Agio Sync (Windows)")}</a><ul class="sync-facts">${[
        [L("Opcional y gratis", "Optional and free"), "M12 3a9 9 0 100 18 9 9 0 000-18zM8.5 12.2l2.4 2.4 4.6-5.2"],
        [`<a href="https://github.com/Agioah/agio-sync" target="_blank" rel="noopener noreferrer">${L("Código abierto en GitHub", "Open source on GitHub")}</a>`, "M8 8l-4 4 4 4M16 8l4 4-4 4M14 5l-4 14"],
        [L("Funciona en segundo plano", "Works in the background"), "M12 3a9 9 0 100 18 9 9 0 000-18zM12 7.5V12l3 2"],
      ].map(([t, d]) => `<li><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>${t}</li>`).join("")}</ul></div>
        <div><h2>${L("Preguntas", "Questions")}</h2>${questions().map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join("")}</div></section>
      <section class="band copper split"><div><h2>${L("Prepara tus listas fuera del juego", "Prepare your lists outside the game")}</h2><p>${L("Créalas en Listas, o en Subasta como en el juego: busca un objeto y agrégalo. Luego copia el texto y pégalo en Agio. No necesitas una cuenta.", "Make them in Lists, or in Auctions as in the game: find an item and add it. Then copy the text and paste it into Agio. No account needed.")}</p><div class="row"><a class="btn main" href="${pageHref("listas")}">${L("Crear una lista", "Make a list")}</a><a class="btn" href="${pageHref("subasta")}">${L("Agregar desde la subasta", "Add from the auctions")}</a></div></div>
        <div><h2>${L("Haz tu propia skin", "Make your own skin")}</h2><p>${L("Elige una forma y tres colores. Agio calcula el resto y te avisa si algo se lee mal.", "Choose a shape and three colours. Agio works out the rest and warns you if something is hard to read.")}</p><a class="btn" href="${pageHref("skins")}">${L("Abrir el editor", "Open the editor")}</a></div></section>
      <section class="band privacy"><p>${L("El addon no envía nada. Agio Sync puede compartir los precios de tus propios escaneos, y puedes desactivarlo.", "The addon sends nothing. Agio Sync can share the prices of your own scans, and you can turn it off.")}</p></section>`;
}

/** Before the home is drawn (the draw of every page calls it): a new visit starts the reel again, and the old observer stops. */
export function enterHome(fresh: boolean): void {
  enterReel(fresh, getView() === "inicio");
  homeLeave();
}

/** After a draw: the reel is bound to its new element; on the home page the flow and the farm are watched. */
export function afterDrawHome(): void {
  reelBind();
  if (getView() === "inicio") homeBind();
}

// The hero's skin dots: the chosen skin paints the hero's reel and the frames at once, without a redraw.
function onHeroSkin(e: MouseEvent): void {
  const b = e.target instanceof Element ? e.target.closest<HTMLElement>("button") : null;
  const id = b?.dataset.skin;
  if (!b || !id) return;
  setHeroSkin(id);
  rerenderReel();
  hydrate();
  frameSkins();
  paintMark();
  document.querySelectorAll<HTMLElement>("[data-skin]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
}

// The finder's box: each typed search shows its rows.
function onFinderInput(e: Event): void {
  const t = e.target;
  if (!(t instanceof HTMLInputElement) || t.id !== "ex-find") return;
  const res = document.getElementById("ex-res");
  if (res) res.innerHTML = exRows(t.value);
}

/** Registers the listeners of the home page once, at start-up: the reel, the hero's skins and the finder. */
export function initHome(): void {
  initReel();
  document.addEventListener("click", onHeroSkin);
  document.addEventListener("input", onFinderInput);
}
