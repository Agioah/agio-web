// Where a build downloads the price files and the icon sheets from. On GitHub, the Worker of src/build-files/, named by
// AGIO_FILES_URL and opened by AGIO_FILES_KEY; anywhere else, the public addresses.
const URL_BASE = (process.env.AGIO_FILES_URL ?? "").replace(/\/+$/, "");
const KEY = process.env.AGIO_FILES_KEY ?? "";
if (Boolean(URL_BASE) !== Boolean(KEY)) throw new Error("Set both AGIO_FILES_URL and AGIO_FILES_KEY, or none");

/** Fetches one file: `publicBase` is its public address up to the path, `path` starts with a slash. */
export function fetchBuildFile(publicBase, path, timeoutMs) {
  return fetch((URL_BASE || publicBase) + path, {
    headers: KEY ? { Authorization: `Bearer ${KEY}` } : {},
    signal: AbortSignal.timeout(timeoutMs),
  });
}

/** What a refused download says: the status, and whether Cloudflare's bot protection answered instead of the site. */
export function refusal(res) {
  const mitigated = res.headers.get("cf-mitigated");
  return `status ${res.status}${mitigated ? ` (Cloudflare protection: ${mitigated})` : ""}`;
}
