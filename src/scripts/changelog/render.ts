// The HTML of the changelog's content: the version index and the versions with their cards and text. Pure functions that return
// strings: the build writes them into the page (src/pages/changelog.astro, the snapshot), and the Worker writes the same ones
// into the page it serves (src/worker/changelog.ts). Every text of the content is escaped: the branch is data, never markup.
// Exports: escapeHtml(text), upcomingAnchorOf(version), renderComingUp(comingUp), renderChangelog(entries, comingUp), fillChangelog(shell, content), CONTENT_TAG.
import { CURSEFORGE_URL } from "../../config/site";
import type { Block, Run } from "./parse";
import type { Entry } from "./entries";
import type { Change, Focus, Shot } from "./pictures";
import type { ComingUp } from "./validate";

/** The element of the page that holds the content: the Worker replaces what it holds (fillChangelog). */
export const CONTENT_TAG = "changelog-root";

/** Escapes the five characters that matter in HTML text and in quoted attributes. */
export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const DATE_FORMAT = new Intl.DateTimeFormat("en", { dateStyle: "long", timeZone: "UTC" });

/** A date as the page writes it: "December 27, 2026". */
const dateText = (date: string): string => DATE_FORMAT.format(new Date(`${date}T00:00:00Z`));

const runs = (list: readonly Run[]): string =>
  list
    .map((run) =>
      run.kind === "strong"
        ? `<strong>${escapeHtml(run.text)}</strong>`
        : run.kind === "code"
          ? `<code>${escapeHtml(run.text)}</code>`
          : escapeHtml(run.text),
    )
    .join("");

const blocks = (list: readonly Block[]): string =>
  list
    .map((block) =>
      block.kind === "paragraph"
        ? `<p class="cl-p">${runs(block.runs)}</p>`
        : `<ul class="cl-list">${block.items.map((item) => `<li>${runs(item)}</li>`).join("")}</ul>`,
    )
    .join("");

/** The address of a picture: its folder on this site, its file, and the token of the version's revision when it has one. */
const pictureUrl = (entry: Entry, shot: Shot): string =>
  `${entry.media}${shot.src}${entry.rev ? `?v=${encodeURIComponent(entry.rev)}` : ""}`;

/** The focus frame of a picture: an SVG over it, the fractions as attributes (no style attribute). */
const frameOf = (focus: Focus | undefined): string =>
  focus
    ? `<svg class="cl-focus" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false"><rect x="${focus.x * 100}" y="${focus.y * 100}" width="${focus.w * 100}" height="${focus.h * 100}"/></svg>`
    : "";

/** One picture of a card. A picture whose file does not load hides its card (scripts/changelog/start.ts). */
const picture = (entry: Entry, change: Change, shot: Shot, side: "before" | "after" | "new", caption: string): string => {
  const label = `${change.title} (${change.area})`;
  const alt = `${side === "before" ? "Before" : side === "after" ? "After" : "New"}: ${label}`;
  return `<figure class="cl-pic cl-pic-${side}"><img src="${escapeHtml(pictureUrl(entry, shot))}" width="${shot.width}" height="${shot.height}" loading="lazy" decoding="async" draggable="false" alt="${escapeHtml(alt)}" data-side="${side}" data-media><figcaption>${caption}</figcaption>${frameOf(change.focus)}</figure>`;
};

/** One card: the changed ones with their pictures before and after and the divider, the new ones with one picture. */
function card(entry: Entry, change: Entry["changes"][number]): string {
  const title = escapeHtml(change.title);
  const changed = change.status === "changed" && change.before !== undefined;
  const head = `<h4>${title}</h4><div class="cl-card-meta"><span class="cl-area">${escapeHtml(change.area)}</span><span class="cl-badge cl-badge-${changed ? "changed" : "new"}">${changed ? "Changed" : "New"}</span></div><p class="cl-card-text">${escapeHtml(change.text)}</p>`;
  const zoom = `<button type="button" class="btn quiet cl-zoom" data-zoom hidden>Enlarge</button>`;
  const body =
    changed && change.before
      ? `<div class="cl-ba" data-ba><div class="cl-ba-frame" data-ba-frame>${picture(entry, change, change.before, "before", "Before")}${picture(entry, change, change.after, "after", "After")}</div><label class="cl-ba-control" data-ba-control hidden><span>Compare</span><input type="range" min="0" max="100" step="0.5" value="50" data-split></label>${zoom}</div>`
      : `<div class="cl-ba cl-ba-single"><div class="cl-ba-frame">${picture(entry, change, change.after, "new", "New")}</div>${zoom}</div>`;
  return `<li class="cl-card" data-card data-title="${title}">${head}${body}</li>`;
}

