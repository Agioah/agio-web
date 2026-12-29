// The cards of the changelog: one JSON file per version (<version>.json on the content branch, and in src/data/changelog as the
// build's snapshot). A card says what changed on screen, and names its pictures: <version>/<file>.webp on the branch, served by
// the Worker under /changelog/media/. This module holds the format and its checks, as pure functions: the build, the Worker and
// the download script run the same ones. A picture is not checked here (it is not in the repository): the page hides a card
// whose picture does not load.
// Exports: Pictures, Change, Shown, Shot, Focus, Status, validatePictureFile(data, version), isMediaVersion(v), MEDIA_VERSION.
import { CHANGELOG_LIMITS as L } from "../../config/changelog";

export type Status = "changed" | "new";

/** A picture: its file name inside <version>/ on the branch, and its size in pixels (set on the <img>, so no layout shift). */
export interface Shot {
  src: string;
  width: number;
  height: number;
}

/** The part of a picture the change is about, as fractions of its size (0 to 1). It is drawn as a frame. */
export interface Focus {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * A card. A "changed" card has the picture before and after; a "new" card has the picture after only. A hidden card
 * (hidden: true) is kept in the file for later and is not shown, so it may have no pictures at all.
 */
export interface Change {
  id: string;
  title: string;
  area: string;
  text: string;
  status: Status;
  hidden?: boolean;
  before?: Shot;
  after?: Shot;
  focus?: Focus;
}

/** A card the page shows: not hidden, and with the picture after (checked by validatePictureFile). */
export type Shown = Change & { after: Shot };

/**
 * The content of one version's file. `previous` is the version the "before" pictures come from (null for the first). `rev` is
 * an optional token: when it is set, the pictures carry it in their address (?v=), so a corrected picture shows at once.
 */
export interface Pictures {
  version: string;
  previous?: string | null;
  rev?: string;
  changes: Change[];
}

/** A version that can have pictures: digits and dots only (the address of its folder), 0.18.2. */
export const MEDIA_VERSION = /^\d+\.\d+\.\d+$/;
const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const FILE = /^[a-z0-9-]+\.webp$/;
const REV = /^[A-Za-z0-9._-]+$/;
const CONTROL = /[\u0000-\u001f\u007f]/;
const STATUSES: readonly string[] = ["changed", "new"];

/** Whether a value is a version whose folder can hold pictures. */
export const isMediaVersion = (v: unknown): v is string => typeof v === "string" && MEDIA_VERSION.test(v);

const isText = (v: unknown, max: number): v is string =>
  typeof v === "string" && v.trim() !== "" && v.length <= max && !CONTROL.test(v);
const isSide = (v: unknown): v is number => Number.isInteger(v) && (v as number) > 0 && (v as number) <= L.pictureSide;
const isFraction = (v: unknown): v is number => typeof v === "number" && v >= 0 && v <= 1;

/** The problems of a picture: its file name (a plain name, lower-case, .webp) and its size. */
function shotProblems(shot: unknown, label: string): string[] {
  if (typeof shot !== "object" || shot === null) return [`${label} is not an object with src, width and height`];
  const s = shot as Partial<Shot>;
  const problems: string[] = [];
  if (typeof s.src !== "string" || !FILE.test(s.src))
    problems.push(`${label}.src must be a lower-case file name ending in .webp, with no folder`);
  if (!isSide(s.width)) problems.push(`${label}.width must be a whole number above 0`);
  if (!isSide(s.height)) problems.push(`${label}.height must be a whole number above 0`);
  return problems;
}

/** The problems of a focus frame: four fractions, inside the picture. */
function focusProblems(focus: unknown, label: string): string[] {
  if (typeof focus !== "object" || focus === null) return [`${label} must be an object with x, y, w and h`];
  const f = focus as Partial<Focus>;
  if (!isFraction(f.x) || !isFraction(f.y) || !isFraction(f.w) || !isFraction(f.h))
    return [`${label} needs x, y, w and h as fractions from 0 to 1`];
  const problems: string[] = [];
  if (f.w === 0 || f.h === 0) problems.push(`${label} has no width or no height`);
  if (f.x + f.w > 1 || f.y + f.h > 1) problems.push(`${label} goes outside the picture`);
  return problems;
}

/**
 * The problems of one version's cards. `version` is the version the file is for (its name, and the folder of its pictures).
 * An empty list means the file has the right shape and limits. A version with cards must be a MEDIA_VERSION.
 */
export function validatePictureFile(data: unknown, version: string): string[] {
  if (typeof data !== "object" || data === null) return [`${version}: the file is not a JSON object`];
  const p = data as Partial<Pictures>;
  const problems: string[] = [];
  if (p.version !== version) problems.push(`${version}: the file says version ${String(p.version)}`);
  if (p.previous !== undefined && p.previous !== null && !isMediaVersion(p.previous))
    problems.push(`${version}: previous must be a version such as 0.18.1, or null`);
  if (p.rev !== undefined && (typeof p.rev !== "string" || p.rev.length > L.rev || !REV.test(p.rev)))
    problems.push(`${version}: rev must be up to ${L.rev} letters, digits, dots, hyphens or underscores`);
  if (!Array.isArray(p.changes)) return [...problems, `${version}: changes must be a list`];
  if (p.changes.length > L.cardsPerVersion)
    return [...problems, `${version}: more than ${L.cardsPerVersion} cards`];
  if (p.changes.length > 0 && !isMediaVersion(version))
    problems.push(`${version}: only versions such as 0.18.2 can have pictures`);

  const ids = new Set<string>();
  p.changes.forEach((change: unknown, i: number) => {
    const at = `${version} card ${i + 1}`;
    if (typeof change !== "object" || change === null) return problems.push(`${at} is not an object`);
    const c = change as Partial<Change>;
    const name = typeof c.id === "string" ? `${version}/${c.id}` : at;
    if (typeof c.id !== "string" || c.id.length > L.cardId || !ID.test(c.id))
      problems.push(`${at}: id must be lower-case words joined by hyphens, up to ${L.cardId} characters`);
    else if (ids.has(c.id)) problems.push(`${name}: the id is used twice`);
    else ids.add(c.id);
    if (!isText(c.title, L.cardTitle)) problems.push(`${name}: title is empty, too long or has control characters`);
    if (!isText(c.area, L.cardArea)) problems.push(`${name}: area is empty, too long or has control characters`);
    if (!isText(c.text, L.cardText)) problems.push(`${name}: text is empty, too long or has control characters`);
    if (!STATUSES.includes(c.status as string)) problems.push(`${name}: status must be changed or new`);
    if (c.hidden !== undefined && typeof c.hidden !== "boolean") problems.push(`${name}: hidden must be true or false`);
    const hidden = c.hidden === true;
    if (c.after !== undefined || !hidden) problems.push(...shotProblems(c.after, `${name} after`));
    if (c.status === "changed") {
      if (c.before !== undefined) problems.push(...shotProblems(c.before, `${name} before`));
      else if (!hidden) problems.push(`${name}: a changed card needs before`);
    } else if (c.status === "new" && c.before !== undefined) {
      problems.push(`${name}: a new card has no before picture`);
    }
    if (c.focus !== undefined) problems.push(...focusProblems(c.focus, `${name} focus`));
  });
  return problems;
}
