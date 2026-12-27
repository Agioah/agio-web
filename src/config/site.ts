// The site's shared constants: the public address, the support and download addresses, the pages of the menus and the language list.
// The texts are the ones the pages have always shown: every label carries its Spanish and English text. The addresses of
// the pages are in ./paths.ts (pathOf), so a menu entry names its page and gets its address in the page's language.

export const SITE = "https://agioah.com";
export const SUPPORT_URL = "https://ko-fi.com/agio";
export const CURSEFORGE_URL = "https://www.curseforge.com/wow/addons/agio";

import { LANGS, LANGUAGE, type PageKey } from "./paths";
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
];

// The account page: a button at the right end of the header (its label is "Sign in"), and an entry of the footer menu.
export const ACCOUNT: PageLink = { key: "cuenta", es: "Cuenta", en: "Account" };

export const FOOTER_MENU: readonly PageLink[] = [
  ...MENU,
  ACCOUNT,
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

// The language list of the footer: the stored value, and its label (each language has its own name). "auto" follows the browser.
export const LANGUAGES: readonly (readonly [id: string, es: string, en: string])[] = [
  ["auto", "Automático", "Automatic"],
  ...LANGS.map((lang) => {
    const { name } = LANGUAGE[lang];
    return [lang, name, name] as const;
  }),
];
