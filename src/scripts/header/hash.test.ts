import { describe, expect, it } from "vitest";
import { asksForPanel } from "./hash";

describe("asksForPanel", () => {
  it("asks for the panel with the bare #signin", () => {
    expect(asksForPanel("#signin")).toBe(true);
    expect(asksForPanel("signin")).toBe(true);
  });

  it("leaves the other sign-in hashes to the account page", () => {
    expect(asksForPanel("#signin=ok")).toBe(false);
    expect(asksForPanel("#signin=error&code=cancelled")).toBe(false);
  });

  it("ignores every other hash", () => {
    expect(asksForPanel("")).toBe(false);
    expect(asksForPanel("#")).toBe(false);
    expect(asksForPanel("#signinx")).toBe(false);
    expect(asksForPanel("#lists")).toBe(false);
  });
});
