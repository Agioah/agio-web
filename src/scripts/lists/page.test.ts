import { afterEach, describe, expect, it } from "vitest";
import { renderIn } from "@/scripts/lib/i18n";
import { live } from "@/scripts/data/live";
import { decodeShare, exportList, shareHash } from "./codec";
import { getPhonePane, ownQty, renderLists, setOwnQty, setPhonePane } from "./page";
import { readyState } from "./ready";

afterEach(() => {
  setPhonePane("lists");
  readyState.sel = null;
  live.state = "loading";
  live.opt = null;
  live.house = null;
});

describe("lists page", () => {
  it("renders a single Agio window with heading, title bar, grouped lists and footer", () => {
    const html = renderIn("es", () => renderLists());
    expect(html).toContain('class="lw-window"');
    expect(html).toContain('class="lw-bar"');
    expect(html).toContain('id="listFind"');
    expect(html).toContain("Mis listas");
    expect(html).toContain("Mazmorra");
    expect(html).toContain("Profesiones y utilidades");
    expect(html).toContain('data-pane="lists"');
    expect(html).not.toContain('style="');
  });

  it("switches phone pane state for list/detail navigation", () => {
    setPhonePane("detail");
    expect(getPhonePane()).toBe("detail");
    const html = renderIn("es", () => renderLists());
    expect(html).toContain('data-pane="detail"');
    setPhonePane("lists");
    expect(getPhonePane()).toBe("lists");
  });

  it("clamps own list quantities per list", () => {
    setOwnQty(13444, 5, "List A");
    expect(ownQty(13444, "List A")).toBe(5);
    expect(ownQty(13444, "List B")).toBe(1);
    setOwnQty(13444, 0, "List A");
    expect(ownQty(13444, "List A")).toBe(1);
    setOwnQty(13444, 99999, "List A");
    expect(ownQty(13444, "List A")).toBe(9999);
    setOwnQty(13444, 1, "List A");
  });

  it("keeps share links compatible with agio-lists v1 codec", () => {
    const sample = {
      name: "Mi raid",
      groups: [{ name: "Frascos", items: [13510, 13511] }],
    };
    const hash = shareHash(sample);
    const decoded = decodeShare(hash);
    expect(decoded).toBe(exportList(sample));
  });

  it("renders error/no-price notice cleanly with a single Retry button when price loading fails", () => {
    live.state = "error";
    const html = renderIn("en", () => renderLists());
    expect(html).toContain("No prices for this server.");
    expect(html.match(/data-do="retry"/g)?.length).toBe(1);
  });
});
