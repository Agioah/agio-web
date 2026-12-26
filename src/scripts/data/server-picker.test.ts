import { describe, expect, it } from "vitest";
import { renderIn } from "@/scripts/lib/i18n";
import { FACTIONS, TYPES, type HouseOptions } from "./live";
import {
  isServerPickerOpen,
  serverLabel,
  serverPicker,
  setServerPickerOpen,
} from "./server-picker";

const sampleOpt: HouseOptions = {
  regions: ["us", "eu"],
  types: [...TYPES],
  factions: [...FACTIONS],
  region: "us",
  type: "normal",
  faction: "alliance",
  house: {
    key: "us-normal-alliance",
    region: "us",
    type: "normal",
    faction: "alliance",
    file: "us.json",
    hour: 1000,
  },
};

describe("server-picker", () => {
  it("formats compact server labels in Spanish and English", () => {
    expect(serverLabel(null)).toBe("—");
    expect(renderIn("es", () => serverLabel(sampleOpt))).toBe(
      "US · Normal · Alianza",
    );
    expect(renderIn("en", () => serverLabel(sampleOpt))).toBe(
      "US · Normal · Alliance",
    );
  });

  it("renders closed trigger without popover and empty string without options", () => {
    setServerPickerOpen(false);
    expect(isServerPickerOpen()).toBe(false);
    expect(serverPicker(null)).toBe("");
    const html = renderIn("es", () => serverPicker(sampleOpt));
    expect(html).toContain('id="sp-toggle"');
    expect(html).toContain('data-sp-toggle');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain("US · Normal · Alianza");
    expect(html).not.toContain('id="sp-pop"');
  });

  it("renders popover with region, type and faction groups when open", () => {
    setServerPickerOpen(true);
    expect(isServerPickerOpen()).toBe(true);
    const html = renderIn("en", () => serverPicker(sampleOpt));
    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain('id="sp-pop"');
    expect(html).toContain('role="dialog"');
    expect(html).toContain('id="sp-region-us" data-sp-pick="region:us" aria-pressed="true"');
    expect(html).toContain('id="sp-type-normal" data-sp-pick="type:normal" aria-pressed="true"');
    expect(html).toContain(
      'id="sp-faction-alliance" data-sp-pick="faction:alliance" aria-pressed="true"',
    );
    setServerPickerOpen(false);
  });
});
