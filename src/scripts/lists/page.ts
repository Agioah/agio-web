// The Lists page (public site): the list chooser and the search on the left, the open list (its items, groups and names) or a
// ready-made list on the right, the import, export and shared link of the lists. The lists are kept by ./store.ts.
//
// Exports: renderLists() (the page's markup), initLists() (its listeners and the drag and drop), importFromHash() (a shared
// link's lists come in as new ones; the fragment is then removed).

import { redraw } from "@/scripts/app/redraw";
import { pageHref, pageOf } from "@/scripts/app/view";
import { $, copy, esc, toast } from "@/scripts/lib/dom";
import { L, currentLang } from "@/scripts/lib/i18n";
import { item } from "@/scripts/lib/icons";
import { cash, exParts, live, type LiveItem } from "@/scripts/data/live";
import { catalogue, liveItem } from "@/scripts/data/catalogue";
import { houseBar, pctCell, priceNote, priceOf, settled } from "@/scripts/data/prices";
import {
  GROUPS_MAX,
  ITEMS_MAX,
  LISTS_MAX,
  NAME_MAX,
  decodeShare,
  exportList,
  knownOnLive,
  newGroup,
  shareHash,
  tidy,
  type List,
} from "./codec";
import { initDrag } from "./drag";
import {
  fits,
  readyBox,
  readyNames,
  readyOf,
  readyRow,
  readyState,
  READY,
} from "./ready";
import {
  addTo,
  count,
  cur,
  drop,
  importLists,
  lists,
  refuseIfFull,
  saveOrWarn,
  setCur,
  warnUnsaved,
  type ImportResult,
} from "./store";
import { readyDocument, readyGroups, type ReadyList } from "@/data/ready";

// The page's own state: the search of the item, the list search, the import box and the list deleted (for the undo).
let query = "";
let listFind = "";
let pasting = false;
let gone: { at: number; list: List } | null = null;

// The refusal of a whole text, as a toast (nothing was imported).
function refusal(r: ImportResult & { ok: false }): string {
  switch (r.reason) {
    case "too_large":
      return L(
        "El texto pesa más de 1 MB. No se importó nada.",
        "The text is over 1 MB. Nothing was imported.",
      );
    case "too_many_lists":
      return L(
        `El texto trae más de ${LISTS_MAX} listas. No se importó nada.`,
        `The text has more than ${LISTS_MAX} lists. Nothing was imported.`,
      );
    case "too_many_groups":
      return L(
        `El texto trae más de ${GROUPS_MAX} grupos. No se importó nada.`,
        `The text has more than ${GROUPS_MAX} groups. Nothing was imported.`,
      );
    case "too_many_items":
      return L(
        `El texto trae más de ${ITEMS_MAX} objetos. No se importó nada.`,
        `The text has more than ${ITEMS_MAX} items. Nothing was imported.`,
      );
    case "stored_full":
      return L(
        `Tienes ${r.stored} listas y el texto trae ${r.incoming}: el máximo es ${LISTS_MAX}. No se importó nada.`,
        `You have ${r.stored} lists and the text has ${r.incoming}: the limit is ${LISTS_MAX}. Nothing was imported.`,
      );
    case "catalogue_loading":
      return L(
        "Los objetos aún se están cargando. Inténtalo de nuevo en unos segundos.",
        "The items are still loading. Try again in a few seconds.",
      );
    case "unsupported_version":
      return L(
        "Ese texto es de otra versión del formato de Agio.",
        "That text is from another version of the Agio format.",
      );
    default:
      return L(
        "Ese texto no es una lista de Agio.",
        "That text is not an Agio list.",
      );
  }
}

// The names left out of an import, as one short list: the first eight, then "+N" for the rest.
const SHOWN_NAMES = 8;
function shortNames(names: string[]): string {
  const rest = names.length - SHOWN_NAMES;
  return [
    ...names.slice(0, SHOWN_NAMES),
    ...(rest > 0 ? [`+${rest}`] : []),
  ].join(", ");
}

