// The security headers of the site (public/_headers): every page has the strict policy, and no page script may run inline.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const FILE = new URL("../../public/_headers", import.meta.url);

interface Rule {
  address: string;
  headers: Map<string, string>;
}

/** The rules of the file: an address line, then its indented headers ("! Name" removes one). Comments are skipped. */
function rulesOf(text: string): Rule[] {
  const rules: Rule[] = [];
  let current: Rule | null = null;
  for (const line of text.split("\n")) {
    if (line.trim() === "" || line.startsWith("#")) continue;
    if (!/^\s/.test(line)) {
      current = { address: line.trim(), headers: new Map() };
      rules.push(current);
      continue;
    }
    if (!current) throw new Error(`a header before any address: ${line}`);
    const colon = line.indexOf(":");
    const name = (colon < 0 ? line.trim().replace(/^!\s*/, "") : line.slice(0, colon).trim());
    const value = colon < 0 ? "" : line.slice(colon + 1).trim();
    current.headers.set(name, line.trim().startsWith("!") ? "" : value);
  }
  return rules;
}

const rules = rulesOf(readFileSync(FILE, "utf8"));
const policies = rules.filter((r) => r.headers.get("Content-Security-Policy"));

describe("public/_headers", () => {
  it("has the strict policy on every address", () => {
    const all = rules.find((r) => r.address === "/*");
    expect(all, "a rule for every address").toBeDefined();
    const headers = all?.headers ?? new Map<string, string>();
    expect(headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(headers.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(headers.get("X-Frame-Options")).toBe("DENY");
    expect(headers.get("Strict-Transport-Security")).toMatch(/^max-age=\d{7,}$/);
    expect(headers.get("Permissions-Policy")).toMatch(/camera=\(\)/);
    expect(headers.get("Content-Security-Policy")).toBeTruthy();
  });

  it("never allows inline scripts or styles, and no frame or object", () => {
    expect(policies.length).toBeGreaterThan(0);
    for (const rule of policies) {
      const csp = rule.headers.get("Content-Security-Policy") ?? "";
      const directives = Object.fromEntries(
        csp.split(";").map((d) => d.trim().split(/\s+/)).map(([k, ...v]) => [k, v.join(" ")]),
      );
      expect(directives["script-src"], rule.address).toBe("'self'");
      expect(csp, rule.address).not.toMatch(/unsafe-(inline|eval)/);
      expect(directives["frame-ancestors"], rule.address).toBe("'none'");
      expect(directives["object-src"], rule.address).toBe("'none'");
      expect(directives["base-uri"], rule.address).toBe("'none'");
    }
  });

  it("only the report, prices, account pages and the prices worker reach the Vault", () => {
    for (const rule of policies) {
      const csp = rule.headers.get("Content-Security-Policy") ?? "";
      const reachesVault = csp.split(/[\s;]+/).some((source) => source === "https://vault.agioah.com");
      const allowed = /(report|prices|precios|account|cuenta)$/.test(rule.address) || rule.address === "/assets/price-worker-*";
      if (reachesVault) expect(allowed, rule.address).toBe(true);
    }
    const workerDetach = rules.find((r) => r.address === "/assets/price-worker-*" && r.headers.get("Content-Security-Policy") === "");
    const workerPolicy = policies.find((r) => r.address === "/assets/price-worker-*");
    expect(workerDetach, "/assets/price-worker-* removes general CSP").toBeDefined();
    expect(workerPolicy?.headers.get("Content-Security-Policy")).toContain("connect-src 'self' https://vault.agioah.com");
  });
});

describe("the changelog cache", () => {
  const rule = (address: string) => rules.find((r) => r.address === address);

  it("gives the changelog page the no-transform cache of the other pages", () => {
    expect(rule("/changelog")?.headers.get("Cache-Control")).toBe("public, max-age=0, must-revalidate, no-transform");
  });

  it("has no rule for the pictures: the Worker serves them under /changelog/media/ with its own headers", () => {
    expect(rules.some((r) => r.address.startsWith("/changelog/"))).toBe(false);
  });
});
