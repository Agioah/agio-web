import { describe, it, expect } from "vitest";
import { CHANGELOG_LIMITS } from "../../config/changelog";
import { COMING_UP_VERSION, comingUpOf, releasesOf, TEXT_VERSION, textProblems } from "./validate";

describe("textProblems", () => {
  it("accepts a text with versions, sections and lists", () => {
    expect(textProblems("# Changelog\n\n## 0.18.1\n\n### Interface\n\n- One.\n- Two.\n\n## 0.18.0-beta1\n\nText.\n")).toEqual([]);
  });

  it("refuses a value that is not a string, and an empty text", () => {
    expect(textProblems(42)).toEqual(["the text is not a string"]);
    expect(textProblems("# Changelog\n")).toEqual(["the text has no version"]);
  });

  it("refuses a text larger than the limit in bytes", () => {
    const big = "## 0.18.1\n\n" + "é".repeat(CHANGELOG_LIMITS.textBytes);
    expect(textProblems(big)).toEqual([`the text is larger than ${CHANGELOG_LIMITS.textBytes} bytes`]);
  });

  it("refuses too many versions", () => {
    const many = Array.from({ length: CHANGELOG_LIMITS.versions + 1 }, (_, i) => `## 0.${i}.0\n\nText.\n`).join("\n");
    expect(textProblems(many)).toEqual([`the text has more than ${CHANGELOG_LIMITS.versions} versions`]);
  });

  it("refuses too many sections in one version", () => {
    const sections = Array.from({ length: CHANGELOG_LIMITS.sectionsPerVersion + 1 }, (_, i) => `### S${i}\n\nText.\n`).join("\n");
    expect(textProblems(`## 0.18.1\n\n${sections}`).join()).toMatch(/more than \d+ sections/);
  });

  it("refuses a list that is too long", () => {
    const items = Array.from({ length: CHANGELOG_LIMITS.itemsPerBlock + 1 }, (_, i) => `- Item ${i}`).join("\n");
    expect(textProblems(`## 0.18.1\n\n${items}\n`).join()).toMatch(/list longer than/);
  });

  it("refuses a line that is too long", () => {
    expect(textProblems(`## 0.18.1\n\n${"x".repeat(CHANGELOG_LIMITS.runChars + 1)}\n`).join()).toMatch(/line longer than/);
  });
});

describe("releasesOf", () => {
  it("keeps the entries that are a version and a real date", () => {
    expect(releasesOf({ "0.18.1": "2026-12-27", "0.18.0-beta1": "2026-12-01" })).toEqual({
      dates: { "0.18.1": "2026-12-27", "0.18.0-beta1": "2026-12-01" },
      problems: [],
    });
  });

  it("leaves out an entry whose key is not a version or whose date is not a calendar date, and names it", () => {
    const result = releasesOf({ "0.18.1": "2026-12-27", "../x": "2026-12-27", "0.18.0": "2026-02-30", "0.17.0": "27/12/2026" });
    expect(result.dates).toEqual({ "0.18.1": "2026-12-27" });
    expect(result.problems).toHaveLength(3);
  });

  it("gives no dates for a file that is not an object, or is a list", () => {
    expect(releasesOf(null).dates).toEqual({});
    expect(releasesOf([1, 2]).dates).toEqual({});
    expect(releasesOf("text").problems).toHaveLength(1);
  });

  it("refuses a file with too many entries", () => {
    const many = Object.fromEntries(Array.from({ length: CHANGELOG_LIMITS.releases + 1 }, (_, i) => [`0.${i}.0`, "2026-12-27"]));
    expect(releasesOf(many).dates).toEqual({});
  });
});

describe("TEXT_VERSION", () => {
  it("matches the versions of the text and nothing with a path or a space", () => {
    expect(TEXT_VERSION.test("0.18.1")).toBe(true);
    expect(TEXT_VERSION.test("0.18.0-beta1")).toBe(true);
    expect(TEXT_VERSION.test("0.18.1/../x")).toBe(false);
    expect(TEXT_VERSION.test("v0.18.1")).toBe(false);
  });
});

describe("COMING_UP_VERSION", () => {
  it("matches digits and dots only", () => {
    expect(COMING_UP_VERSION.test("0.19.0")).toBe(true);
    expect(COMING_UP_VERSION.test("0.19")).toBe(true);
    expect(COMING_UP_VERSION.test("0.19.0-beta1")).toBe(false);
    expect(COMING_UP_VERSION.test("v0.19.0")).toBe(false);
    expect(COMING_UP_VERSION.test("../x")).toBe(false);
    expect(COMING_UP_VERSION.test(".19.0")).toBe(false);
    expect(COMING_UP_VERSION.test("0.19.")).toBe(false);
  });
});

describe("comingUpOf", () => {
  const item = (extra: Record<string, unknown> = {}) => ({
    version: "0.19.0",
    area: "Auction House",
    text: "A planned change.",
    ...extra,
  });

  it("accepts a valid file", () => {
    const data = { schema: 1, items: [item()] };
    expect(comingUpOf(data)).toEqual({ comingUp: data, problems: [] });
  });

  it("refuses a bad shape or wrong schema", () => {
    expect(comingUpOf(null).comingUp).toBeNull();
    expect(comingUpOf([]).comingUp).toBeNull();
    expect(comingUpOf({ schema: 2, items: [item()] }).comingUp).toBeNull();
    expect(comingUpOf({ schema: 1, items: "nope" }).comingUp).toBeNull();
  });

  it("refuses too many items", () => {
    const items = Array.from({ length: CHANGELOG_LIMITS.comingUpItems + 1 }, () => item());
    const result = comingUpOf({ schema: 1, items });
    expect(result.comingUp).toBeNull();
    expect(result.problems).toHaveLength(1);
  });

  it("refuses the entire file when one item is bad or too long", () => {
    expect(comingUpOf({ schema: 1, items: [item(), item({ version: "0.19.0-beta1" })] }).comingUp).toBeNull();
    expect(comingUpOf({ schema: 1, items: [item(), item({ area: "a".repeat(CHANGELOG_LIMITS.comingUpArea + 1) })] }).comingUp).toBeNull();
    expect(comingUpOf({ schema: 1, items: [item(), item({ text: "t".repeat(CHANGELOG_LIMITS.comingUpText + 1) })] }).comingUp).toBeNull();
    expect(comingUpOf({ schema: 1, items: [item(), item({ area: "   " })] }).comingUp).toBeNull();
    expect(comingUpOf({ schema: 1, items: [item(), item({ text: "bad\nline" })] }).comingUp).toBeNull();
  });
});
