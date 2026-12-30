import { describe, it, expect } from "vitest";
import { buildEntries, type Bundle } from "./entries";
import { snapshotBundle, snapshotEntries, snapshotHtml } from "./load";
import { CONTENT_TAG, fillChangelog, renderChangelog } from "./render";

/** The snapshot with one shown card and one hidden card for its latest version. */
function withCards(): Bundle {
  const after = { src: "wider-window-after.webp", width: 1600, height: 883 };
  const card = { title: "A wider window", area: "Auction House", text: "It opens wider.", status: "new" as const, after };
  const changes = [
    { ...card, id: "wider-window" },
    { ...card, id: "noise", hidden: true },
  ];
  return { ...snapshotBundle(), pictures: { "0.18.1": { version: "0.18.1", previous: "0.18.0", changes } } };
}

describe("the snapshot in src/data/changelog", () => {
  it("passes every check (the build stops otherwise) and has the versions of its text, newest first", () => {
    const bundle = snapshotBundle();
    expect(bundle.text).toContain("## 0.18.1");
    const versions = snapshotEntries().map((e) => e.version);
    expect(versions[0]).toBe("0.18.1");
    expect(versions).toContain("0.18.0");
  });

  it("shows a version without cards as its text only, with no picture", () => {
    const { text, releases } = snapshotBundle();
    const [latest] = buildEntries({ text, releases, pictures: {} });
    expect(latest!.changes).toEqual([]);
    expect(renderChangelog([latest!])).not.toContain("<img");
  });

  it("shows the cards of a version, without its hidden ones", () => {
    const [latest] = buildEntries(withCards());
    expect(latest!.changes.map((c) => c.id)).toEqual(["wider-window"]);
    expect(latest!.media).toBe("/changelog/media/0.18.1/");
  });

  it("gives the same page the Worker gives for the same content, so the build and the Worker agree", () => {
    const shell = `<main><${CONTENT_TAG}></${CONTENT_TAG}></main>`;
    const bundle = snapshotBundle();
    const fromWorker = fillChangelog(shell, renderChangelog(buildEntries(bundle), bundle.comingUp));
    expect(fromWorker).toBe(`<main><${CONTENT_TAG}>${snapshotHtml()}</${CONTENT_TAG}></main>`);
  });

  it("loads the sample coming-up.json and renders an open Upcoming box above the versions", () => {
    const bundle = snapshotBundle();
    expect(bundle.comingUp?.schema).toBe(1);
    expect(bundle.comingUp?.items).toHaveLength(9);
    const html = snapshotHtml();
    expect(html).toContain("Coming up in 0.19.0");
    expect(html).toContain("Subject to change");
    expect(html).toContain('<span class="cl-upcoming">Upcoming</span>');
    expect(html).not.toContain("<details");
    expect(html.indexOf('id="upcoming-0-19-0"')).toBeLessThan(html.indexOf('id="v0-18-1"'));
  });

  it("points its pictures at the Worker's media folder, never at the public folder", () => {
    const html = renderChangelog(buildEntries(withCards()));
    expect(html).toContain("/changelog/media/0.18.1/");
    expect(html).not.toMatch(/\/changelog\/0\.\d+\.\d+\//);
    expect(html).not.toMatch(/\sstyle=/);
    expect(html).not.toContain("<script");
  });
});
