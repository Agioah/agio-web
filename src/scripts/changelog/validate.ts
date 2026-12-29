// The checks of the content the Worker takes from the branch, and of the snapshot: the text (CHANGELOG.md), the release
// dates (releases.json), and the planned items (coming-up.json). Each returns the problems it finds; an empty list means
// the content is right. The limits are in config/changelog.ts. Pure functions: the build, the Worker and the tests run the
// same ones.
// Exports: TEXT_VERSION, COMING_UP_VERSION, textProblems(markdown), releasesOf(data), ComingUpItem, ComingUp, comingUpOf(data).
import { CHANGELOG_LIMITS as L } from "../../config/changelog";
import { parseChangelog } from "./parse";

/** A version as the addon's text names it: 0.18.2, 0.18.0-beta1. */
export const TEXT_VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.]+)?$/;
/** A planned version in coming-up.json: digits and dots only (such as 0.19.0). */
export const COMING_UP_VERSION = /^\d+(?:\.\d+)*$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const CONTROL = /[\u0000-\u001f\u007f]/;

/** One planned item in coming-up.json. */
export interface ComingUpItem {
  version: string;
  area: string;
  text: string;
}

/** The validated content of coming-up.json. */
export interface ComingUp {
  schema: 1;
  items: ComingUpItem[];
}

/** The problems of the changelog text: its size, its versions, and the size of each section, list and line. */
export function textProblems(markdown: unknown): string[] {
  if (typeof markdown !== "string") return ["the text is not a string"];
  if (new TextEncoder().encode(markdown).length > L.textBytes) return [`the text is larger than ${L.textBytes} bytes`];
  const { versions } = parseChangelog(markdown);
  if (versions.length === 0) return ["the text has no version"];
  if (versions.length > L.versions) return [`the text has more than ${L.versions} versions`];
  const problems: string[] = [];
  for (const v of versions) {
    if (!TEXT_VERSION.test(v.version) || v.version.length > 40) problems.push(`a version heading is not a version`);
    if (v.sections.length > L.sectionsPerVersion) problems.push(`${v.version} has more than ${L.sectionsPerVersion} sections`);
    for (const block of [...v.intro, ...v.sections.flatMap((s) => s.blocks)]) {
      if (block.kind === "list" && block.items.length > L.itemsPerBlock)
        problems.push(`${v.version} has a list longer than ${L.itemsPerBlock} items`);
      const runs = block.kind === "paragraph" ? [block.runs] : block.items;
      for (const line of runs) {
        if (line.some((run) => run.text.length > L.runChars))
          problems.push(`${v.version} has a line longer than ${L.runChars} characters`);
      }
    }
  }
  return problems;
}

/** Whether a string is a real calendar date written YYYY-MM-DD. */
const isDate = (date: string): boolean =>
  DATE.test(date) && new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) === date;

/**
 * The release dates of releases.json. An entry that is not a version and a date is left out and named in the problems; the
 * rest are kept. A file that is not an object, or has too many entries, gives no dates at all.
 */
export function releasesOf(data: unknown): { dates: Record<string, string>; problems: string[] } {
  if (typeof data !== "object" || data === null || Array.isArray(data))
    return { dates: {}, problems: ["releases.json is not an object of version: date"] };
  const entries = Object.entries(data);
  if (entries.length > L.releases) return { dates: {}, problems: [`releases.json has more than ${L.releases} entries`] };
  const dates: Record<string, string> = {};
  const problems: string[] = [];
  for (const [version, date] of entries) {
    if (!TEXT_VERSION.test(version) || version.length > 40) {
      problems.push("a release key is not a version");
      continue;
    }
    if (typeof date !== "string" || !isDate(date)) {
      problems.push(`release ${version}: the date is not a YYYY-MM-DD date`);
      continue;
    }
    dates[version] = date;
  }
  return { dates, problems };
}

const isComingUpText = (value: unknown, max: number): value is string =>
  typeof value === "string" && value.trim() !== "" && value.length <= max && !CONTROL.test(value);

/**
 * The planned items of coming-up.json. Any bad shape or bad item refuses the entire file (comingUp is null) and names the
 * problems found, so the whole "Coming up" section is hidden rather than showing partial or malformed data.
 */
export function comingUpOf(data: unknown): { comingUp: ComingUp | null; problems: string[] } {
  if (typeof data !== "object" || data === null || Array.isArray(data))
    return { comingUp: null, problems: ["coming-up.json is not a JSON object"] };
  const file = data as { schema?: unknown; items?: unknown };
  if (file.schema !== 1) return { comingUp: null, problems: ["coming-up.json schema must be 1"] };
  if (!Array.isArray(file.items)) return { comingUp: null, problems: ["coming-up.json items must be a list"] };
  if (file.items.length > L.comingUpItems)
    return { comingUp: null, problems: [`coming-up.json has more than ${L.comingUpItems} items`] };
  const items: ComingUpItem[] = [];
  const problems: string[] = [];
  file.items.forEach((raw: unknown, i: number) => {
    const at = `coming-up.json item ${i + 1}`;
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
      problems.push(`${at} is not an object`);
      return;
    }
    const item = raw as { version?: unknown; area?: unknown; text?: unknown };
    if (
      typeof item.version !== "string" ||
      item.version.length > L.comingUpVersion ||
      !COMING_UP_VERSION.test(item.version)
    ) {
      problems.push(`${at}: version must be digits and dots`);
      return;
    }
    if (!isComingUpText(item.area, L.comingUpArea)) {
      problems.push(`${at}: area is empty, too long or has control characters`);
      return;
    }
    if (!isComingUpText(item.text, L.comingUpText)) {
      problems.push(`${at}: text is empty, too long or has control characters`);
      return;
    }
    items.push({ version: item.version, area: item.area, text: item.text });
  });
  if (problems.length > 0) return { comingUp: null, problems };
  return { comingUp: { schema: 1, items }, problems: [] };
}
