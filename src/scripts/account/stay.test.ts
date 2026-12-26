import { describe, expect, it } from "vitest";
import { stayOnAccountPage, type StayReasons } from "./stay";

const none: StayReasons = {
  linkCode: "",
  signInError: false,
  accountDeleted: false,
  popovers: true,
};

describe("stayOnAccountPage", () => {
  it("leaves a signed-out visitor with no reason to stay", () => {
    expect(stayOnAccountPage(none)).toBe(false);
  });

  it("stays with a link code from Agio Sync", () => {
    expect(stayOnAccountPage({ ...none, linkCode: "ABCD-2345" })).toBe(true);
  });

  it("stays with a sign-in error", () => {
    expect(stayOnAccountPage({ ...none, signInError: true })).toBe(true);
  });

  it("stays right after the account was deleted", () => {
    expect(stayOnAccountPage({ ...none, accountDeleted: true })).toBe(true);
  });

  it("stays in a browser without popovers, where this page is the sign in", () => {
    expect(stayOnAccountPage({ ...none, popovers: false })).toBe(true);
  });
});