// The toast of an import: how many lists came in, which names matched no item, which names were cut, and whether it was
// saved. `first` is the sentence that opens it.
function importNotice(
  r: ImportResult & { ok: true },
  first: string,
): string {
  const parts = [first];
  if (r.skipped.length)
    parts.push(
      L(
        `Objetos sin coincidencia en el catálogo (${r.skipped.length}): ${shortNames(r.skipped)}.`,
        `Items with no match in the catalogue (${r.skipped.length}): ${shortNames(r.skipped)}.`,
      ),
    );
  if (r.shortened)
    parts.push(
      L(
        `Nombres acortados a ${NAME_MAX} letras: ${r.shortened}.`,
        `Names cut to ${NAME_MAX} letters: ${r.shortened}.`,
      ),
    );
  if (!r.saved)
    parts.push(
      L(
        "No se guardó en este navegador.",
        "It was not saved in this browser.",
      ),
    );
  return parts.join(" ");
}

const itemNames = (ids: number[]): string[] =>
  ids.flatMap((id) => {
    const i = liveItem(id);
    return [i.es, i.en];
  });

// The item search of the Lists page: every catalogue item whose names match (each ";" part must match one of the two names).
function searchCatalogue(q: string): LiveItem[] {
  const c = catalogue();
  const parts = exParts(q);
  return c ? [...c.values()].filter((i) => fits([i.es, i.en], parts)) : [];
}

// The left column: the search, the player's lists, then the ready-made ones.
function sideLists(): string {
  const parts = exParts(listFind);
  const own = lists
    .map((x, n) => ({ x, n }))
    .filter(
      ({ x }) =>
        !parts.length ||
        fits([x.name, ...itemNames(x.groups.flatMap((g) => g.items))], parts),
    );
  const ready = READY.filter(
    (l) => !parts.length || fits(readyNames(l), parts),
  );
  const ownRows = own
    .map(
      ({ x, n }) =>
        `<button type="button" data-list="${n}" aria-pressed="${!readyState.sel && n === cur}"><span>${esc(x.name)}</span><small>${count(x)}</small></button>`,
    )
    .join("");
  const none = !lists.length
    ? `<p class="note">${L("Todavía no tienes listas. Crea una o importa las de Agio.", "You have no lists yet. Make one or import yours from Agio.")}</p>`
    : "";
  return `<div class="rl-side"><input id="listFind" type="search" value="${esc(listFind)}" autocomplete="off" placeholder="${L("Buscar lista u objeto", "Search a list or item")}" aria-label="${L("Buscar lista u objeto", "Search a list or item")}">
      <div class="pick">${ownRows}</div>${own.length || !lists.length ? "" : `<p class="note">${L("Ninguna lista tuya coincide.", "None of your lists match.")}</p>`}${none}
      ${ready.length ? `<h3 class="rl-head">${L("Listas hechas", "Ready-made lists")}</h3><div class="pick">${ready.map((l) => readyRow(l, readyState.sel === l.key)).join("")}</div>` : `<p class="note">${L("Ninguna lista hecha coincide.", "No ready-made list matches.")}</p>`}</div>`;
}

