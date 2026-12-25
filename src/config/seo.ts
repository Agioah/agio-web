// The search metadata the build writes: the language alternates of a page, the structured data (JSON-LD) of each page and
// the sitemap. Only the build uses this file; the browser never reads it.
//
// Exports: absolute(path), alternatesOf(page), OG_LOCALE, Question, jsonLd(data), structuredData(page, lang, questions),
// sitemapXml().
import { AUCTION, FOOTER_MENU, SITE } from "./site";
import { LANGS, PAGE_KEYS, pathOf, type Lang, type PageKey } from "./paths";
import { META } from "./meta";

/** The absolute address of a path of the site. */
export const absolute = (path: string): string => `${SITE}${path}`;

export interface Alternate {
  hreflang: "es" | "en" | "x-default";
  href: string;
}

/** The language alternates of a page: English, Spanish, and x-default, which is the English address. All of them absolute. */
export function alternatesOf(page: PageKey): Alternate[] {
  return [
    { hreflang: "en", href: absolute(pathOf(page, "en")) },
    { hreflang: "es", href: absolute(pathOf(page, "es")) },
    { hreflang: "x-default", href: absolute(pathOf(page, "en")) },
  ];
}

/** The Open Graph locale of each language. */
export const OG_LOCALE: Readonly<Record<Lang, string>> = {
  es: "es_ES",
  en: "en_US",
};

/** A question and its answer, as the home page shows them. */
export type Question = readonly [question: string, answer: string];

/** The JSON text of a structured-data object. "<" is written as \u003c, so no value can close its script element. */
export function jsonLd(data: object): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

const CONTEXT = "https://schema.org";

/**
 * The structured data of a page in a language. The home page has WebSite, SoftwareApplication (only facts the page shows)
 * and FAQPage (the questions the page renders); the other pages have a BreadcrumbList.
 */
export function structuredData(
  page: PageKey,
  lang: Lang,
  questions: readonly Question[],
): object[] {
  const home = absolute(pathOf("inicio", lang));
  if (page === "inicio")
    return [
      {
        "@context": CONTEXT,
        "@type": "WebSite",
        name: "Agio",
        url: home,
        inLanguage: lang,
      },
      {
        "@context": CONTEXT,
        "@type": "SoftwareApplication",
        name: "Agio",
        description: META.inicio[lang][1],
        applicationCategory: "GameApplication",
      },
      {
        "@context": CONTEXT,
        "@type": "FAQPage",
        mainEntity: questions.map(([question, answer]) => ({
          "@type": "Question",
          name: question,
          acceptedAnswer: { "@type": "Answer", text: answer },
        })),
      },
    ];
  const homeEntry = FOOTER_MENU.find((x) => x.key === "inicio");
  const here = FOOTER_MENU.find((x) => x.key === page);
  if (!homeEntry || !here) throw new Error(`No menu entry for ${page}`);
  return [
    {
      "@context": CONTEXT,
      "@type": "BreadcrumbList",
      itemListElement: [
        {
          "@type": "ListItem",
          position: 1,
          name: homeEntry[lang],
          item: home,
        },
        {
          "@type": "ListItem",
          position: 2,
          name: here[lang],
          item: absolute(pathOf(page, lang)),
        },
      ],
    },
  ];
}

/** The sitemap: every public page in both languages, each with its alternates (the Auction page only while it is on). */
export function sitemapXml(): string {
  const pages = PAGE_KEYS.filter((p) => AUCTION || p !== "subasta");
  const urls = pages.flatMap((page) =>
    LANGS.map((lang) => {
      const alternates = alternatesOf(page)
        .map(
          (a) =>
            `    <xhtml:link rel="alternate" hreflang="${a.hreflang}" href="${a.href}"/>`,
        )
        .join("\n");
      return `  <url>\n    <loc>${absolute(pathOf(page, lang))}</loc>\n${alternates}\n  </url>`;
    }),
  );
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join("\n")}\n</urlset>\n`;
}
