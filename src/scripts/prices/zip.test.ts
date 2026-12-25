import { inflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { buildCompressedZip, buildZip, crc32 } from "./zip";

describe("crc32", () => {
  it("matches the standard IEEE check value for 123456789", () => {
    const bytes = new TextEncoder().encode("123456789");
    expect(crc32(bytes)).toBe(0xcbf43926);
  });
});

describe("buildZip", () => {
  it("writes valid local headers, central directory, and EOCD for STORE entries", () => {
    const encoder = new TextEncoder();
    const entries = [
      {
        name: "Agio_WebPrices/Agio_WebPrices.toc",
        data: encoder.encode("## Interface: 16001\n"),
      },
      {
        name: "Agio_WebPrices/us-normal-horde.lua",
        data: encoder.encode("-- sample\n"),
      },
    ];
    const zip = buildZip(entries);
    const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);

    expect(view.getUint32(0, true)).toBe(0x04034b50);
    const eocdOffset = zip.length - 22;
    expect(view.getUint32(eocdOffset, true)).toBe(0x06054b50);
    expect(view.getUint16(eocdOffset + 8, true)).toBe(2);
    expect(view.getUint16(eocdOffset + 10, true)).toBe(2);

    expect(view.getUint32(14, true)).toBe(crc32(entries[0].data));
    expect(view.getUint32(18, true)).toBe(entries[0].data.length);
    expect(view.getUint32(22, true)).toBe(entries[0].data.length);
  });

  it("compresses repetitive Lua payloads with DEFLATE and round-trips cleanly", async () => {
    const encoder = new TextEncoder();
    const text = Array.from(
      { length: 200 },
      (_, i) => `    [${i + 1}] = "12345,13000,12800,1.5,12,20807,12500,499381",\n`,
    ).join("");
    const raw = encoder.encode(text);
    const zip = await buildCompressedZip([
      { name: "Agio_WebPrices/us-normal-horde.lua", data: raw },
    ]);
    const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
    expect(view.getUint32(0, true)).toBe(0x04034b50);
    const method = view.getUint16(8, true);
    const compSize = view.getUint32(18, true);
    const uncompSize = view.getUint32(22, true);
    const nameLen = view.getUint16(26, true);
    expect(method).toBe(8);
    expect(uncompSize).toBe(raw.length);
    expect(compSize).toBeLessThan(raw.length / 2);

    const payload = zip.subarray(30 + nameLen, 30 + nameLen + compSize);
    const restored = inflateRawSync(payload);
    expect(new TextDecoder().decode(restored)).toBe(text);
  });
});
