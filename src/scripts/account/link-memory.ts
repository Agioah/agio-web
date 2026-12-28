// Client-side memory for Agio Sync link codes (?link=XXXX-XXXX).
// Keeps each code's first-seen timestamp and whether it was already used so a browser refresh or Back navigation
// either hides an already-used code (showing just the account) or flags one >= 10 minutes old as expired.
import { store } from "@/scripts/lib/store";
import { isLinkCode } from "@/scripts/vault/shape";

const STORE_KEY = "linkCodes";
const MAX_ENTRIES = 50;
export const LINK_CODE_TTL_MS = 10 * 60_000;

export type LinkCodeMemoryStatus = "pending" | "used" | "expired";

interface LinkCodeEntry {
  seenAt: number;
  used: boolean;
}

type LinkCodeMap = Record<string, LinkCodeEntry>;

function normalize(code: string): string {
  return code.trim().toUpperCase();
}

function readMap(): LinkCodeMap {
  const raw = store.get<unknown>(STORE_KEY, {});
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return {};
  const out: LinkCodeMap = {};
  for (const [k, v] of Object.entries(raw)) {
    if (!isLinkCode(k) || typeof v !== "object" || v === null) continue;
    const rec = v as Record<string, unknown>;
    if (typeof rec.seenAt !== "number" || !Number.isFinite(rec.seenAt)) continue;
    if (typeof rec.used !== "boolean") continue;
    out[normalize(k)] = { seenAt: rec.seenAt, used: rec.used };
  }
  return out;
}

function writeMap(map: LinkCodeMap): void {
  const entries = Object.entries(map);
  if (entries.length > MAX_ENTRIES) {
    entries.sort((a, b) => b[1].seenAt - a[1].seenAt);
    const trimmed = Object.fromEntries(entries.slice(0, MAX_ENTRIES));
    store.set(STORE_KEY, trimmed);
    return;
  }
  store.set(STORE_KEY, map);
}

function statusOf(entry: LinkCodeEntry, now: number): LinkCodeMemoryStatus {
  if (entry.used) return "used";
  if (now - entry.seenAt >= LINK_CODE_TTL_MS) return "expired";
  return "pending";
}

/**
 * Records a link code if never seen before (preserving its first-seen timestamp) and returns its current status.
 */
export function rememberLinkCode(
  code: string,
  now = Date.now(),
): LinkCodeMemoryStatus {
  const key = normalize(code);
  if (!isLinkCode(key)) return "expired";
  const map = readMap();
  const existing = map[key];
  if (existing) return statusOf(existing, now);
  map[key] = { seenAt: now, used: false };
  writeMap(map);
  return "pending";
}

/** Returns the remembered status of a link code without creating a new entry. */
export function readLinkCodeStatus(
  code: string,
  now = Date.now(),
): LinkCodeMemoryStatus {
  const key = normalize(code);
  if (!isLinkCode(key)) return "expired";
  const existing = readMap()[key];
  return existing ? statusOf(existing, now) : "pending";
}

/** Marks a link code as used after a successful link confirmation. */
export function markLinkCodeUsed(code: string, now = Date.now()): void {
  const key = normalize(code);
  if (!isLinkCode(key)) return;
  const map = readMap();
  const existing = map[key];
  map[key] = { seenAt: existing?.seenAt ?? now, used: true };
  writeMap(map);
}

/** Marks a link code as expired when the Vault reports it expired earlier than local time. */
export function markLinkCodeExpired(code: string, now = Date.now()): void {
  const key = normalize(code);
  if (!isLinkCode(key)) return;
  const map = readMap();
  const existing = map[key];
  if (existing?.used) return;
  const expiredAt = now - LINK_CODE_TTL_MS;
  map[key] = {
    seenAt: existing ? Math.min(existing.seenAt, expiredAt) : expiredAt,
    used: false,
  };
  writeMap(map);
}
