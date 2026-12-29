// The illustrated changelog page (/changelog). It is in English only: there is no other language of it, and no other address.
// Every footer links to it, and the language list of the page does not move a visitor away from it (scripts/changelog/language.ts).
// The content is read from a branch of the addon's public repository: the Worker reads it (src/worker/changelog.ts), so a new
// version shows without a deploy. The snapshot in src/data/changelog is the fallback of the build.
// This file has no imports: the download script (scripts/changelog/fetch.mjs) and the checks read it too.
// Exports: CHANGELOG_PATH, CHANGELOG_TITLE, CHANGELOG_DESCRIPTION, isChangelogPath(path), CHANGELOG_SOURCE, MEDIA_PATH,
// CHANGELOG_TIMING, CHANGELOG_LIMITS.

export const CHANGELOG_PATH = "/changelog";
export const CHANGELOG_TITLE = "Changelog · Agio";
export const CHANGELOG_DESCRIPTION =
  "What changed in each version of the Agio addon, with before and after pictures of the screens that changed.";

/** Whether an address is the changelog page: with or without ".html" or a trailing slash, and no other address. */
export const isChangelogPath = (path: string): boolean =>
  path.split(/[?#]/)[0]?.replace(/\.html$/, "").replace(/\/$/, "") === CHANGELOG_PATH;

/**
 * Where the changelog content is read from: one public repository and one branch of it. The files at the root of the branch
 * are CHANGELOG.md, releases.json (version: "YYYY-MM-DD"), coming-up.json (optional planned items), <version>.json (the cards)
 * and <version>/<file>.webp (the pictures). Production always reads this address. The Worker accepts another base only on a
 * local address, for local runs (wrangler dev).
 */
export const CHANGELOG_SOURCE = {
  repo: "Agioah/agio-addon",
  branch: "changelog",
  host: "raw.githubusercontent.com",
  base: "https://raw.githubusercontent.com/Agioah/agio-addon/changelog",
} as const;

/** The address prefix of the pictures on this site: /changelog/media/<version>/<file>.webp, proxied by the Worker. */
export const MEDIA_PATH = "/changelog/media/";

/** The times of the content, in milliseconds: fresh for five minutes, then the last copy is served while it refreshes; a
 * visitor waits for GitHub at most the first wait, and only on the very first request; each download has a timeout. */
export const CHANGELOG_TIMING = {
  freshMs: 5 * 60_000,
  firstWaitMs: 2_000,
  fetchMs: 8_000,
  mediaMs: 6_000,
  /** How long the stored copy stays in the cache at all (its freshness is the checkedAt time, not this). */
  storeSeconds: 7 * 24 * 3600,
} as const;

/** The limits of what the Worker accepts from the branch. Anything above them is refused, and the last good copy stays. */
export const CHANGELOG_LIMITS = {
  textBytes: 300_000,
  versions: 60,
  sectionsPerVersion: 40,
  blocksPerSection: 80,
  itemsPerBlock: 300,
  runChars: 2_000,
  releases: 500,
  comingUpItems: 12,
  comingUpVersion: 40,
  comingUpArea: 40,
  comingUpText: 160,
  cardsPerVersion: 80,
  cardTitle: 160,
  cardArea: 60,
  cardText: 1_000,
  cardId: 60,
  rev: 32,
  pictureBytes: 2 * 1024 * 1024,
  pictureSide: 10_000,
} as const;
