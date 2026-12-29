// Refreshes the snapshot of the illustrated changelog (/changelog) in src/data/changelog: the build's fallback, used when the
// content on the addon's branch cannot be read. The live content comes from the branch (src/worker/changelog.ts), so this
// script is only needed to refresh the fallback, and it is not part of the build.
// The source is the branch of the public repository Agioah/agio-addon in config/changelog.ts (CHANGELOG_SOURCE): CHANGELOG.md,
// releases.json and <version>.json. The raw files are read without a token and with a generic User-Agent. When the branch does not
// exist yet, the script falls back to docs/CHANGELOG.md at the latest release tag, with a warning, and keeps the card files.
// Writes (all in src/data/changelog):
//   CHANGELOG.md          the text of the branch (or of the tag, without its "Unreleased" section)
//   releases.json         { "<version>": "YYYY-MM-DD" } of the branch (or of the public releases, drafts left out)
//   <version>.json        the cards of each version of the text that has a file on the branch; stale ones are removed
// Usage: mise run changelog   (or node scripts/changelog/fetch.mjs)
// The checks of the files (shape, limits) are in src/scripts/changelog and run at build time: a bad file stops the build there.

import { readdir, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { CHANGELOG_SOURCE } from "../../src/config/changelog.ts";
import { dateOf, versionOf, withoutUnreleased } from "../../src/scripts/changelog/source.ts";

const REPO = CHANGELOG_SOURCE.repo;
const API = "https://api.github.com";
const USER_AGENT = "agio-web-changelog";
const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "src", "data", "changelog");
const MAX_RELEASE_PAGES = 10;
// The same shapes as src/scripts/changelog/validate.ts and pictures.ts (this script cannot import them: they are not
// compiled by Node). A version heading of the text, and a version that may have pictures.
const TEXT_VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.]+)?$/;
const MEDIA_VERSION = /^\d+\.\d+\.\d+$/;
const HEADING = /^## (\d+\.\d+\.\d+(?:-[0-9A-Za-z.]+)?)\s*$/gm;

/** One structured log line on stdout: the level, the event, and its fields. Never a token or a personal value. */
function log(level, event, fields = {}) {
  const line = JSON.stringify({ time: new Date().toISOString(), level, event, ...fields });
  (level === "error" ? console.error : console.log)(line);
}

/** A GET of the public API (the fallback only). */
async function api(path, accept = "application/vnd.github+json") {
  const started = Date.now();
  const response = await fetch(`${API}${path}`, {
    headers: {
      Accept: accept,
      "User-Agent": USER_AGENT,
      "X-GitHub-Api-Version": "2022-11-28",
    },
    signal: AbortSignal.timeout(20000),
  });
  log(response.ok ? "info" : "error", "changelog.fetch.request", { path, status: response.status, ms: Date.now() - started });
  if (!response.ok) throw new Error(`GitHub answered ${response.status} for ${path}`);
  return accept === "application/vnd.github+json" ? response.json() : response.text();
}

/** One file of the branch: its text, or null when it does not exist (404). Redirects are not followed. */
async function branchFile(name) {
  const started = Date.now();
  const response = await fetch(`${CHANGELOG_SOURCE.base}/${name}`, {
    headers: { "User-Agent": USER_AGENT, Accept: "text/plain, application/json" },
    redirect: "manual",
    signal: AbortSignal.timeout(20000),
  });
  log(response.ok || response.status === 404 ? "info" : "error", "changelog.fetch.file", {
    file: name,
    status: response.status,
    ms: Date.now() - started,
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`The branch answered ${response.status} for ${name}`);
  return response.text();
}

/** The release dates of the public releases, newest first: { version: "YYYY-MM-DD" }. Used only by the fallback. */
async function releaseDates() {
  const dates = {};
  for (let page = 1; page <= MAX_RELEASE_PAGES; page++) {
    const releases = await api(`/repos/${REPO}/releases?per_page=100&page=${page}`);
    if (releases.length === 0) break;
    for (const release of releases) {
      if (release.draft || !release.published_at) continue;
      dates[versionOf(release.tag_name)] = dateOf(release.published_at);
    }
    if (releases.length < 100) break;
  }
  return dates;
}

/** The versions of a text, in the order of its headings. */
function versionsOf(text) {
  return [...text.matchAll(HEADING)].map((m) => m[1]).filter((v) => TEXT_VERSION.test(v));
}

/** The fallback: the text and the dates of the latest release tag, while the branch does not exist yet. */
async function fromTag() {
  const latest = await api(`/repos/${REPO}/releases/latest`);
  const tag = latest.tag_name;
  log("warn", "changelog.fetch.fallback_tag", { tag, reason: "branch missing" });
  const source = await api(`/repos/${REPO}/contents/docs/CHANGELOG.md?ref=${encodeURIComponent(tag)}`, "application/vnd.github.raw");
  return { text: withoutUnreleased(source), releases: await releaseDates() };
}

/** Writes the cards of the versions that have a file on the branch, and removes the snapshot files of the others. */
async function writeCards(text) {
  const wanted = new Set(versionsOf(text).filter((v) => MEDIA_VERSION.test(v)));
  for (const version of wanted) {
    const body = await branchFile(`${version}.json`);
    if (body === null) continue;
    try {
      JSON.parse(body);
    } catch {
      log("error", "changelog.fetch.cards_not_json", { version });
      wanted.delete(version);
      continue;
    }
    await writeFile(join(OUT, `${version}.json`), body.endsWith("\n") ? body : `${body}\n`);
  }
  for (const name of await readdir(OUT)) {
    const match = /^(\d+\.\d+\.\d+)\.json$/.exec(name);
    if (match && !wanted.has(match[1])) {
      await rm(join(OUT, name));
      log("info", "changelog.fetch.removed", { file: name });
    }
  }
  return [...wanted];
}

async function main() {
  const started = Date.now();
  log("info", "changelog.fetch.start", { branch: CHANGELOG_SOURCE.branch });

  const text = await branchFile("CHANGELOG.md");
  if (text !== null) {
    const releasesText = await branchFile("releases.json");
    if (releasesText === null) throw new Error("The branch has CHANGELOG.md but no releases.json");
    const dates = JSON.parse(releasesText);
    await writeFile(join(OUT, "CHANGELOG.md"), text.endsWith("\n") ? text : `${text}\n`);
    await writeFile(join(OUT, "releases.json"), JSON.stringify(dates, null, 2) + "\n");
    const cards = await writeCards(text);
    log("info", "changelog.fetch.done", { source: "branch", versions: versionsOf(text).length, cards: cards.length, ms: Date.now() - started });
    return;
  }

  const fallback = await fromTag();
  const header =
    "<!-- Copied by scripts/changelog/fetch.mjs from the latest release of the addon, while its changelog branch does not exist. Do not edit: run mise run changelog. -->\n\n";
  await writeFile(join(OUT, "CHANGELOG.md"), header + fallback.text);
  await writeFile(join(OUT, "releases.json"), JSON.stringify(fallback.releases, null, 2) + "\n");
  log("info", "changelog.fetch.done", { source: "tag", versions: versionsOf(fallback.text).length, ms: Date.now() - started });
}

// The download runs only when the script is run (the helpers are in src/scripts/changelog/source.ts, with their tests).
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((error) => {
    log("error", "changelog.fetch.failed", {
      name: error instanceof Error ? error.name : undefined,
      message: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    });
    process.exitCode = 1;
  });
}