/** The Lists page's markup. */
export function renderLists(): string {
  if (!lists.length && !readyState.sel && READY.length)
    readyState.sel = READY[0].key;
  const rl = readyOf(readyState.sel);
  const l = rl ? null : ((lists[cur] as List | undefined) ?? null);
  const lang = currentLang();
  const line = (id: number, at: number): string => {
    const i = liveItem(id);
    const p = priceOf(id);
    return `<tr data-item="${id}" data-at="${at}"><td><span class="it">${item(i)}</span></td><td>${settled(cash(p?.min))}</td><td>${settled(pctCell(p))}</td><td><button class="quiet" type="button" data-del="${id}" aria-label="${L("Quitar", "Remove")} ${esc(i[lang])}">×</button></td></tr>`;
  };
  const hits = query ? searchCatalogue(query).slice(0, 6) : [];
  return `<section class="band tool"><div class="head"><div><h1>${L("Listas de compra", "Buy lists")}</h1><p>${L("Se guardan en este navegador. Precios de la casa que elijas. Si borras los datos del navegador, se pierden: copia cada lista con «Copiar para Agio» como respaldo.", "Saved in this browser. Prices of the house you choose. Clearing the browser's data deletes them: copy each list with “Copy for Agio” as a backup.")}</p>${priceNote()}</div>
        <div class="row"><button type="button" data-do="paste">${L("Importar", "Import")}</button><button type="button" data-do="new">${L("Lista nueva", "New list")}</button></div></div>
        ${houseBar(live.opt)}
        ${pasting ? `<div class="box"><label for="listText">${L("Pega el texto exportado desde Agio", "Paste the text exported from Agio")}<textarea id="listText" spellcheck="false" placeholder='{"format":"agio-lists","version":1,...}'></textarea></label><div class="row"><button class="main" type="button" data-do="import">${L("Importar", "Import")}</button><button class="quiet" type="button" data-do="paste">${L("Cancelar", "Cancel")}</button></div></div>` : ""}
        ${gone ? `<div class="row"><p>${L("Lista eliminada", "List deleted")}</p><button type="button" data-do="undo">${L("Deshacer", "Undo")}</button></div>` : ""}
        <div class="cols">${sideLists()}
        ${
          rl
            ? readyBox(rl)
            : l
              ? `<div class="box"><div class="list-head"><label for="listName" class="grow">${L("Nombre", "Name")}<input id="listName" maxlength="${NAME_MAX}" value="${esc(l.name)}"></label><div class="list-acts"><button class="main" type="button" data-do="copy"${count(l) ? "" : " disabled"}>${L("Copiar para Agio", "Copy for Agio")}</button><button type="button" data-do="link"${count(l) ? "" : " disabled"}>${L("Copiar enlace", "Copy link")}</button><button class="quiet del" type="button" data-do="drop" title="${L("Eliminar lista", "Delete list")}" aria-label="${L("Eliminar lista", "Delete list")}"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg><span class="lbl">${L("Eliminar lista", "Delete list")}</span></button></div></div><label for="search">${L("Agregar un objeto", "Add an item")}<input id="search" type="search" value="${esc(query)}" placeholder="${L("Escribe su nombre", "Type its name")}" autocomplete="off"></label>
          <div class="found" id="hits">${hits.map((i) => `<button type="button" data-add="${i.id}">${item(i)}</button>`).join("")}</div>
          <table><thead><tr><th>${L("Objeto", "Item")}</th><th>${L("Mínimo", "Lowest")}</th><th>${L("% mercado", "% market")}</th><th></th></tr></thead><tbody>${l.groups.map((g, n) => `<tr class="grp" data-at="${n}"><td colspan="4"><div class="row"><input id="grp${n}" data-group="${n}" maxlength="${NAME_MAX}" value="${esc(g.name)}" aria-label="${L("Nombre del grupo", "Group name")}"><small>${g.items.length}</small>${l.groups.length > 1 ? `<button class="quiet" type="button" data-ungroup="${n}" title="${L("Quitar; sus objetos pasan a otro grupo", "Remove; its items move to another group")}" aria-label="${L("Quitar el grupo", "Remove the group")} ${esc(g.name)}">×</button>` : ""}</div></td></tr>${g.items.map((id) => line(id, n)).join("")}`).join("")}<tr class="add"><td colspan="4"><button class="quiet" type="button" data-do="group">+ ${L("Grupo nuevo", "New group")}</button></td></tr></tbody></table>
          ${l.groups.length > 1 && count(l) ? `<p class="note">${L("Arrastra un objeto para cambiarlo de grupo.", "Drag an item to move it to another group.")}</p>` : ""}
          </div>`
              : `<div class="box"><p>${L("Todavía no tienes listas. Crea una o importa las de Agio.", "You have no lists yet. Make one or import yours from Agio.")}</p></div>`
        }</div></section>`;
}

