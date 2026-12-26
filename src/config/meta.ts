// The title and description of every page, in each language: the one table the build writes into each page's head. The
// texts are the ones the pages have always shown. The 404 page has its own texts (NOT_FOUND), and so has the
// line for a visitor without JavaScript (NOSCRIPT). Each is written in Spanish and English; the functions give it in any language.
//
// Exports: Head, META, headOf(page, lang), NotFound, NOT_FOUND, notFoundOf(lang), noscriptOf(page, lang), textIn(lang, es, en).
import { L, renderIn } from "@/scripts/lib/i18n";
import type { BaseLang, Lang, PageKey } from "./paths";

/** A page's title and description, in one language. */
export type Head = readonly [title: string, description: string];

export const META: Readonly<Record<PageKey, Readonly<Record<BaseLang, Head>>>> = {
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
  precios: {
    es: [
      "Precios para Agio · Agio",
      "Descarga los precios y el historial de tu casa de subastas y la neutral en un archivo ZIP para Agio.",
    ],
    en: [
      "Prices for Agio · Agio",
      "Download prices and history for your auction house and the neutral house as a ZIP file for Agio.",
    ],
  },
  cuenta: {
    es: [
      "Cuenta · Agio",
      "Inicia sesión con Discord o Google para más actualizaciones de precios y para vincular Agio Sync.",
    ],
    en: [
      "Account · Agio",
      "Sign in with Discord or Google for more price updates and to link Agio Sync.",
    ],
  },
  privacidad: {
    es: [
      "Privacidad · Agio",
      "Qué datos guarda Agio cuando inicias sesión, descargas precios o envías un reporte.",
    ],
    en: [
      "Privacy · Agio",
      "What data Agio stores when you sign in, download prices or send a report.",
    ],
  },
  report: {
    es: [
      "Reportar un error · Agio",
      "Envía a Agio el reporte de un error que copiaste del juego. Solo lo lee el autor de Agio.",
    ],
    en: [
      "Report an error · Agio",
      "Send an error report copied from the game to Agio. Only the author of Agio reads it.",
    ],
  },
};

/** A text in a language, from its Spanish and English versions. */
export const textIn = (lang: Lang, es: string, en: string): string =>
  renderIn(lang, () => L(es, en));

/** A page's title and description in a language. */
export function headOf(page: PageKey, lang: Lang): Head {
  const { es, en } = META[page];
  return [textIn(lang, es[0], en[0]), textIn(lang, es[1], en[1])];
}

/** The texts of the 404 page, in one language: its title and description (the head) and the block the visitor reads. */
export interface NotFound {
  title: string;
  description: string;
  heading: string;
  sentence: string;
  home: string;
  lists: string;
}

/** The 404 page in each language. It is never indexed. */
export const NOT_FOUND: Readonly<Record<BaseLang, NotFound>> = {
  es: {
    title: "Agio: página no encontrada",
    description: "Esta dirección no existe o cambió de lugar.",
    heading: "Página no encontrada",
    sentence: "Esta dirección no existe o cambió de lugar.",
    home: "Volver al inicio",
    lists: "Crear una lista",
  },
  en: {
    title: "Agio: page not found",
    description: "This address does not exist or has moved.",
    heading: "Page not found",
    sentence: "This address does not exist or has moved.",
    home: "Back to the home page",
    lists: "Make a list",
  },
};

/** The texts of the 404 page in a language. */
export function notFoundOf(lang: Lang): NotFound {
  const { es, en } = NOT_FOUND;
  return {
    title: textIn(lang, es.title, en.title),
    description: textIn(lang, es.description, en.description),
    heading: textIn(lang, es.heading, en.heading),
    sentence: textIn(lang, es.sentence, en.sentence),
    home: textIn(lang, es.home, en.home),
    lists: textIn(lang, es.lists, en.lists),
  };
}

const NOSCRIPT = {
  app: {
    es: "Agio necesita JavaScript para mostrar esta página.",
    en: "Agio needs JavaScript to show this page.",
  },
  precios: {
    es: "Agio necesita JavaScript para generar el archivo de precios.",
    en: "Agio needs JavaScript to build the price file.",
  },
  cuenta: {
    es: "Agio necesita JavaScript para gestionar tu cuenta.",
    en: "Agio needs JavaScript to manage your account.",
  },
  report: {
    es: "Agio necesita JavaScript para enviar el reporte.",
    en: "Agio needs JavaScript to send the report.",
  },
} as const;

/** The line a visitor without JavaScript sees on a page, in its language. */
export const noscriptOf = (page: keyof typeof NOSCRIPT, lang: Lang): string =>
  textIn(lang, NOSCRIPT[page].es, NOSCRIPT[page].en);
