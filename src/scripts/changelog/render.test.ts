import { describe, it, expect } from "vitest";
import { CURSEFORGE_URL } from "../../config/site";
import { buildEntries, type Bundle } from "./entries";
import type { Change, Pictures } from "./pictures";
import { CONTENT_TAG, escapeHtml, fillChangelog, renderChangelog, renderComingUp, upcomingAnchorOf } from "./render";

const shot = (src: string) => ({ src, width: 800, height: 600 });
const changed = (id: string, extra: Partial<Change> = {}): Change => ({
  id,
  title: `Window ${id}`,
  area: "Interface",
  text: "The window is new.",
  status: "changed",
  before: shot(`${id}-before.webp`),
  after: shot(`${id}-after.webp`),
  ...extra,
});

function bundle(text: string, pictures: Record<string, Pictures> = {}, releases: Record<string, string> = {}): Bundle {
  return { text, releases, pictures };
}

const TEXT = "# Changelog\n\n## 0.18.1\n\n### Interface\n\n- Shows the window.\n\n## 0.18.0\n\n- Earlier.\n";

describe("escapeHtml", () => {
  it("escapes the five characters that can open markup or end an attribute", () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe("&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
  });
});

describe("renderChangelog", () => {
  it("writes the version index and one window per version, newest first", () => {
    const html = renderChangelog(buildEntries(bundle(TEXT, {}, { "0.18.1": "2026-12-27" })));
    expect(html.indexOf('id="v0-18-1"')).toBeLessThan(html.indexOf('id="v0-18-0"'));
    expect(html).toContain('<nav class="cl-index" aria-label="Versions" data-index>');
    expect(html).toContain('<a href="#v0-18-1"><span>0.18.1</span><span class="cl-latest">Latest</span></a>');
    expect(html).toContain('<time datetime="2026-12-27">December 27, 2026</time>');
  });

  it("gives the CurseForge button to the latest version only", () => {
    const html = renderChangelog(buildEntries(bundle(TEXT)));
    expect(html.split(CURSEFORGE_URL).length - 1).toBe(1);
  });

  it("writes a changed card with title first, area and status beneath, and two pictures on the media folder", () => {
    const html = renderChangelog(
      buildEntries(bundle(TEXT, { "0.18.1": { version: "0.18.1", previous: "0.18.0", rev: "r1", changes: [changed("window")] } })),
    );
    expect(html).toContain('<h4>Window window</h4><div class="cl-card-meta"><span class="cl-area">Interface</span><span class="cl-badge cl-badge-changed">Changed</span></div>');
    expect(html).toContain('<div class="cl-shots-head"><h3>What changed on screen</h3><p class="cl-note">Before: 0.18.0. After: 0.18.1.</p></div>');
    expect(html).toContain('<div class="cl-ba" data-ba>');
    expect(html).toContain('src="/changelog/media/0.18.1/window-before.webp?v=r1" width="800" height="600" loading="lazy" decoding="async" draggable="false"');
    expect(html).toContain('src="/changelog/media/0.18.1/window-after.webp?v=r1"');
    expect(html).toContain('<label class="cl-ba-control" data-ba-control hidden>');
    expect(html).toContain('<input type="range" min="0" max="100" step="0.5" value="50" data-split>');
  });

  it("writes a new card with one picture and no divider", () => {
    const html = renderChangelog(
      buildEntries(
        bundle(TEXT, {
          "0.18.1": {
            version: "0.18.1",
            changes: [{ id: "tab", title: "Tab", area: "Auction", text: "New tab.", status: "new", after: shot("tab.webp") }],
          },
        }),
      ),
    );
    expect(html).toContain('<div class="cl-ba cl-ba-single">');
    expect(html).toContain('<span class="cl-badge cl-badge-new">New</span>');
    expect(html).not.toContain("data-ba-control");
  });

  it("leaves out hidden cards and their pictures", () => {
    const html = renderChangelog(
      buildEntries(bundle(TEXT, { "0.18.1": { version: "0.18.1", changes: [changed("later", { hidden: true, before: undefined, after: undefined })] } })),
    );
    expect(html).not.toContain("Window later");
    expect(html).not.toContain("cl-shots");
  });

  it("escapes hostile text, file names and revision tokens: nothing becomes markup", () => {
    const hostile =
      "# Changelog\n\n## 0.18.1\n\n- <img src=x onerror=alert(1)> and <script>alert(2)</script>\n";
    const html = renderChangelog(
      buildEntries(
        bundle(hostile, {
          "0.18.1": {
            version: "0.18.1",
            rev: 'r"1',
            changes: [changed('x" onload="alert(3)', { title: '<b onmouseover="alert(4)">t</b>', area: "<i>", text: "</li><script>" })],
          },
        }),
      ),
    );
    expect(html).not.toContain("<script");
    expect(html).not.toContain("<img src=x");
    expect(html).not.toContain("<b onmouseover");
    // Every image tag is a plain tag: its attributes are name="value" with no quote left inside a value.
    const imgTags = html.match(/<img\b[^>]*>/g) ?? [];
    expect(imgTags.length).toBeGreaterThan(0);
    for (const tag of imgTags) expect(tag).toMatch(/^<img(?: [a-z-]+(?:="[^"]*")?)*>$/);
    expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;");
  });

  it("writes no style attribute at all (the page's CSP forbids them)", () => {
    const html = renderChangelog(
      buildEntries(
        bundle(TEXT, {
          "0.18.1": { version: "0.18.1", changes: [changed("focus", { focus: { x: 0.1, y: 0.2, w: 0.3, h: 0.4 } })] },
        }),
      ),
    );
    expect(html).not.toMatch(/\sstyle=/);
    expect(html).toContain('<rect x="10" y="20" width="30" height="40"/>');
  });

  it("writes the same HTML for the same content every time", () => {
    const data = bundle(TEXT, { "0.18.1": { version: "0.18.1", previous: "0.18.0", changes: [changed("a")] } }, { "0.18.1": "2026-12-27" });
    expect(renderChangelog(buildEntries(data))).toBe(renderChangelog(buildEntries(data)));
  });
});

describe("renderComingUp", () => {
  it("returns nothing when missing or empty", () => {
    expect(renderComingUp(null)).toBe("");
    expect(renderComingUp({ schema: 1, items: [] })).toBe("");
  });

  it("builds upcoming anchors that never collide with published version anchors", () => {
    expect(upcomingAnchorOf("0.19.0")).toBe("upcoming-0-19-0");
    expect(upcomingAnchorOf("0.18.1")).not.toBe("v0-18-1");
  });

  it("renders one open window box and one index entry per planned version, above the published versions", () => {
    const html = renderChangelog(buildEntries(bundle(TEXT)), {
      schema: 1,
      items: [
        { version: "0.19.0", area: "Auction House", text: "First AH item." },
        { version: "0.19.0", area: "Prices", text: "Price item." },
        { version: "0.19.0", area: "Auction House", text: "Second AH item." },
        { version: "0.20.0", area: "Professions", text: "Later item." },
      ],
    });
    expect(html).not.toContain("<details");
    expect(html).toContain('<li><a href="#upcoming-0-19-0"><span>0.19.0</span> <span class="cl-upcoming">Upcoming</span></a></li>');
    expect(html).toContain('<li><a href="#upcoming-0-20-0"><span>0.20.0</span> <span class="cl-upcoming">Upcoming</span></a></li>');
    expect(html).toContain('<li><a href="#v0-18-1"><span>0.18.1</span><span class="cl-latest">Latest</span></a></li>');
    expect(html.indexOf('href="#upcoming-0-19-0"')).toBeLessThan(html.indexOf('href="#upcoming-0-20-0"'));
    expect(html.indexOf('href="#upcoming-0-20-0"')).toBeLessThan(html.indexOf('href="#v0-18-1"'));
    expect(html.indexOf('id="upcoming-0-19-0"')).toBeLessThan(html.indexOf('id="upcoming-0-20-0"'));
    expect(html.indexOf('id="upcoming-0-20-0"')).toBeLessThan(html.indexOf('id="v0-18-1"'));
    expect(html.indexOf('class="cl-versions"')).toBeLessThan(html.indexOf('id="upcoming-0-19-0"'));
    expect(html).toContain('<section class="wnd cl-ver cl-coming" id="upcoming-0-19-0" aria-labelledby="upcoming-0-19-0-title" data-upcoming="0.19.0">');
    expect(html).toContain('<h2 id="upcoming-0-19-0-title">Coming up in 0.19.0</h2><p class="cl-ver-meta"><span>Subject to change</span><span class="cl-upcoming">Upcoming</span></p>');
    expect(html).toContain('<h2 id="upcoming-0-20-0-title">Coming up in 0.20.0</h2>');
    expect(html).toContain('<h3 class="cl-coming-area">Auction House</h3>');
    expect(html.split("Auction House").length - 1).toBe(1);
    expect(html.split(CURSEFORGE_URL).length - 1).toBe(1);
    expect(html).not.toContain('data-copy-link="upcoming-0-19-0"');
    expect(html).not.toMatch(/\sstyle=/);
  });

  it("renders a single planned version box without CurseForge or copy link controls", () => {
    const single = renderComingUp({
      schema: 1,
      items: [{ version: "0.19.0", area: "Prices", text: "Only item." }],
    });
    expect(single).toContain('<h2 id="upcoming-0-19-0-title">Coming up in 0.19.0</h2>');
    expect(single).toContain("<span>Subject to change</span>");
    expect(single).toContain('<span class="cl-upcoming">Upcoming</span>');
    expect(single).toContain('<h3 class="cl-coming-area">Prices</h3>');
    expect(single).not.toContain("<details");
    expect(single).not.toContain("data-copy-link");
    expect(single).not.toContain(CURSEFORGE_URL);
  });

  it("escapes markup in version, area and text", () => {
    const html = renderComingUp({
      schema: 1,
      items: [{ version: "0.19.0", area: "<b>Area</b>", text: '<script>alert(1)</script> & <img src=x onerror=alert(2)>' }],
    });
    expect(html).not.toContain("<script");
    expect(html).not.toContain("<b>Area</b>");
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).toContain("&lt;b&gt;Area&lt;/b&gt;");
  });
});

describe("fillChangelog", () => {
  const shell = `<main><${CONTENT_TAG}>old</${CONTENT_TAG}></main>`;

  it("replaces the content element and keeps the rest of the page", () => {
    expect(fillChangelog(shell, "<p>new</p>")).toBe(`<main><${CONTENT_TAG}><p>new</p></${CONTENT_TAG}></main>`);
  });

  it("returns null when the page has no content element", () => {
    expect(fillChangelog("<main></main>", "<p>new</p>")).toBeNull();
  });

  it("keeps dollar signs in the content as they are", () => {
    expect(fillChangelog(shell, "<p>$& $1 $$</p>")).toBe(`<main><${CONTENT_TAG}><p>$& $1 $$</p></${CONTENT_TAG}></main>`);
  });
});
