// The source of the changelog page, as the download script (scripts/changelog/fetch.mjs) reads it: the version of a release tag,
// the date of a release, and the changelog without its "Unreleased" section. Pure functions, so the tests check them without a
// network. The build never reads this file: its output is committed under src/data/changelog/.
// Exports: versionOf(tag), dateOf(publishedAt), withoutUnreleased(markdown).

/** The version a release tag names: "v0.18.1" is "0.18.1". */
export const versionOf = (tag: string): string => tag.replace(/^v/, "");

/** The date of a release as YYYY-MM-DD: the UTC day of its publication (the timestamp starts with it). */
export const dateOf = (publishedAt: string): string => publishedAt.slice(0, 10);

/**
 * The changelog without its "Unreleased" section: from the "## Unreleased" heading up to the next "## " heading. The other
 * sections stay as they are. A file that has no version section left is an error, so the page is never written empty.
 */
export function withoutUnreleased(markdown: string): string {
  const out: string[] = [];
  let skipping = false;
  for (const line of markdown.split("\n")) {
    if (/^##\s+\[?unreleased\]?\s*$/i.test(line)) {
      skipping = true;
      continue;
    }
    if (skipping && /^##\s/.test(line)) skipping = false;
    if (!skipping) out.push(line);
  }
  const text = out.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd() + "\n";
  if (!/^##\s+\S/m.test(text)) throw new Error("the changelog has no version section");
  return text;
}
