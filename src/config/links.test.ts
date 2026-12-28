// External links open in a new tab only with rel="noopener", so the new page cannot reach this one.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { CURSEFORGE_URL, SUPPORT_URL } from "./site";

const SRC = fileURLToPath(new URL("../", import.meta.url));

function filesIn(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return filesIn(path);
    return /\.(astro|ts)$/.test(name) && !name.endsWith(".test.ts") ? [path] : [];
  });
}

describe("external links", () => {
  it("every target=_blank has rel noopener on the same tag", () => {
    const offenders: string[] = [];
    for (const file of filesIn(SRC)) {
      const text = readFileSync(file, "utf8");
      for (const match of text.matchAll(/target=["']_blank["']/g)) {
        const start = text.lastIndexOf("<", match.index ?? 0);
        const end = text.indexOf(">", match.index ?? 0);
        const tag = text.slice(start, end + 1);
        if (!/rel=["'][^"']*noopener/.test(tag)) offenders.push(`${file}: ${tag.slice(0, 120)}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it("keeps the Ko-fi address in one constant and opens it safely from the header", () => {
    expect(SUPPORT_URL).toBe("https://ko-fi.com/agio");
    const literalHits = filesIn(SRC).filter((file) =>
      readFileSync(file, "utf8").includes("ko-fi.com/agio"),
    );
    expect(literalHits).toEqual([join(SRC, "config", "site.ts")]);
    const header = readFileSync(join(SRC, "components", "Header.astro"), "utf8");
    expect(header).toContain("href={SUPPORT_URL}");
    expect(header).toContain('target="_blank"');
    expect(header).toContain('rel="noopener noreferrer"');
  });

  it("keeps the CurseForge address in one constant and opens it safely from the footer and the home page", () => {
    expect(CURSEFORGE_URL).toBe("https://www.curseforge.com/wow/addons/agio");
    const literalHits = filesIn(SRC).filter((file) =>
      readFileSync(file, "utf8").includes("curseforge.com/wow/addons/agio"),
    );
    expect(literalHits).toEqual([join(SRC, "config", "site.ts")]);
    const footer = readFileSync(join(SRC, "components", "Footer.astro"), "utf8");
    expect(footer).toContain("href={CURSEFORGE_URL}");
    const home = readFileSync(join(SRC, "scripts", "home", "page.ts"), "utf8");
    expect(home).toContain('href="${CURSEFORGE_URL}" target="_blank" rel="noopener noreferrer"');
  });
});
