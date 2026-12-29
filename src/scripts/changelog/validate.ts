// The checks of the content the Worker takes from the branch, and of the snapshot: the text (CHANGELOG.md) and the release
// dates (releases.json). Each returns the problems it finds; an empty list means the content is right. The limits are in
// config/changelog.ts. Pure functions: the build, the Worker and the tests run the same ones.
// Exports: TEXT_VERSION, textProblems(markdown), releasesOf(data).
import { CHANGELOG_LIMITS as L } from "../../config/changelog";
import { parseChangelog } from "./parse";

/** A version as the addon's text names it: 0.18.2, 0.18.0-beta1. */
export const TEXT_VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.]+)?$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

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
