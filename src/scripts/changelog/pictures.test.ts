import { describe, it, expect } from "vitest";
import { CHANGELOG_LIMITS } from "../../config/changelog";
import { isMediaVersion, validatePictureFile } from "./pictures";

const shot = (src = "window-after.webp") => ({ src, width: 800, height: 600 });
const changed = {
  id: "window",
  title: "Window",
  area: "Interface",
  text: "The window is new.",
  status: "changed",
  before: shot("window-before.webp"),
  after: shot(),
};
const newCard = { id: "tab", title: "Tab", area: "Auction", text: "A new tab.", status: "new", after: shot("tab.webp") };
const hidden = { id: "later", title: "Later", area: "Auction", text: "Not yet.", status: "changed", hidden: true };
const file = (changes: unknown[] = [changed], extra: Record<string, unknown> = {}) => ({
  version: "0.18.1",
  previous: "0.18.0",
  changes,
  ...extra,
});

describe("validatePictureFile", () => {
  it("accepts a file with a changed card, a new card and a hidden card with no pictures", () => {
    expect(validatePictureFile(file([changed, newCard, hidden]), "0.18.1")).toEqual([]);
  });

  it("accepts a first version with no previous version and a revision token", () => {
    expect(validatePictureFile(file([changed], { previous: null, rev: "r1.2_3-4" }), "0.18.1")).toEqual([]);
  });

  it("refuses something that is not an object, and a file for another version", () => {
    expect(validatePictureFile(null, "0.18.1")).not.toEqual([]);
    expect(validatePictureFile("text", "0.18.1")).not.toEqual([]);
    expect(validatePictureFile(file([changed], { version: "0.18.0" }), "0.18.1")).not.toEqual([]);
  });

  it("refuses a changes list that is missing, too long or not a list", () => {
    expect(validatePictureFile({ version: "0.18.1" }, "0.18.1")).not.toEqual([]);
    const many = Array.from({ length: CHANGELOG_LIMITS.cardsPerVersion + 1 }, (_, i) => ({ ...hidden, id: `card-${i}` }));
    expect(validatePictureFile(file(many), "0.18.1")).toEqual([`0.18.1: more than ${CHANGELOG_LIMITS.cardsPerVersion} cards`]);
  });

  it("refuses a card with an unknown status, or a hidden flag that is not a boolean", () => {
    expect(validatePictureFile(file([{ ...changed, status: "removed" }]), "0.18.1").join()).toMatch(/status must be/);
    expect(validatePictureFile(file([{ ...changed, hidden: "yes" }]), "0.18.1").join()).toMatch(/hidden must be/);
  });

  it("needs the before picture on a changed card and refuses one on a new card", () => {
    const { before: _before, ...noBefore } = changed;
    expect(validatePictureFile(file([noBefore]), "0.18.1").join()).toMatch(/changed card needs before/);
    expect(validatePictureFile(file([{ ...newCard, before: shot("x.webp") }]), "0.18.1").join()).toMatch(/new card has no before/);
  });

  it.each(["../window.webp", "a/window.webp", "Window.webp", "window.png", "window.webp.exe", ""])(
    "refuses the picture file name %j",
    (src) => {
      expect(validatePictureFile(file([{ ...changed, after: shot(src) }]), "0.18.1")).not.toEqual([]);
    },
  );

  it.each([0, 1.5, -3, CHANGELOG_LIMITS.pictureSide + 1, "800"])("refuses the picture size %j", (width) => {
    expect(validatePictureFile(file([{ ...changed, after: { src: "a.webp", width, height: 600 } }]), "0.18.1")).not.toEqual([]);
  });

  it.each(["Window", "window name", "window_name", "-window", ""])("refuses the id %j", (id) => {
    expect(validatePictureFile(file([{ ...changed, id }]), "0.18.1")).not.toEqual([]);
  });

  it("refuses a repeated id", () => {
    expect(validatePictureFile(file([changed, { ...changed }]), "0.18.1").join()).toMatch(/used twice/);
  });

  it("refuses text that is empty, too long, or has control characters", () => {
    expect(validatePictureFile(file([{ ...changed, title: "   " }]), "0.18.1").join()).toMatch(/title/);
    expect(validatePictureFile(file([{ ...changed, text: "x".repeat(CHANGELOG_LIMITS.cardText + 1) }]), "0.18.1").join()).toMatch(/text/);
    expect(validatePictureFile(file([{ ...changed, area: "Inter\u0007face" }]), "0.18.1").join()).toMatch(/area/);
  });

  it("refuses a focus frame outside the picture or with no size", () => {
    expect(validatePictureFile(file([{ ...changed, focus: { x: 0.9, y: 0, w: 0.2, h: 0.2 } }]), "0.18.1").join()).toMatch(/outside/);
    expect(validatePictureFile(file([{ ...changed, focus: { x: 0, y: 0, w: 0, h: 0.2 } }]), "0.18.1").join()).toMatch(/no width/);
    expect(validatePictureFile(file([{ ...changed, focus: { x: 0.1, y: 0.1, w: 0.2, h: 0.2 } }]), "0.18.1")).toEqual([]);
  });

  it("refuses a revision with unsafe characters or too long", () => {
    expect(validatePictureFile(file([changed], { rev: "../x" }), "0.18.1").join()).toMatch(/rev must/);
    expect(validatePictureFile(file([changed], { rev: "x".repeat(CHANGELOG_LIMITS.rev + 1) }), "0.18.1").join()).toMatch(/rev must/);
  });

  it("refuses cards for a version whose folder cannot exist, such as a beta", () => {
    expect(validatePictureFile(file([changed]), "0.18.0-beta1").join()).toMatch(/only versions such as 0.18.2/);
  });

  it("still checks the after picture of a hidden card that has one", () => {
    expect(validatePictureFile(file([{ ...hidden, after: shot("../x.webp") }]), "0.18.1")).not.toEqual([]);
  });
});

describe("isMediaVersion", () => {
  it("accepts a version with three numbers only", () => {
    expect(isMediaVersion("0.18.2")).toBe(true);
    expect(isMediaVersion("0.18.0-beta1")).toBe(false);
    expect(isMediaVersion("0.19")).toBe(false);
    expect(isMediaVersion(19)).toBe(false);
  });
});
