// Pure Lua and TOC writer for Agio_WebPrices.
// Produces the exact packed row and daily history formats expected by the Agio addon, matching agio-sync writer.rs,
// history_bundle.rs, and api.rs.

export const TOC_INTERFACE = 16001;
export const SCHEMA_NAME = "agio.web_prices";
export const SCHEMA_VERSION = 1;
export const PRICEBOOK_SCHEMA = "agio_vault.pricebook";
export const HISTORY_BUNDLE_SCHEMA = "agio_vault.pricebook_history_bundle";
export const HISTORY_BUNDLE_SCHEMA_VERSION = 1;
export const MAX_DAILY_DAYS = 30;

export const REGIONS = ["us", "eu", "kr", "tw"] as const;
export const RULESETS = ["normal", "pvp", "roleplay", "roleplay_pvp"] as const;
export const FACTIONS = ["alliance", "horde", "neutral"] as const;

export type Region = (typeof REGIONS)[number];
export type Ruleset = (typeof RULESETS)[number];
export type Faction = (typeof FACTIONS)[number];

/** Real PricebookOut shape from agio-sync core/src/api.rs and agio-vault export/pricebook.go. */
export interface PricebookSeriesOut {
  region: string;
  ruleset: string;
  faction: string;
  external_key: string;
  label: string | null;
}

export interface PricebookItemsOut {
  columns: string[];
  data: Record<string, (number | null)[]>;
}

export interface PricebookJson {
  schema: string;
  schema_version: number;
  series: PricebookSeriesOut;
  as_of_date: string | null;
  no_value: number;
  items: PricebookItemsOut;
}

/** Real HistoryOut and HistoryBundle shapes from agio-sync core/src/api.rs and core/src/history_bundle.rs. */
export interface HistorySeriesOut {
  region: string;
  ruleset: string;
  faction: string;
  external_key: string;
}

export interface HistoryOut {
  schema: string;
  schema_version: number;
  series: HistorySeriesOut;
  as_of_date: string | null;
  points: Record<string, string>;
  missing: number[];
}

export interface HistoryBundleJson {
  schema: string;
  schema_version: number;
  built_utc_day: string;
  history: HistoryOut;
}

export interface WebPricesInput {
  region: Region;
  ruleset: Ruleset;
  faction: Faction;
  asOfHour: number;
  columns: readonly string[];
  items: Readonly<Record<string, readonly (number | null | undefined)[]>>;
  history?: Readonly<Record<string, string>>;
}

const NUMERIC_KEY_RE = /^\d+$/;
const VARIANT_KEY_RE = /^\d+:-?\d+$/;

function isRegion(v: string): v is Region {
  return (REGIONS as readonly string[]).includes(v);
}

function isRuleset(v: string): v is Ruleset {
  return (RULESETS as readonly string[]).includes(v);
}

function isFaction(v: string): v is Faction {
  return (FACTIONS as readonly string[]).includes(v);
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Validates a parsed PricebookOut JSON object. */
export function parsePricebook(raw: unknown): PricebookJson {
  if (!isRecord(raw)) throw new Error("Invalid pricebook: expected object");
  if (raw.schema !== PRICEBOOK_SCHEMA) {
    throw new Error(`Unexpected pricebook schema: ${String(raw.schema)}`);
  }
  if (!isRecord(raw.items) || !Array.isArray(raw.items.columns) || !isRecord(raw.items.data)) {
    throw new Error("Invalid pricebook: missing items.columns or items.data");
  }
  return raw as unknown as PricebookJson;
}

function unescapeLuaQuoted(raw: string): string {
  let out = "";
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch !== "\\") {
      out += ch;
      continue;
    }
    const next = raw[++i];
    if (next === undefined) break;
    if (next === "n") out += "\n";
    else if (next === "r") out += "\r";
    else if (next === "t") out += "\t";
    else if (next === "\\" || next === '"' || next === "'") out += next;
    else if (next >= "0" && next <= "9") {
      let digits = next;
      while (
        digits.length < 3 &&
        i + 1 < raw.length &&
        raw[i + 1] >= "0" &&
        raw[i + 1] <= "9"
      ) {
        digits += raw[++i];
      }
      out += String.fromCharCode(Number(digits));
    } else {
      out += next;
    }
  }
  return out;
}

function parsePackedRow(raw: string): (number | null)[] {
  if (!raw) return [];
  return raw.split(",").map((part) => {
    const trimmed = part.trim();
    if (!trimmed) return null;
    const n = Number(trimmed);
    return Number.isFinite(n) ? n : null;
  });
}