/** One version: its window, its title bar (date, link, Latest and the CurseForge button), its intro, cards and sections. */
function section(entry: Entry, latest: boolean): string {
  const titleId = `${entry.id}-title`;
  const date = entry.date
    ? `<time datetime="${escapeHtml(entry.date)}">${dateText(entry.date)}</time>`
    : "";
  const badge = latest ? `<span class="cl-latest">Latest</span>` : "";
  const download = latest
    ? `<a class="btn main" href="${CURSEFORGE_URL}" target="_blank" rel="noopener noreferrer" aria-label="Get it on CurseForge (opens CurseForge in a new tab)">Get it on CurseForge</a>`
    : "";
  const intro = entry.intro.length ? `<div class="cl-intro">${blocks(entry.intro)}</div>` : "";
  const cards = entry.changes.length
    ? `<div class="cl-shots"><div class="cl-shots-head"><h3>What changed on screen</h3>${entry.previous ? `<p class="cl-note">Before: ${escapeHtml(entry.previous)}. After: ${escapeHtml(entry.version)}.</p>` : ""}</div><ul class="cl-cards">${entry.changes.map((c) => card(entry, c)).join("")}</ul></div>`
    : "";
  const sections = entry.sections
    .map((s) => `<section class="cl-sec"><h3>${escapeHtml(s.title)}</h3>${blocks(s.blocks)}</section>`)
    .join("");
  return `<section class="wnd cl-ver" id="${entry.id}" aria-labelledby="${titleId}" data-version="${escapeHtml(entry.version)}"><header class="cl-ver-bar"><div class="cl-ver-head"><h2 id="${titleId}">${escapeHtml(entry.version)}</h2><p class="cl-ver-meta">${date}${badge}</p></div><div class="cl-ver-actions"><a class="cl-anchor" href="#${entry.id}" aria-label="Link to version ${escapeHtml(entry.version)}">#</a><button type="button" class="btn quiet" data-copy-link="${entry.id}" hidden>Copy link</button>${download}</div></header><div class="cl-ver-body">${intro}${cards}${sections}</div></section>`;
}

/** The anchor of a planned version: "upcoming-" and the version with dots and other marks as hyphens (never collides with "v..."). */
export const upcomingAnchorOf = (version: string): string => `upcoming-${version.replace(/[^0-9A-Za-z]+/g, "-")}`;

interface PlannedVersion {
  version: string;
  id: string;
  areas: Map<string, string[]>;
}

/** Groups planned items by version then area, preserving order of appearance. */
function groupComingUp(comingUp: ComingUp | null | undefined): PlannedVersion[] {
  if (!comingUp || comingUp.items.length === 0) return [];
  const versions = new Map<string, Map<string, string[]>>();
  for (const item of comingUp.items) {
    let areas = versions.get(item.version);
    if (!areas) {
      areas = new Map();
      versions.set(item.version, areas);
    }
    let texts = areas.get(item.area);
    if (!texts) {
      texts = [];
      areas.set(item.area, texts);
    }
    texts.push(item.text);
  }
  return [...versions.entries()].map(([version, areas]) => ({
    version,
    id: upcomingAnchorOf(version),
    areas,
  }));
}

/** One open window box per planned version, grouped by area. Empty when no planned items exist. */
export function renderComingUp(comingUp: ComingUp | null | undefined): string {
  const planned = groupComingUp(comingUp);
  if (planned.length === 0) return "";
  return planned
    .map(({ version, id, areas }) => {
      const titleId = `${id}-title`;
      const groups = [...areas.entries()]
        .map(
          ([area, texts]) =>
            `<div class="cl-coming-group"><h3 class="cl-coming-area">${escapeHtml(area)}</h3><ul class="cl-coming-list">${texts.map((t) => `<li>${escapeHtml(t)}</li>`).join("")}</ul></div>`,
        )
        .join("");
      return `<section class="wnd cl-ver cl-coming" id="${id}" aria-labelledby="${titleId}" data-upcoming="${escapeHtml(version)}"><header class="cl-ver-bar"><div class="cl-ver-head"><h2 id="${titleId}">Coming up in ${escapeHtml(version)}</h2><p class="cl-ver-meta"><span>Subject to change</span><span class="cl-upcoming">Upcoming</span></p></div></header><div class="cl-ver-body"><div class="cl-coming-groups">${groups}</div></div></section>`;
    })
    .join("");
}

/** The content of the page: the version index, then the planned boxes (if any) and published versions, newest first. */
export function renderChangelog(entries: readonly Entry[], comingUp?: ComingUp | null): string {
  const planned = groupComingUp(comingUp);
  const upcomingIndex = planned
    .map(
      ({ version, id }) =>
        `<li><a href="#${id}"><span>${escapeHtml(version)}</span> <span class="cl-upcoming">Upcoming</span></a></li>`,
    )
    .join("");
  const publishedIndex = entries
    .map(
      (e, i) =>
        `<li><a href="#${e.id}"><span>${escapeHtml(e.version)}</span>${i === 0 ? `<span class="cl-latest">Latest</span>` : ""}</a></li>`,
    )
    .join("");
  const versions = `${renderComingUp(comingUp)}${entries.map((e, i) => section(e, i === 0)).join("")}`;
  return `<div class="cl-layout band"><nav class="cl-index" aria-label="Versions" data-index><ul>${upcomingIndex}${publishedIndex}</ul></nav><div class="cl-versions">${versions}</div></div>`;
}

const SLOT = new RegExp(`<${CONTENT_TAG}>[\\s\\S]*?</${CONTENT_TAG}>`);

/** The built page with its content element filled by `content`, or null when the page has no such element. */
export function fillChangelog(shell: string, content: string): string | null {
  if (!SLOT.test(shell)) return null;
  return shell.replace(SLOT, () => `<${CONTENT_TAG}>${content}</${CONTENT_TAG}>`);
}
