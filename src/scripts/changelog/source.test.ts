import { describe, expect, it } from "vitest";
import { dateOf, versionOf, withoutUnreleased } from "./source";

describe("versionOf", () => {
  it("drops the v of a release tag", () => {
    expect(versionOf("v0.18.1")).toBe("0.18.1");
    expect(versionOf("0.18.0-beta1")).toBe("0.18.0-beta1");
  });
});

describe("dateOf", () => {
  it("is the UTC day of the publication", () => {
    expect(dateOf("2026-12-27T23:54:35Z")).toBe("2026-12-27");
  });
});

describe("withoutUnreleased", () => {
  it("removes the Unreleased section and keeps the released ones in order", () => {
    const text = withoutUnreleased(
      "# Changelog\n\nIntro.\n\n## Unreleased\n\n### Fixed\n\n- Not yet.\n\n## 0.2.0\n\n### New\n\n- Yes.\n\n## 0.1.0\n\n- Old.\n",
    );
    expect(text).not.toMatch(/Unreleased|Not yet/);
    expect(text.indexOf("## 0.2.0")).toBeLessThan(text.indexOf("## 0.1.0"));
    expect(text.endsWith("- Old.\n")).toBe(true);
  });

  it("accepts the bracketed heading of Keep a Changelog, in any case", () => {
    const text = withoutUnreleased("## [unreleased]\n\n- Draft.\n\n## 1.0.0\n\n- Done.\n");
    expect(text).toBe("## 1.0.0\n\n- Done.\n");
  });

  it("keeps the sections of other levels and collapses blank lines", () => {
    const text = withoutUnreleased("## 1.0.0\n\n\n\n### A\n\n- x\n");
    expect(text).toBe("## 1.0.0\n\n### A\n\n- x\n");
  });

  it("refuses a file with no version section", () => {
    expect(() => withoutUnreleased("# Changelog\n\n## Unreleased\n\n- Only this.\n")).toThrow(
      "no version section",
    );
  });
});
