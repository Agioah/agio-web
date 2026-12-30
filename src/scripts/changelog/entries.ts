// The versions the page shows, from the three parts of the content (the text, the release dates and the cards of each version).
// The same function runs in the build (the snapshot) and in the Worker (the branch), so both give the same page for the same content.
// Exports: Bundle, Entry, buildEntries(bundle), anchorOf(version).
import { MEDIA_PATH } from "../../config/changelog";
import { parseChangelog, type Block, type Section } from "./parse";
import type { Pictures, Shown } from "./pictures";
import type { ComingUp } from "./validate";

/** The parts of the content, each already checked: the text as written, the dates, the cards of each version, and optional planned items. */
export interface Bundle {
  text: string;
  releases: Record<string, string>;
  pictures: Record<string, Pictures>;
  comingUp?: ComingUp | null;
}

/** One version as the page shows it. `changes` are the cards that are not hidden; `media` is the address of its pictures. */
export interface Entry {
  version: string;
  id: string;
  date: string | null;
  intro: Block[];
  sections: Section[];
  previous: string | null;
  rev: string | null;
  changes: Shown[];
  media: string;
}

/** The anchor of a version: "v" and the version with its dots and other marks as hyphens ("0.18.0-beta1" is "v0-18-0-beta1"). */
export const anchorOf = (version: string): string => `v${version.replace(/[^0-9A-Za-z]+/g, "-")}`;

/** The versions of the text, newest first, each with its date, its text and its visible cards. */
export function buildEntries(bundle: Bundle): Entry[] {
  const { versions } = parseChangelog(bundle.text);
  return versions.map((v): Entry => {
    const cards = bundle.pictures[v.version];
    return {
      version: v.version,
      id: anchorOf(v.version),
      date: bundle.releases[v.version] ?? null,
      intro: v.intro,
      sections: v.sections,
      previous: cards?.previous ?? null,
      rev: cards?.rev ?? null,
      changes: (cards?.changes ?? []).filter((c): c is Shown => c.hidden !== true && c.after !== undefined),
      media: `${MEDIA_PATH}${v.version}/`,
    };
  });
}
