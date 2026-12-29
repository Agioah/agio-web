import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseChangelog, plainText, runsOf, versionOfHeading, type Block } from "./parse";

const SAMPLE = `<!-- generated -->

# Changelog

What changed for players.

## 0.2.0

Agio brings two things
into one addon.

### New

- **Bold** and \`code\` in one line (#196).
- A line that wraps
  onto a second one, with \`x\` at the end (#197, #198).

### Fixed

- Plain.

## 0.1.0

### Old

- Only this.
`;

const lists = (blocks: Block[]) => blocks.filter((b) => b.kind === "list");

describe("parseChangelog", () => {
  it("shows nothing of a comment, on one line or on several", () => {
    const { versions } = parseChangelog("## 0.2.0\n\nShown.\n\n<!-- one -->\n<!-- two\n- hidden item\n-->\n\n- Item.\n");
    const page = JSON.stringify(versions);
    expect(page).toContain("Shown.");
    expect(page).toContain("Item.");
    expect(page).not.toMatch(/one|two|hidden|--/);
  });

  it("reads the versions in the order of the file and leaves the preamble out", () => {
    const { versions } = parseChangelog(SAMPLE);
    expect(versions.map((v) => v.version)).toEqual(["0.2.0", "0.1.0"]);
    expect(JSON.stringify(versions)).not.toContain("What changed for players");
    expect(JSON.stringify(versions)).not.toContain("generated");
  });

  it("gives a version its intro paragraph, joined from its wrapped lines", () => {
    const [first] = parseChangelog(SAMPLE).versions;
    expect(first?.intro).toEqual([
      { kind: "paragraph", runs: [{ kind: "text", text: "Agio brings two things into one addon." }] },
    ]);
  });

  it("gives each ### section its bullets, with wrapped lines joined to their item", () => {
    const [first] = parseChangelog(SAMPLE).versions;
    expect(first?.sections.map((s) => s.title)).toEqual(["New", "Fixed"]);
    const items = lists(first?.sections[0]?.blocks ?? []);
    expect(items).toHaveLength(1);
    expect(items[0]?.items.map((runs) => plainText(runs))).toEqual([
      "Bold and code in one line.",
      "A line that wraps onto a second one, with x at the end.",
    ]);
  });

  it("turns **bold** and `code` into runs, and removes the issue marks", () => {
    const [first] = parseChangelog(SAMPLE).versions;
    const [item] = lists(first?.sections[0]?.blocks ?? [])[0]?.items ?? [];
    expect(item).toEqual([
      { kind: "strong", text: "Bold" },
      { kind: "text", text: " and " },
      { kind: "code", text: "code" },
      { kind: "text", text: " in one line." },
    ]);
    expect(JSON.stringify(parseChangelog(SAMPLE))).not.toMatch(/#19[678]/);
  });

  it("keeps the characters of HTML as plain text, for Astro to escape", () => {
    const { versions } = parseChangelog("## 1.0.0\n\n### X\n\n- Use <img src=x onerror=alert(1)> & \"quotes\".\n");
    const item = lists(versions[0]?.sections[0]?.blocks ?? [])[0]?.items[0];
    expect(item).toEqual([{ kind: "text", text: 'Use <img src=x onerror=alert(1)> & "quotes".' }]);
  });

  it("leaves a marker that does not close as text", () => {
    expect(runsOf("a ** b and `open")).toEqual([{ kind: "text", text: "a ** b and `open" }]);
  });

  it("accepts a version with no intro and no section, and a version heading with a date", () => {
    const { versions } = parseChangelog("## [0.3.0] - 2026-01-02\n\n## 0.2.9\n");
    expect(versions.map((v) => [v.version, v.intro.length, v.sections.length])).toEqual([
      ["0.3.0", 0, 0],
      ["0.2.9", 0, 0],
    ]);
  });

  it("reads the real changelog of the addon: no Unreleased section, every version has text", () => {
    const text = readFileSync(new URL("../../data/changelog/CHANGELOG.md", import.meta.url), "utf8");
    const { versions } = parseChangelog(text);
    expect(versions.length).toBeGreaterThan(0);
    expect(text).not.toMatch(/^## Unreleased/m);
    for (const v of versions) expect(v.sections.length + v.intro.length, v.version).toBeGreaterThan(0);
  });
});

describe("versionOfHeading", () => {
  it("reads the version of a heading with brackets or a date", () => {
    expect(versionOfHeading("[0.18.0] - 2026-12-27")).toBe("0.18.0");
    expect(versionOfHeading("0.18.0-beta1")).toBe("0.18.0-beta1");
  });
});
