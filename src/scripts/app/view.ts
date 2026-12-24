// The page the visitor is on: its name, its public address and its title and description in each language.
// pageOf reads an address into a page; pageHref writes the address of a page (the links of the features use it).
import { AUCTION } from "@/config/site";
import type { Lang } from "@/scripts/lib/i18n";

export type View = "inicio" | "listas" | "subasta" | "skins";

/** The pages of the site, in the order of the menu. The auction page is listed only while AUCTION is on. */
export const VIEWS: readonly View[] = [
  "inicio",
  "listas",
  ...(AUCTION ? (["subasta"] as const) : []),
  "skins",
];

/** The page of an address: "/" is the home, "/listas" the lists, and any other address is the home. */
export function pageOf(path: string): View {
  const p = path.replace(/\.html$/, "").replace(/\/+$/, "");
  return (
    VIEWS.find((v) => (v === "inicio" ? p === "" : p === `/${v}`)) ?? "inicio"
  );
}

/** The public address of a page: "/" for the home, "/<page>" for the others. */
export function pageHref(v: View): string {
  return v === "inicio" ? "/" : `/${v}`;
}

// The title and description of each page, by language (the built pages carry the Spanish ones).
export const META: Readonly<
  Record<View, Readonly<Record<Lang, readonly [string, string]>>>
> = {
  inicio: {
    es: [
      "Agio: todo tu oro, en un solo addon",
      "Agio reúne la subasta, el correo, las profesiones, el farmeo y la contabilidad de World of Warcraft: Forever. El addon no envía nada.",
    ],
    en: [
      "Agio: all your gold, in one addon",
      "Agio brings together the auction house, mail, professions, farming and accounting of World of Warcraft: Forever. The addon sends nothing.",
    ],
  },
  listas: {
    es: [
      "Listas de compra · Agio",
      "Arma tus listas de compra con los precios de la casa de subastas que elijas, y cópialas a Agio.",
    ],
    en: [
      "Buy lists · Agio",
      "Build your buy lists with the prices of the auction house you choose, and copy them into Agio.",
    ],
  },
  subasta: {
    es: [
      "Subasta · Agio",
      "Busca objetos con los precios de la casa de subastas que elijas: mínimo, mercado y ventas por día.",
    ],
    en: [
      "Auction house · Agio",
      "Search items with the prices of the auction house you choose: lowest, market and sales per day.",
    ],
  },
  skins: {
    es: [
      "Skins · Agio",
      "Elige tres colores y una forma para la ventana de Agio, y copia el texto para el addon.",
    ],
    en: [
      "Skins · Agio",
      "Choose three colours and a shape for the Agio window, and copy the text for the addon.",
    ],
  },
};

// The page on screen. Only the router (route) and the drawer (draw) change it.
let view: View = "inicio";

export function getView(): View {
  return view;
}

export function setView(v: View): void {
  view = v;
}
