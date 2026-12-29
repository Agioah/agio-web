// The search metadata the build writes: the language alternates of a page, the structured data (JSON-LD) of each page and
// the sitemap. Only the build uses this file; the browser never reads it.
//
// Exports: absolute(path), alternatesOf(page), changelogAlternates(), Question, jsonLd(data), structuredData(page, lang, questions),
// sitemapXml().
import { AUCTION, FOOTER_MENU, SITE } from "./site";
import {
  LANGS,
  LANGUAGE,
  PAGE_KEYS,
  pathOf,
  type Lang,
  type PageKey,
} from "./paths";
import { headOf, textIn } from "./meta";
import { CHANGELOG_PATH } from "./changelog";
// Every page of the build uses this file, so the translated texts are registered here.
import "@/texts/all";

/** The absolute address of a path of the site. */
export const absolute = (path: string): string => `${SITE}${path}`;

export interface Alternate {
  hreflang: string;
  href: string;
}

/** The language alternates of a page: every language, and x-default, which is the English address. All of them absolute. */
export function alternatesOf(page: PageKey): Alternate[] {
  return [
    ...LANGS.map((lang) => ({
      hreflang: LANGUAGE[lang].tag,
      href: absolute(pathOf(page, lang)),
    })),
    { hreflang: "x-default", href: absolute(pathOf(page, "en")) },
  ];
}

/** The language alternates of the changelog page: its English address only, and x-default, which is that address too. */
export function changelogAlternates(): Alternate[] {
  return [
    { hreflang: "en", href: absolute(CHANGELOG_PATH) },
    { hreflang: "x-default", href: absolute(CHANGELOG_PATH) },
  ];
}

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
        inLanguage: LANGUAGE[lang].tag,
      },
      {
        "@context": CONTEXT,
        "@type": "SoftwareApplication",
        name: "Agio",
        description: headOf("inicio", lang)[1],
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
          name: textIn(lang, homeEntry.es, homeEntry.en),
          item: home,
        },
        {
          "@type": "ListItem",
          position: 2,
          name: textIn(lang, here.es, here.en),
          item: absolute(pathOf(page, lang)),
        },
      ],
    },
  ];
}

/** The sitemap: every public page in every language, each with its alternates (the Auction page only while it is on), and the changelog page once, in English. */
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
  const changelog = `  <url>\n    <loc>${absolute(CHANGELOG_PATH)}</loc>\n${changelogAlternates()
    .map((a) => `    <xhtml:link rel="alternate" hreflang="${a.hreflang}" href="${a.href}"/>`)
    .join("\n")}\n  </url>`;
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${[...urls, changelog].join("\n")}\n</urlset>\n`;
}
