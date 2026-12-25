// The site's shared constants: the public address, the pages of the menus and the language list.
// The texts are the ones the pages have always shown: every label carries its Spanish and English text. The addresses of
// the pages are in ./paths.ts (pathOf), so a menu entry names its page and gets its address in the page's language.

export const SITE = "https://agioah.com";

import type { PageKey } from "./paths";
export type { PageKey };

// The one switch of the Auction page: false removes its menu entry, its sitemap entry and its page.
export const AUCTION = true;

export interface PageLink {
  key: PageKey;
  es: string;
  en: string;
}

// The menu of the public pages: the header shows it with its labels; the footer shows it with icons, plus the report page.
export const MENU: readonly PageLink[] = [
  { key: "inicio", es: "Inicio", en: "Home" },
  { key: "listas", es: "Listas", en: "Lists" },
  ...(AUCTION
    ? [
        {
          key: "subasta",
          es: "Subasta",
          en: "Auctions",
        } as const,
      ]
    : []),
  { key: "skins", es: "Skins", en: "Skins" },
  { key: "precios", es: "Precios", en: "Prices" },
  { key: "cuenta", es: "Cuenta", en: "Account" },
];

export const FOOTER_MENU: readonly PageLink[] = [
  ...MENU,
  {
    key: "privacidad",
    es: "Privacidad",
    en: "Privacy",
  },
  {
    key: "report",
    es: "Reportar un error",
    en: "Report an error",
  },
];

// The language list of the header: the stored value, and its label in Spanish and English. "auto" follows the browser.
export const LANGUAGES: readonly (readonly [id: string, es: string, en: string])[] = [
  ["auto", "Automático", "Automatic"],
  ["es", "Español", "Español"],
  ["en", "English", "English"],
];