/** A shared link (/listas#<base64 of an export>) adds its lists as new ones. The fragment is then removed, so a reload adds nothing. */
export function importFromHash(): void {
  const hash = location.hash.slice(1);
  if (!hash) return;
  let raw: string;
  try {
    raw = decodeShare(hash);
  } catch (error) {
    console.warn("agio: shared link is not a list", {
      name: error instanceof Error ? error.name : undefined,
    });
    history.replaceState(null, "", location.pathname);
    toast(
      L(
        "Ese enlace no es una lista de Agio.",
        "That link is not an Agio list.",
      ),
    );
    return;
  }
  history.replaceState(null, "", location.pathname);
  const r = importLists(raw);
  if (!r.ok) {
    toast(refusal(r));
    return;
  }
  setCur(r.first);
  readyState.sel = null;
  toast(
    importNotice(
      r,
      L(
        `Lista importada desde el enlace: ${r.count}.`,
        `List imported from the link: ${r.count}.`,
      ),
    ),
  );
}

// The copy of a ready-made list as an own list: its name is made unique, it is selected and saved; the others stay as they are.
function saveReady(r: ReadyList): void {
  if (refuseIfFull()) return;
  const base = r.name[currentLang()];
  let name = base;
  for (let n = 2; lists.some((x) => x.name === name); n++) {
    const tail = ` (${n})`;
    name = [...base].slice(0, NAME_MAX - tail.length).join("") + tail;
  }
  lists.push(
    tidy(
      {
        name,
        groups: readyGroups(r, readyState.variant).map((g) => ({
          name: g.name[currentLang()],
          items: [...new Set(g.items.map((i) => i.id))],
        })),
      },
      { n: 0 },
      knownOnLive,
    ),
  );
  setCur(lists.length - 1);
  readyState.sel = null;
  gone = null;
  const saved = saveOrWarn();
  redraw();
  if (saved)
    toast(L(`Lista guardada: «${name}».`, `List saved: “${name}”.`));
}

