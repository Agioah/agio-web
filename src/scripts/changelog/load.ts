// The snapshot of the changelog: the content as it was last downloaded into src/data/changelog (mise run changelog), the copy
// the build renders into the page. The Worker serves the branch's content over it, and uses this copy when the branch is not
// there. Every part is checked here: a snapshot that breaks the checks stops the build.
// Exports: snapshotBundle(), snapshotEntries(), snapshotHtml().
import changelogText from "../../data/changelog/CHANGELOG.md?raw";
import releases from "../../data/changelog/releases.json";
import { buildEntries, type Bundle, type Entry } from "./entries";
import { releasesOf, TEXT_VERSION, textProblems } from "./validate";
import { validatePictureFile, type Pictures } from "./pictures";
import { renderChangelog } from "./render";

const FILES = import.meta.glob<Pictures>("../../data/changelog/*.json", { eager: true, import: "default" });

/** The snapshot, checked. A problem throws: the build must not publish a page that the checks refuse. */
export function snapshotBundle(): Bundle {
  const problems = textProblems(changelogText);
  const dates = releasesOf(releases);
  problems.push(...dates.problems);
  const pictures: Record<string, Pictures> = {};
  for (const [path, data] of Object.entries(FILES)) {
    const file = path.split("/").pop() ?? path;
    if (file === "releases.json") continue;
    const version = file.replace(/\.json$/, "");
    if (!TEXT_VERSION.test(version)) {
      problems.push(`${file}: the file name must be a version such as 0.18.2.json`);
      continue;
    }
    problems.push(...validatePictureFile(data, version));
    pictures[version] = data;
  }
  if (problems.length > 0)
    throw new Error(`The changelog snapshot in src/data/changelog has ${problems.length} problem(s):\n${problems.join("\n")}`);
  return { text: changelogText, releases: dates.dates, pictures };
}

/** The versions of the snapshot, newest first. */
export const snapshotEntries = (): Entry[] => buildEntries(snapshotBundle());

/** The content element of the page for the snapshot (the build writes it into the page). */
export const snapshotHtml = (): string => renderChangelog(snapshotEntries());
