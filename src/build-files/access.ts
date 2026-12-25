// The rules of the Worker that hands the build files to GitHub: which paths it serves and who may ask. Pure functions, so
// the tests check them without a runtime.

export type Source = "site" | "vault";

const DATA_FILE = /^\/data\/(?:index|(?:items|prices-[a-z_-]+)-[0-9a-f]{10})\.json$/;
const ICON_SHEET = /^\/icons\/sheet-[0-9a-f]{12}\.webp$/;

/** The Worker that owns a path; null for every path that is not a price file or an icon sheet. */
export function sourceOf(path: string): Source | null {
  if (DATA_FILE.test(path)) return "site";
  if (ICON_SHEET.test(path)) return "vault";
  return null;
}

async function digest(text: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
}

/** True when the Authorization header carries the key. The digests are compared whole, so the time tells nothing. */
export async function isAllowed(authorization: string | null, key: string | undefined): Promise<boolean> {
  if (!key || !authorization) return false;
  const [given, wanted] = await Promise.all([digest(authorization), digest(`Bearer ${key}`)]);
  let difference = 0;
  for (let i = 0; i < wanted.length; i += 1) difference |= (given[i] ?? 0) ^ (wanted[i] ?? 0);
  return difference === 0;
}
