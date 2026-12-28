import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  LINK_CODE_TTL_MS,
  markLinkCodeExpired,
  markLinkCodeUsed,
  readLinkCodeStatus,
  rememberLinkCode,
} from "./link-memory";

function stubStorage(): Map<string, string> {
  const kept = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => kept.set(k, v),
  });
  return kept;
}

beforeEach(() => {
  stubStorage();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("link-memory", () => {
  it("remembers a code's first-seen timestamp and expires it at 10 minutes", () => {
    const t0 = 1_700_000_000_000;
    expect(rememberLinkCode("ABCD-2345", t0)).toBe("pending");
    expect(rememberLinkCode("abcd-2345", t0 + LINK_CODE_TTL_MS - 1)).toBe("pending");
    expect(readLinkCodeStatus("ABCD-2345", t0 + LINK_CODE_TTL_MS - 1)).toBe("pending");
    expect(rememberLinkCode("ABCD-2345", t0 + LINK_CODE_TTL_MS)).toBe("expired");
    expect(readLinkCodeStatus("ABCD-2345", t0 + LINK_CODE_TTL_MS)).toBe("expired");
  });

  it("remembers a used code even after the 10-minute window passes", () => {
    const t0 = 1_700_000_000_000;
    expect(rememberLinkCode("ABCD-2345", t0)).toBe("pending");
    markLinkCodeUsed("abcd-2345", t0 + 1_000);
    expect(rememberLinkCode("ABCD-2345", t0 + 2_000)).toBe("used");
    expect(rememberLinkCode("ABCD-2345", t0 + LINK_CODE_TTL_MS * 3)).toBe("used");
  });

  it("marks an unseen or pending code expired without overriding used codes", () => {
    const t0 = 1_700_000_000_000;
    expect(rememberLinkCode("WXYZ-6789", t0)).toBe("pending");
    markLinkCodeExpired("WXYZ-6789", t0 + 5_000);
    expect(rememberLinkCode("WXYZ-6789", t0 + 5_000)).toBe("expired");

    markLinkCodeUsed("USED-1111", t0);
    markLinkCodeExpired("USED-1111", t0 + 5_000);
    expect(rememberLinkCode("USED-1111", t0 + 5_000)).toBe("used");
  });

  it("caps stored entries to keep localStorage bounded", () => {
    const t0 = 1_700_000_000_000;
    for (let i = 0; i < 60; i++) {
      const code = `A${String(i).padStart(3, "0")}-2345`;
      rememberLinkCode(code, t0 + i * 1000);
    }
    const raw = localStorage.getItem("agio-web.linkCodes");
    expect(raw).not.toBeNull();
    const parsed = JSON.parse(raw!) as Record<string, unknown>;
    expect(Object.keys(parsed).length).toBe(50);
    expect(parsed["A000-2345"]).toBeUndefined();
    expect(parsed["A059-2345"]).toBeDefined();
  });
});
