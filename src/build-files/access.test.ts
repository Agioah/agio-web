import { describe, expect, it } from "vitest";
import { isAllowed, sourceOf } from "./access";

describe("sourceOf", () => {
  it("takes the price files from the website and the icon sheets from the vault", () => {
    expect(sourceOf("/data/index.json")).toBe("site");
    expect(sourceOf("/data/items-af26e4d116.json")).toBe("site");
    expect(sourceOf("/data/prices-eu-roleplay_pvp-horde-a8bcc84e95.json")).toBe("site");
    expect(sourceOf("/icons/sheet-0123456789ab.webp")).toBe("vault");
  });

  it("refuses every other path", () => {
    for (const path of ["/", "/health", "/v1/account", "/data/", "/data/../v1/account", "/icons/x.webp", "/data/index.json/x"])
      expect(sourceOf(path)).toBeNull();
  });
});

describe("isAllowed", () => {
  it("accepts only the whole key", async () => {
    expect(await isAllowed("Bearer secret", "secret")).toBe(true);
    for (const header of [null, "", "secret", "Bearer secre", "Bearer secrets", "bearer secret"])
      expect(await isAllowed(header, "secret")).toBe(false);
  });

  it("refuses everybody while no key is set", async () => {
    expect(await isAllowed("Bearer ", "")).toBe(false);
    expect(await isAllowed("Bearer undefined", undefined)).toBe(false);
  });
});
