import { describe, it, expect } from "vitest";
import { defaultActiveId, nextActiveId } from "./index-state";

const UPCOMING = ["upcoming-0-19-0", "upcoming-0-20-0"];
const PUBLISHED = ["v0-18-3", "v0-18-2"];

describe("defaultActiveId", () => {
  it("marks the latest published version when there is no hash", () => {
    expect(defaultActiveId("", UPCOMING, PUBLISHED)).toBe("v0-18-3");
    expect(defaultActiveId("#", UPCOMING, PUBLISHED)).toBe("v0-18-3");
  });

  it("marks the latest published version when the hash is unknown", () => {
    expect(defaultActiveId("#unknown", UPCOMING, PUBLISHED)).toBe("v0-18-3");
  });

  it("marks an upcoming entry when opened with its hash", () => {
    expect(defaultActiveId("#upcoming-0-19-0", UPCOMING, PUBLISHED)).toBe("upcoming-0-19-0");
    expect(defaultActiveId("upcoming-0-20-0", UPCOMING, PUBLISHED)).toBe("upcoming-0-20-0");
  });

  it("marks a published entry when opened with its hash", () => {
    expect(defaultActiveId("#v0-18-2", UPCOMING, PUBLISHED)).toBe("v0-18-2");
  });

  it("returns null when there are no published versions and no matching hash", () => {
    expect(defaultActiveId("", UPCOMING, [])).toBeNull();
    expect(defaultActiveId("#upcoming-0-19-0", UPCOMING, [])).toBe("upcoming-0-19-0");
  });
});

describe("nextActiveId", () => {
  it("keeps a pinned upcoming selection active until the reader scrolls on", () => {
    expect(nextActiveId("upcoming-0-19-0", ["v0-18-3"], true, UPCOMING)).toBe("upcoming-0-19-0");
  });

  it("moves to the intersecting published version after scrolling", () => {
    expect(nextActiveId("upcoming-0-19-0", ["v0-18-3"], false, UPCOMING)).toBe("v0-18-3");
    expect(nextActiveId("v0-18-3", ["v0-18-2"], false, UPCOMING)).toBe("v0-18-2");
  });

  it("keeps the current mark when nothing new intersects", () => {
    expect(nextActiveId("upcoming-0-19-0", [], false, UPCOMING)).toBe("upcoming-0-19-0");
    expect(nextActiveId("v0-18-3", [], true, UPCOMING)).toBe("v0-18-3");
  });
});