function extractLuaStringField(text: string, field: string): string | null {
  const re = new RegExp(`(?:^|[,\\s{])${field}\\s*=\\s*(?:"((?:\\\\.|[^"\\\\])*)"|nil)`);
  const match = re.exec(text);
  if (!match) return null;
  return match[1] !== undefined ? unescapeLuaQuoted(match[1]) : null;
}

/**
 * Strictly parses a deterministic agio-sync pricebook Lua export (`local book = { ... }`)
 * into a PricebookJson without evaluating Lua code.
 */
export function parsePricebookLua(text: string): PricebookJson {
  const schema = extractLuaStringField(text, "schema");
  if (schema !== PRICEBOOK_SCHEMA) {
    throw new Error(`Unexpected pricebook schema: ${String(schema)}`);
  }

  const versionMatch = /(?:^|[,\s{])schema_version\s*=\s*(\d+)/.exec(text);
  const schemaVersion = versionMatch ? Number(versionMatch[1]) : 1;
  const asOfDate = extractLuaStringField(text, "as_of_date");
  const noValueMatch = /(?:^|[,\s{])no_value\s*=\s*(-?\d+(?:\.\d+)?)/.exec(text);
  const noValue = noValueMatch ? Number(noValueMatch[1]) : 0;

  const seriesBlockMatch = /series\s*=\s*\{([^}]*)\}/.exec(text);
  const seriesText = seriesBlockMatch ? seriesBlockMatch[1] : "";
  const series: PricebookSeriesOut = {
    region: extractLuaStringField(seriesText, "region") ?? "",
    ruleset: extractLuaStringField(seriesText, "ruleset") ?? "",
    faction: extractLuaStringField(seriesText, "faction") ?? "",
    external_key: extractLuaStringField(seriesText, "external_key") ?? "",
    label: extractLuaStringField(seriesText, "label"),
  };

  const columnsMatch = /columns\s*=\s*\{([^}]*)\}/.exec(text);
  if (!columnsMatch) {
    throw new Error("Invalid pricebook Lua: missing items.columns");
  }
  const columns: string[] = [];
  const colRe = /"((?:\\.|[^"\\])*)"/g;
  let colMatch: RegExpExecArray | null;
  while ((colMatch = colRe.exec(columnsMatch[1])) !== null) {
    columns.push(unescapeLuaQuoted(colMatch[1]));
  }
  if (columns.length === 0) {
    throw new Error("Invalid pricebook Lua: empty items.columns");
  }

  const dataHeaderMatch = /\bdata\s*=\s*\{/.exec(text);
  if (!dataHeaderMatch) {
    throw new Error("Invalid pricebook Lua: missing items.data");
  }
  const dataStart = dataHeaderMatch.index + dataHeaderMatch[0].length;
  const dataEnd = text.indexOf("}", dataStart);
  if (dataEnd === -1) {
    throw new Error("Invalid pricebook Lua: unterminated items.data");
  }
  const dataText = text.slice(dataStart, dataEnd);
  const data: Record<string, (number | null)[]> = {};
  const rowRe = /\[\s*(?:(\d+)|"((?:\\.|[^"\\])*)")\s*\]\s*=\s*"((?:\\.|[^"\\])*)"/g;
  let rowMatch: RegExpExecArray | null;
  while ((rowMatch = rowRe.exec(dataText)) !== null) {
    const key =
      rowMatch[1] !== undefined
        ? rowMatch[1]
        : unescapeLuaQuoted(rowMatch[2] ?? "");
    if (!NUMERIC_KEY_RE.test(key) && !VARIANT_KEY_RE.test(key)) continue;
    data[key] = parsePackedRow(unescapeLuaQuoted(rowMatch[3] ?? ""));
  }

  return {
    schema,
    schema_version: schemaVersion,
    series,
    as_of_date: asOfDate,
    no_value: noValue,
    items: { columns, data },
  };
}

/** Validates a parsed HistoryBundle JSON object (agio-sync core/src/history_bundle.rs). */
export function parseHistoryBundle(raw: unknown): HistoryBundleJson {
  if (!isRecord(raw)) throw new Error("Invalid history bundle: expected object");
  if (raw.schema !== HISTORY_BUNDLE_SCHEMA) {
    throw new Error(`Unexpected history bundle schema: ${String(raw.schema)}`);
  }
  if (raw.schema_version !== HISTORY_BUNDLE_SCHEMA_VERSION) {
    throw new Error(
      `Unsupported history bundle schema_version: ${String(raw.schema_version)}`,
    );
  }
  if (!isRecord(raw.history) || !isRecord(raw.history.points)) {
    throw new Error("Invalid history bundle: missing history.points");
  }
  return raw as unknown as HistoryBundleJson;
}

/**
 * Computes as_of_hour (unix hours, UTC) from a PricebookOut:
 * uses the newest positive value of the `asOfHour` column across all rows;
 * falls back to `as_of_date` (midnight UTC) only when no positive `asOfHour` exists.
 */
export function newestAsOfHour(book: PricebookJson): number {
  const columns = book.items?.columns;
  const data = book.items?.data;
  if (Array.isArray(columns) && data) {
    const colIdx = columns.indexOf("asOfHour");
    if (colIdx >= 0) {
      let newest = 0;
      for (const row of Object.values(data)) {
        if (!Array.isArray(row)) continue;
        const val = row[colIdx];
        if (typeof val === "number" && Number.isFinite(val) && val > newest) {
          newest = val;
        }
      }
      if (newest > 0) return Math.floor(newest);
    }
  }
  if (typeof book.as_of_date === "string" && book.as_of_date) {
    const ms = Date.parse(`${book.as_of_date}T00:00:00Z`);
    if (Number.isFinite(ms)) return Math.floor(ms / 3_600_000);
  }
  return 0;
}

const utf8Encoder = new TextEncoder();

/** Escapes a string as a double-quoted Lua 5.1 string literal, matching agio-sync writer.rs. */
export function luaString(raw: string): string {
  let out = '"';
  for (const ch of raw) {
    const cp = ch.codePointAt(0)!;
    if (ch === "\\") out += "\\\\";
    else if (ch === '"') out += '\\"';
    else if (ch === "\n") out += "\\n";
    else if (ch === "\r") out += "\\r";
    else if (ch === "\t") out += "\\t";
    else if (cp < 0x20 || cp === 0x7f) {
      out += `\\${String(cp).padStart(3, "0")}`;
    } else if (cp >= 0x80 && cp <= 0x9f) {
      const bytes = utf8Encoder.encode(ch);
      for (const byte of bytes) out += `\\${String(byte).padStart(3, "0")}`;
    } else {
      out += ch;
    }
  }
  out += '"';
  return out;
}

/** The fixed list of all house Lua filenames, in deterministic order. */
export function houseFilenames(): string[] {
  const files: string[] = [];
  for (const region of REGIONS) {
    for (const ruleset of RULESETS) {
      for (const faction of FACTIONS) {
        files.push(`${region}-${ruleset}-${faction}.lua`);
      }
    }
  }
  return files;
}

/** Renders Agio_WebPrices.toc with the fixed list of all possible house files. */
export function renderToc(): string {
  const lines = [
    `## Interface: ${TOC_INTERFACE}`,
    "## Title: Agio Web Prices",
    "## Dependencies: Agio",
    "",
    ...houseFilenames(),
  ];
  return `${lines.join("\n")}\n`;
}

function parseFiniteNumber(text: string): number | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}

function formatNumber(n: number): string {
  if (!Number.isFinite(n)) return "";
  return String(n);
}

/**
 * Reduces a packed history string (`<hourly>|<daily>`) for web downloads:
 * - drops all hourly points (output starts with `|`)
 * - drops malformed points
 * - keeps at most MAX_DAILY_DAYS (30) days, one point per day (newest key wins on duplicate day)
 * - returns "" if no valid daily points remain
 */
export function reduceDailyHistory(
  packed: string,
  maxDays = MAX_DAILY_DAYS,
): string {
  const sep = packed.indexOf("|");
  if (sep === -1) return "";
  const dailyPart = packed.slice(sep + 1);
  if (!dailyPart) return "";

  const byDay = new Map<number, { key: number; text: string }>();
  for (const rawPoint of dailyPart.split(";")) {
    if (!rawPoint) continue;
    const fields = rawPoint.split(",");
    if (fields.length !== 4) continue;
    const [keyStr, lowStr, typStr, listStr] = fields;
    const key = parseFiniteNumber(keyStr);
    if (key === null) continue;
    const low = parseFiniteNumber(lowStr);
    const typ = parseFiniteNumber(typStr);
    const list = parseFiniteNumber(listStr);
    const hasLow = low !== null && low > 0;
    const hasTyp = typ !== null && typ > 0;
    const hasList = list !== null && list >= 0;
    if (!hasLow && !hasTyp && !hasList) continue;

    const clean = [
      formatNumber(key),
      hasLow ? formatNumber(low) : "",
      hasTyp ? formatNumber(typ) : "",
      hasList ? formatNumber(list) : "",
    ].join(",");

    const dayKey = Math.floor(key);
    const prev = byDay.get(dayKey);
    if (!prev || key >= prev.key) {
      byDay.set(dayKey, { key, text: clean });
    }
  }

  if (byDay.size === 0) return "";
  const sorted = [...byDay.entries()]
    .sort((a, b) => a[0] - b[0])
    .slice(-Math.max(1, maxDays));
  return `|${sorted.map(([, v]) => v.text).join(";")}`;
}

function compareItemKeys(a: string, b: string): number {
  const na = NUMERIC_KEY_RE.test(a) ? Number(a) : null;
  const nb = NUMERIC_KEY_RE.test(b) ? Number(b) : null;
  if (na !== null && nb !== null) return na - nb;
  if (na !== null) return -1;
  if (nb !== null) return 1;
  return a < b ? -1 : a > b ? 1 : 0;
}

function packRow(values: readonly (number | null | undefined)[]): string {
  return values
    .map((v) =>
      typeof v === "number" && Number.isFinite(v) ? String(v) : "",
    )
    .join(",");
}

/** Renders a single house Lua file for Agio_WebPrices. */
export function renderWebPricesLua(input: WebPricesInput): string {
  if (!isRegion(input.region))
    throw new Error(`Invalid region: ${String(input.region)}`);
  if (!isRuleset(input.ruleset))
    throw new Error(`Invalid ruleset: ${String(input.ruleset)}`);
  if (!isFaction(input.faction))
    throw new Error(`Invalid faction: ${String(input.faction)}`);
  const asOfHour =
    typeof input.asOfHour === "number" && Number.isFinite(input.asOfHour)
      ? Math.floor(input.asOfHour)
      : 0;
  const columns = input.columns.filter((c) => typeof c === "string");

  const lines: string[] = [
    "local web = _G.Agio and _G.Agio.WebPrices",
    "if not (web and web.Add) then return end",
    "web.Add({",
    `  schema = ${luaString(SCHEMA_NAME)}, schema_version = ${SCHEMA_VERSION},`,
    `  region = ${luaString(input.region)}, ruleset = ${luaString(input.ruleset)}, faction = ${luaString(input.faction)},`,
    `  as_of_hour = ${asOfHour},`,
    `  columns = { ${columns.map(luaString).join(", ")} }, packed = true,`,
    "  items = {",
  ];

  const itemKeys = Object.keys(input.items).sort(compareItemKeys);
  for (const key of itemKeys) {
    const isNumeric = NUMERIC_KEY_RE.test(key);
    const isVariant = !isNumeric && VARIANT_KEY_RE.test(key);
    if (!isNumeric && !isVariant) continue;
    const row = input.items[key];
    if (!Array.isArray(row)) continue;
    const luaKey = isNumeric ? String(Number(key)) : luaString(key);
    lines.push(`    [${luaKey}] = ${luaString(packRow(row))},`);
  }
  lines.push("  },");
  lines.push("  history = {");

  if (input.history) {
    const histKeys = Object.keys(input.history).sort(compareItemKeys);
    for (const key of histKeys) {
      if (!NUMERIC_KEY_RE.test(key)) continue;
      const raw = input.history[key];
      if (typeof raw !== "string") continue;
      const reduced = reduceDailyHistory(raw);
      if (!reduced) continue;
      lines.push(`    [${Number(key)}] = ${luaString(reduced)},`);
    }
  }

  lines.push("  },");
  lines.push("})");
  return `${lines.join("\n")}\n`;
}

/** Renders a house Lua file directly from real PricebookOut and optional HistoryBundle JSON objects. */
export function renderHouseLuaFromJson(
  region: Region,
  ruleset: Ruleset,
  faction: Faction,
  pricebook: PricebookJson,
  historyBundle: HistoryBundleJson | null,
): string {
  return renderWebPricesLua({
    region,
    ruleset,
    faction,
    asOfHour: newestAsOfHour(pricebook),
    columns: pricebook.items.columns,
    items: pricebook.items.data,
    history: historyBundle?.history.points,
  });
}
