// Pure, zero-dependency ZIP writer supporting STORE (method 0) and DEFLATE (method 8 via CompressionStream).
// Suitable for both browser/Web Worker and Node tests.

export interface ZipEntry {
  name: string;
  data: Uint8Array;
  compressed?: Uint8Array;
  method?: 0 | 8;
}

const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let j = 0; j < 8; j++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[i] = c >>> 0;
}

/** Standard IEEE CRC-32 checksum. */
export function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc = CRC_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/** Compresses bytes with raw DEFLATE using native CompressionStream when available, else falls back to STORE. */
export async function compressDeflateRaw(
  data: Uint8Array,
): Promise<{ compressed: Uint8Array; method: 0 | 8 }> {
  if (typeof CompressionStream === "undefined" || data.length === 0) {
    return { compressed: data, method: 0 };
  }
  try {
    const cs = new CompressionStream("deflate-raw");
    const writer = cs.writable.getWriter();
    const reader = cs.readable.getReader();
    const writePromise = writer
      .write(data as Uint8Array<ArrayBuffer>)
      .then(() => writer.close());
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        total += value.byteLength;
      }
    }
    await writePromise;
    if (total >= data.byteLength) {
      return { compressed: data, method: 0 };
    }
    const out = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
      out.set(c, offset);
      offset += c.byteLength;
    }
    return { compressed: out, method: 8 };
  } catch (err) {
    if (err instanceof RangeError) throw err;
    return { compressed: data, method: 0 };
  }
}

const encoder = new TextEncoder();

/** Builds a standard ZIP archive containing the given entries (STORE or pre-compressed DEFLATE). */
export function buildZip(entries: readonly ZipEntry[]): Uint8Array {
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const uncompressed = entry.data;
    const payload = entry.compressed ?? uncompressed;
    const method = entry.method ?? 0;
    const crc = crc32(uncompressed);

    // Local file header (30 bytes + name)
    const local = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true); // signature
    lv.setUint16(4, 20, true); // version needed (2.0)
    lv.setUint16(6, 0x0800, true); // flags: UTF-8 filename
    lv.setUint16(8, method, true); // compression method: 0 STORE or 8 DEFLATE
    lv.setUint16(10, 0, true); // mod time
    lv.setUint16(12, 0x5421, true); // mod date (2022-01-01)
    lv.setUint32(14, crc, true);
    lv.setUint32(18, payload.length, true); // compressed size
    lv.setUint32(22, uncompressed.length, true); // uncompressed size
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true); // extra field length
    local.set(nameBytes, 30);

    localParts.push(local, payload);

    // Central directory header (46 bytes + name)
    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true); // signature
    cv.setUint16(4, 20, true); // version made by
    cv.setUint16(6, 20, true); // version needed
    cv.setUint16(8, 0x0800, true); // flags: UTF-8
    cv.setUint16(10, method, true);
    cv.setUint16(12, 0, true); // mod time
    cv.setUint16(14, 0x5421, true); // mod date
    cv.setUint32(16, crc, true);
    cv.setUint32(20, payload.length, true);
    cv.setUint32(24, uncompressed.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true); // extra length
    cv.setUint16(32, 0, true); // comment length
    cv.setUint16(34, 0, true); // disk start
    cv.setUint16(36, 0, true); // internal attrs
    cv.setUint32(38, 0, true); // external attrs
    cv.setUint32(42, offset, true); // relative offset of local header
    central.set(nameBytes, 46);

    centralParts.push(central);
    offset += local.length + payload.length;
  }

  let centralSize = 0;
  for (const part of centralParts) centralSize += part.length;

  // End of central directory record (22 bytes)
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true); // disk number
  ev.setUint16(6, 0, true); // central dir disk
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true); // comment length

  const totalSize = offset + centralSize + eocd.length;
  const out = new Uint8Array(totalSize);
  let pos = 0;
  for (const part of localParts) {
    out.set(part, pos);
    pos += part.length;
  }
  for (const part of centralParts) {
    out.set(part, pos);
    pos += part.length;
  }
  out.set(eocd, pos);
  return out;
}

/** Compresses each entry with raw DEFLATE when beneficial and builds the ZIP archive. */
export async function buildCompressedZip(
  entries: readonly { name: string; data: Uint8Array }[],
): Promise<Uint8Array> {
  const prepared: ZipEntry[] = [];
  for (const entry of entries) {
    const { compressed, method } = await compressDeflateRaw(entry.data);
    prepared.push({ name: entry.name, data: entry.data, compressed, method });
  }
  return buildZip(prepared);
}
