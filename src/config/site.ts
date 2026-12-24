// The site's shared constants: the public address, the pages of the menus and the language list.
// The texts are the ones the pages have always shown: every label carries its Spanish and English text.

export const SITE = "https://agioah.com";

// The one switch of the Auction page: false removes its menu entry, its sitemap entry and its page.
export const AUCTION = true;

export type PageKey = "inicio" | "listas" | "subasta" | "skins" | "report";

export interface PageLink {
  key: PageKey;
  href: string;
  es: string;
  en: string;
}

// The menu of the public pages: the header shows it with its labels; the footer shows it with icons, plus the report page.
export const MENU: readonly PageLink[] = [
  { key: "inicio", href: "/", es: "Inicio", en: "Home" },
  { key: "listas", href: "/listas", es: "Listas", en: "Lists" },
  ...(AUCTION
    ? [
        {
          key: "subasta",
          href: "/subasta",
          es: "Subasta",
          en: "Auctions",
        } as const,
      ]
    : []),
  { key: "skins", href: "/skins", es: "Skins", en: "Skins" },
];

export const FOOTER_MENU: readonly PageLink[] = [
  ...MENU,
  {
    key: "report",
    href: "/report",
    es: "Reportar un error",
    en: "Report an error",
  },
];

// The language list of the header. A new language is one more entry here (and its texts); "auto" follows the browser.
export const LANGUAGES: readonly (readonly [string, string])[] = [
  ["auto", "Automático"],
  ["es", "Español"],
  ["en", "English"],
];
