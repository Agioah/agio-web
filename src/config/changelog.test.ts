import { describe, expect, it } from "vitest";
import { CHANGELOG_PATH, isChangelogPath } from "./changelog";
import { changelogAlternates, sitemapXml } from "./seo";

describe("isChangelogPath", () => {
  it("is the changelog address with or without .html, a trailing slash or a query", () => {
    expect(isChangelogPath("/changelog")).toBe(true);
    expect(isChangelogPath("/changelog/")).toBe(true);
    expect(isChangelogPath("/changelog.html")).toBe(true);
    expect(isChangelogPath("/changelog?x=1#v0-18-1")).toBe(true);
  });

  it("is no other address: no other language, no longer name", () => {
    expect(isChangelogPath("/es/changelog")).toBe(false);
    expect(isChangelogPath("/de/changelog")).toBe(false);
    expect(isChangelogPath("/changelogs")).toBe(false);
    expect(isChangelogPath("/")).toBe(false);
  });
});

describe("the changelog in the search metadata", () => {
  it("has English and x-default as its only alternates, both its own address", () => {
    expect(changelogAlternates()).toEqual([
      { hreflang: "en", href: `https://agioah.com${CHANGELOG_PATH}` },
      { hreflang: "x-default", href: `https://agioah.com${CHANGELOG_PATH}` },
    ]);
  });

  it("has one sitemap entry, with those two alternates and no other language", () => {
    const xml = sitemapXml();
    const entries = [...xml.matchAll(/<url>([\s\S]*?)<\/url>/g)].filter((m) =>
      m[1]?.includes("<loc>https://agioah.com/changelog</loc>"),
    );
    expect(entries).toHaveLength(1);
    const body = entries[0]?.[1] ?? "";
    expect([...body.matchAll(/hreflang="([^"]+)"/g)].map((m) => m[1])).toEqual(["en", "x-default"]);
    expect(body).not.toMatch(/\/es\/changelog|\/de\/changelog/);
  });
});
