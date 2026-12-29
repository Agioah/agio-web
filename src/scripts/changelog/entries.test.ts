import { describe, it, expect } from "vitest";
import { MEDIA_PATH } from "../../config/changelog";
import { anchorOf, buildEntries, type Bundle } from "./entries";
import type { Change, Pictures } from "./pictures";

const shot = (src: string) => ({ src, width: 800, height: 600 });
const card = (id: string, extra: Partial<Change> = {}): Change => ({
  id,
  title: `Card ${id}`,
  area: "Interface",
  text: "Text.",
  status: "changed",
  before: shot(`${id}-before.webp`),
  after: shot(`${id}-after.webp`),
  ...extra,
});

const TEXT = "# Changelog\n\n## 0.18.1\n\n### Interface\n\n- Shows the window.\n\n## 0.18.0\n\n- Earlier.\n";

function bundle(pictures: Record<string, Pictures> = {}): Bundle {
  return { text: TEXT, releases: { "0.18.1": "2026-12-27" }, pictures };
}

describe("anchorOf", () => {
  it("turns a version into an anchor with hyphens", () => {
    expect(anchorOf("0.18.1")).toBe("v0-18-1");
    expect(anchorOf("0.18.0-beta1")).toBe("v0-18-0-beta1");
  });
});

describe("buildEntries", () => {
  it("lists the versions of the text, newest first, with their dates (null when unknown)", () => {
    const entries = buildEntries(bundle());
    expect(entries.map((e) => [e.version, e.id, e.date])).toEqual([
      ["0.18.1", "v0-18-1", "2026-12-27"],
      ["0.18.0", "v0-18-0", null],
    ]);
  });

  it("takes the cards from the pictures of the version, leaving out the hidden ones", () => {
    const entries = buildEntries(
      bundle({
        "0.18.1": {
          version: "0.18.1",
          previous: "0.18.0",
          rev: "r7",
          changes: [card("shown"), card("later", { hidden: true, before: undefined, after: undefined })],
        },
      }),
    );
    const latest = entries[0]!;
    expect(latest.changes.map((c) => c.id)).toEqual(["shown"]);
    expect(latest.previous).toBe("0.18.0");
    expect(latest.rev).toBe("r7");
    expect(latest.media).toBe(`${MEDIA_PATH}0.18.1/`);
  });

  it("gives a version with no card file no cards and no revision", () => {
    const entries = buildEntries(bundle());
    expect(entries[0]!.changes).toEqual([]);
    expect(entries[0]!.previous).toBeNull();
    expect(entries[0]!.rev).toBeNull();
  });

  it("leaves out a visible card with no after picture, as a last guard (checked files always have one)", () => {
    const entries = buildEntries(
      bundle({ "0.18.1": { version: "0.18.1", changes: [card("no-after", { after: undefined })] } }),
    );
    expect(entries[0]!.changes).toEqual([]);
  });
});