/** The Lists page's listeners: the chooser, the lists and their groups, the import and export, the ready-made lists, and the drag. */
export function initLists(): void {
  document.addEventListener("click", (e) => {
    const b =
      e.target instanceof Element
        ? e.target.closest<HTMLButtonElement>("button")
        : null;
    if (!b) return;
    const d = b.dataset;
    if (d.ready) {
      readyState.sel = d.ready;
      readyState.variant = "phys";
      redraw();
      $<HTMLElement>(`[data-ready="${d.ready}"]`)?.focus({
        preventScroll: true,
      });
      if (window.innerWidth <= 820)
        $(".rl-box")?.scrollIntoView({ block: "start" });
    } else if (d.rvariant) {
      readyState.variant = d.rvariant;
      redraw();
      $<HTMLElement>(`[data-rvariant="${d.rvariant}"]`)?.focus({
        preventScroll: true,
      });
    } else if (d.list) {
      setCur(Number(d.list));
      readyState.sel = null;
      query = "";
      redraw();
    } else if (d.add) {
      const r = addTo(Number(d.add));
      if (r.kind === "unsaved") warnUnsaved();
      else
        toast(
          r.kind === "present"
            ? L(`Ya está en «${r.name}».`, `Already in “${r.name}”.`)
            : L(`Agregado a «${r.name}».`, `Added to “${r.name}”.`),
        );
      query = "";
      redraw();
      $<HTMLInputElement>("#search")?.focus();
    } else if (d.del) {
      drop(lists[cur], Number(d.del));
      saveOrWarn();
      redraw();
    } else if (d.ungroup) {
      const l = lists[cur];
      const at = Number(d.ungroup);
      const [g] = l.groups.splice(at, 1);
      const to = l.groups[Math.max(0, at - 1)];
      to.items.push(...g.items);
      saveOrWarn();
      redraw();
      if (g.items.length)
        toast(
          L(
            `Sus objetos pasaron a «${to.name}».`,
            `Its items moved to “${to.name}”.`,
          ),
        );
    } else if (d.do === "group") {
      const l = lists[cur];
      l.groups.push(newGroup());
      saveOrWarn();
      redraw();
      $<HTMLInputElement>(`#grp${l.groups.length - 1}`)?.select();
    } else if (d.do === "paste") {
      pasting = !pasting;
      redraw();
      $<HTMLTextAreaElement>("#listText")?.focus();
    } else if (d.do === "new") {
      if (refuseIfFull()) return;
      lists.push({
        name: L("Lista nueva", "New list"),
        groups: [newGroup()],
      });
      setCur(lists.length - 1);
      readyState.sel = null;
      gone = null;
      saveOrWarn();
      redraw();
      $<HTMLInputElement>("#listName")?.select();
    } else if (d.do === "drop") {
      gone = { at: cur, list: lists[cur] };
      lists.splice(cur, 1);
      setCur(Math.max(0, cur - 1));
      saveOrWarn();
      redraw();
    } else if (d.do === "undo") {
      const g = gone;
      if (!g || refuseIfFull()) return;
      lists.splice(g.at, 0, g.list);
      setCur(g.at);
      readyState.sel = null;
      gone = null;
      saveOrWarn();
      redraw();
    } else if (d.do === "rcopy") {
      const r = readyOf(readyState.sel);
      if (r)
        void copy(
          readyDocument(r, currentLang(), readyState.variant),
          L(
            "Lista copiada. Pégala en Agio.",
            "List copied. Paste it into Agio.",
          ),
        );
    } else if (d.do === "rsave") {
      const r = readyOf(readyState.sel);
      if (r) saveReady(r);
    } else if (d.do === "rback") {
      $(".rl-side")?.scrollIntoView({ block: "start" });
    } else if (d.do === "copy") {
      void copy(
        exportList(lists[cur]),
        L("Lista copiada. Pégala en Agio.", "List copied. Paste it into Agio."),
      );
    } else if (d.do === "link") {
      void copy(
        `${location.origin}${pageHref("listas")}#${shareHash(lists[cur])}`,
        L("Enlace copiado.", "Link copied."),
      );
    } else if (d.do === "import") {
      const r = importLists($<HTMLTextAreaElement>("#listText")?.value ?? "");
      if (!r.ok) {
        toast(refusal(r));
        return;
      }
      setCur(r.first);
      readyState.sel = null;
      pasting = false;
      redraw();
      toast(
        importNotice(
          r,
          L(
            `Listas importadas: ${r.count}.`,
            `Lists imported: ${r.count}.`,
          ),
        ),
      );
    }
  });
  document.addEventListener("input", (e) => {
    const t = e.target;
    if (!(t instanceof HTMLInputElement)) return;
    if (t.id === "listName") {
      lists[cur].name = t.value;
      saveOrWarn();
      const span = $(`[data-list="${cur}"] span`);
      if (span) span.textContent = t.value;
    } else if (t.id === "search") {
      query = t.value;
      redraw(true);
    } else if (t.id === "listFind") {
      listFind = t.value;
      redraw(true);
    } else if (t.dataset.group) {
      lists[cur].groups[Number(t.dataset.group)].name = t.value;
      saveOrWarn();
    }
  });
  initDrag();
  // A shared link on the Lists page: its lists come in once (the hashchange is read by app/events.ts).
  if (pageOf(location.pathname) === "listas" && location.hash.length > 1) {
    importFromHash();
    redraw();
  }
}
