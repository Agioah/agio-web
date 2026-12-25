// The page the visitor is on: its name and the addresses of the features' links. pageOf reads an address into a view;
// pageHref writes the address of a view in the language of the page (config/paths.ts), so the links of the features stay
// in the language the visitor is reading.
import { AUCTION } from "@/config/site";
import { pageOf as pageOfPath, pathOf, type PageKey } from "@/config/paths";
import { currentLang } from "@/scripts/lib/i18n";

export type View = Exclude<PageKey, "report" | "precios" | "cuenta" | "privacidad">;

/** The pages of the site, in the order of the menu. The auction page is listed only while AUCTION is on. */
export const VIEWS: readonly View[] = [
  "inicio",
  "listas",
  ...(AUCTION ? (["subasta"] as const) : []),
  "skins",
];

/** The view of an address, in either language: the home for "/" and for any address that is not one of the views. */
export function pageOf(path: string): View {
  const page = pageOfPath(path);
  return (VIEWS as readonly PageKey[]).includes(page) ? (page as View) : "inicio";
}

/** The address of a view in the language of the page: "/lists" or "/es/listas"; the home is "/" or "/es". */
export function pageHref(v: View): string {
  return pathOf(v, currentLang());
}

// The page on screen. Only the router (route) and the drawer (draw) change it.
let view: View = "inicio";

export function getView(): View {
  return view;
}

export function setView(v: View): void {
  view = v;
}
