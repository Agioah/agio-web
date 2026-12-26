// The three parts of a page that change with its language or its address: the header, the main and the footer. A page
// that is swapped for another one (the 404 page in another language, the page in another language) takes these parts
// from the incoming document and keeps its own head, which each caller updates as it needs.
// Exports: Parts, partsOf(doc), swapParts(parts).

/** The parts of one page, as the document holds them. */
export interface Parts {
  readonly header: Element;
  readonly main: Element;
  readonly footer: Element;
}

/** The header, main and footer of an incoming document. Throws when one of them is missing, before anything is changed. */
export function partsOf(doc: Document): Parts {
  const header = doc.querySelector("header");
  const main = doc.querySelector("main");
  const footer = doc.querySelector("footer");
  if (!header || !main || !footer) throw new Error("a part of the page is missing");
  return { header, main, footer };
}

/** Puts the incoming parts in place of the header, main and footer of the open page (imported into this document). */
export function swapParts(parts: Parts): void {
  document.querySelector("header")?.replaceWith(document.importNode(parts.header, true));
  document.querySelector("main")?.replaceWith(document.importNode(parts.main, true));
  document.querySelector("footer")?.replaceWith(document.importNode(parts.footer, true));
}
