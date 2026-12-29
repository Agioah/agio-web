// The parser of the changelog page: the Markdown of the addon's changelog (src/data/changelog/CHANGELOG.md) becomes versions,
// each with its optional intro (paragraphs), its sections (### headings) and their blocks (paragraphs and bullet lists). The
// text of a block is inline runs: plain text, **bold** and `code`. The page renders the runs as text nodes, so every character
// is escaped by Astro and nothing of the source is written as HTML. Wrapped lines are joined with a space, and an issue
// mark such as "(#196)" is removed from the text. The preamble of the file (its title, its comments) is not part of any version.
// Exports: parseChangelog(markdown), Changelog, Version, Section, Block, Run, plainText(runs).

/** A run of inline text: plain, bold or code. */
export type Run = { kind: "text" | "strong" | "code"; text: string };

/** A block of a section or of an intro: a paragraph, or a bullet list whose items are runs. */
export type Block =
  | { kind: "paragraph"; runs: Run[] }
  | { kind: "list"; items: Run[][] };

/** A section of a version: its ### heading and its blocks. */
export interface Section {
  title: string;
  blocks: Block[];
}

/** A version: its heading's version (without brackets or a date), the blocks before its first section, and its sections. */
export interface Version {
  version: string;
  intro: Block[];
  sections: Section[];
}

export interface Changelog {
  versions: Version[];
}

// An issue mark: "(#196)" or "(#196, #197)". Removed from the text, with the space before it.
const ISSUE_MARK = /\s*\(#\d+(?:,\s*#\d+)*\)/g;
const BULLET = /^\s{0,3}[-*]\s+(.*)$/;
const INLINE = /\*\*(.+?)\*\*|`([^`]+)`/g;

/** The runs of one line of text: **bold**, `code` and plain text. Markers that do not close stay as text. */
export function runsOf(text: string): Run[] {
  const runs: Run[] = [];
  let last = 0;
  for (const match of text.matchAll(INLINE)) {
    const at = match.index ?? 0;
    if (at > last) runs.push({ kind: "text", text: text.slice(last, at) });
    if (match[1] !== undefined) runs.push({ kind: "strong", text: match[1] });
    else runs.push({ kind: "code", text: match[2] ?? "" });
    last = at + match[0].length;
  }
  if (last < text.length) runs.push({ kind: "text", text: text.slice(last) });
  return runs;
}

/** The text of some runs, without their marks (for the tests and for the titles). */
export const plainText = (runs: readonly Run[]): string => runs.map((r) => r.text).join("");

/** The text of a line without the issue marks and the spaces at its ends. */
const cleanOf = (text: string): string => text.replace(ISSUE_MARK, "").trim();

/** The version a "## " heading names: "## [0.18.1] - 2026-12-27" is "0.18.1", "## 0.18.0-beta1" is "0.18.0-beta1". */
export function versionOfHeading(heading: string): string {
  const first = heading.trim().split(/\s+/)[0] ?? "";
  return first.replace(/^\[|\]$/g, "");
}

/** Parses the changelog. Blank lines end a block; indented or lazy lines continue the item or paragraph above them. */
export function parseChangelog(markdown: string): Changelog {
  const versions: Version[] = [];
  let version: Version | null = null;
  let section: Section | null = null;
  // The block being read: a paragraph (its lines) or a list (its items, each as its lines).
  let paragraph: string[] | null = null;
  let list: string[][] | null = null;
  let blocks: Block[] = [];

  const closeBlock = (): void => {
    if (paragraph) {
      const text = cleanOf(paragraph.join(" "));
      if (text) blocks.push({ kind: "paragraph", runs: runsOf(text) });
      paragraph = null;
    }
    if (list) {
      const items = list
        .map((lines) => cleanOf(lines.join(" ")))
        .filter((text) => text !== "")
        .map((text) => runsOf(text));
      if (items.length) blocks.push({ kind: "list", items });
      list = null;
    }
  };
  const closeSection = (): void => {
    closeBlock();
    if (section) section.blocks = blocks;
    else if (version) version.intro = blocks;
    blocks = [];
    section = null;
  };
  const closeVersion = (): void => {
    closeSection();
    if (version) versions.push(version);
    version = null;
  };

  // A comment starts a line of its own and may take several lines: none of them is shown.
  let inComment = false;
  for (const raw of markdown.split("\n")) {
    const line = raw.replace(/\s+$/, "");
    if (inComment || line.trimStart().startsWith("<!--")) {
      inComment = !line.endsWith("-->");
      continue;
    }
    if (/^##\s/.test(line)) {
      closeVersion();
      version = { version: versionOfHeading(line.replace(/^##\s+/, "")), intro: [], sections: [] };
      continue;
    }
    if (!version) continue;
    if (/^###\s/.test(line)) {
      closeSection();
      section = { title: cleanOf(line.replace(/^###\s+/, "")), blocks: [] };
      version.sections.push(section);
      continue;
    }
    if (line.trim() === "") {
      closeBlock();
      continue;
    }
    const bullet = BULLET.exec(line);
    if (bullet) {
      if (paragraph) closeBlock();
      list ??= [];
      list.push([bullet[1] ?? ""]);
      continue;
    }
    if (list) {
      // An indented line, or a lazy one with no blank line before it, continues the item above.
      list[list.length - 1]?.push(line.trim());
      continue;
    }
    paragraph ??= [];
    paragraph.push(line.trim());
  }
  closeVersion();
  return { versions };
}
