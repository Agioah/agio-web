// Fails when the built site (dist/, from `astro build`) needs anything the strict Content-Security-Policy in public/_headers
// would refuse: inline scripts or styles, style attributes, inline event handlers, eval, a policy that allows unsafe sources,
// or a page that loads a file it does not have. The report, prices and account pages of every language (/report, /de/report,
// /es/precios...) are the only pages that may reach the report service; their policy is the strict one plus that origin.
// An inline <script type="application/ld+json"> is data, not code: it is allowed only with that exact type and valid JSON.
import { existsSync, readdirSync, readFileSync } from "node:fs";

const REPORT_ORIGIN = "https://vault.agioah.com";
const SITE_ORIGIN = "https://agioah.com";
const DIST = "dist";
// The pages that may reach the Vault service, and the _headers rules that name them.
// The eight translated languages use the English slugs under their code (de/report.html, zh-cn/prices.html).
const TRANSLATED = ["de", "fr", "it", "pt", "ru", "ko", "zh-cn", "zh-tw"];
const REPORT_PAGES = [
  "report.html",
  "es/report.html",
  "prices.html",
  "es/precios.html",
  "account.html",
  "es/cuenta.html",
  ...TRANSLATED.flatMap((lang) => [
    `${lang}/report.html`,
    `${lang}/prices.html`,
    `${lang}/account.html`,
  ]),
];
// The _headers rules of those pages. /:lang/report is one placeholder rule, and it covers /es/report too.
const REPORT_RULES = [
  "/report",
  "/:lang/report",
  "/prices",
  "/:lang/prices",
  "/es/precios",
  "/account",
  "/:lang/account",
  "/es/cuenta",
  "/assets/price-worker-*",
];
const JSON_LD = 'type="application/ld+json"';
const problems = [];

// The rules of _headers: a pattern line, then its indented header lines.
const headers = readFileSync("public/_headers", "utf8");
const rules = [];
let current = null;
for (const line of headers.split("\n")) {
  if (!line.trim() || line.trimStart().startsWith("#")) continue;
  if (/^\s/.test(line)) current?.lines.push(line.trim());
  else {
    current = { pattern: line.trim(), lines: [] };
    rules.push(current);
  }
}
const cspOf = (lines) =>
  lines
    .find((l) => l.startsWith("Content-Security-Policy:"))
    ?.slice("Content-Security-Policy:".length)
    .trim() ?? "";
const parse = (policy) =>
  Object.fromEntries(
    policy
      .split(";")
      .map((d) => d.trim().split(/\s+/))
      .map(([name, ...values]) => [name, values]),
  );

const policy = cspOf(
  rules.filter((r) => r.pattern === "/*").flatMap((r) => r.lines),
);
const directives = parse(policy);
for (const name of ["default-src", "script-src", "style-src"]) {
  if (JSON.stringify(directives[name]) !== JSON.stringify(["'self'"]))
    problems.push(`${name} must be 'self' only`);
}
if (/unsafe-|sha256-|nonce-/.test(policy))
  problems.push("the policy allows unsafe sources, hashes or nonces");
if (
  JSON.stringify(directives["img-src"]) !== JSON.stringify(["'self'", "data:"])
)
  problems.push(`img-src must be 'self' data:`);

// The report rules: each one's own policy replaces the general one (the "! " line removes it), and only the connect
// source differs. Every language's report, prices and account page is checked the same way.
for (const pattern of REPORT_RULES) {
  const lines = rules
    .filter((r) => r.pattern === pattern)
    .flatMap((r) => r.lines);
  if (!lines.includes("! Content-Security-Policy"))
    problems.push(
      `${pattern} must remove the general policy with '! Content-Security-Policy'`,
    );
  const reportDirectives = parse(cspOf(lines));
  if (
    JSON.stringify(reportDirectives["img-src"]) !==
    JSON.stringify(["'self'", "data:"])
  )
    problems.push(`${pattern} img-src must be 'self' data:`);
  if (
    JSON.stringify(reportDirectives["connect-src"]) !==
    JSON.stringify(["'self'", REPORT_ORIGIN])
  )
    problems.push(
      `${pattern} connect-src must be 'self' ${REPORT_ORIGIN} only`,
    );
  const { ["connect-src"]: _a, ...reportRest } = reportDirectives;
  const { ["connect-src"]: _b, ...generalRest } = directives;
  if (JSON.stringify(reportRest) !== JSON.stringify(generalRest))
    problems.push(
      `${pattern} must differ from the general policy only in connect-src`,
    );
}
/** The addresses written in a text. */
function addressesOf(text) {
  return text.match(/https?:\/\/[^"'\s;)`]+/g) ?? [];
}
/** The whole origin of an address, so agioah.com.example.org never passes for agioah.com; "" when it is not an address. */
function originOf(address) {
  return URL.canParse(address) ? new URL(address).origin : "";
}

// Outside the report rules the report origin is open for images only (the icons), never for a script, a request or a frame.
for (const { pattern, lines } of rules) {
  if (REPORT_RULES.includes(pattern)) continue;
  if (addressesOf(cspOf(lines)).some((a) => originOf(a) === REPORT_ORIGIN))
    problems.push(`${pattern} must not open ${REPORT_ORIGIN}`);
}

// The built site. Windows lists the paths with backslashes; the checks use forward slashes.
if (!existsSync(DIST)) {
  console.error(`${DIST}/ is missing: run mise run build first`);
  process.exit(1);
}
const files = readdirSync(DIST, { recursive: true }).map((f) =>
  String(f).split("\\").join("/"),
);
const pages = files.filter((f) => f.endsWith(".html"));
const scripts = files.filter((f) => /^assets\/.*\.js$/.test(f));
const read = (file) => readFileSync(`${DIST}/${file}`, "utf8");

// The local files a page loads by its script and stylesheet tags (site-relative, e.g. /assets/app-abc.js).
const loadedBy = (html) =>
  [...html.matchAll(/<script[^>]*\ssrc="\/([^"]+)"/g)]
    .map(([, f]) => f)
    .concat(
      [...html.matchAll(/<link[^>]*\shref="\/([^"]+)"[^>]*>/g)]
        .filter(([tag]) => /rel="stylesheet"/.test(tag))
        .map(([, f]) => f),
    );

/** Why an inline JSON-LD block is not valid JSON, or null when it is. */
function jsonProblem(text) {
  try {
    JSON.parse(text);
    return null;
  } catch (error) {
    return error.message;
  }
}

for (const page of pages) {
  const html = read(page);
  for (const [, attrs, body] of html.matchAll(
    /<script(?![^>]*\ssrc=)([^>]*)>([\s\S]*?)<\/script>/g,
  )) {
    if (!body.trim()) continue;
    if (attrs.trim() === JSON_LD) {
      const why = jsonProblem(body);
      if (why)
        problems.push(`${page}: inline JSON-LD is not valid JSON (${why})`);
      continue;
    }
    problems.push(`${page}: inline script`);
  }
  if (/<style[\s>]/.test(html)) problems.push(`${page}: inline <style>`);
  if (/\sstyle="/.test(html)) problems.push(`${page}: style attribute`);
  if (/\son[a-z]+="/i.test(html))
    problems.push(`${page}: inline event handler`);
  for (const file of loadedBy(html))
    if (!files.includes(file))
      problems.push(`${page}: loads ${file}, which is not in ${DIST}/`);
}

for (const file of scripts) {
  const js = read(file);
  if (/style="/.test(js))
    problems.push(`${file}: style attribute in the script`);
  if (/\beval\(|new Function\(/.test(js)) problems.push(`${file}: eval`);
}

// The report scripts send to the report service, and carry none of the prototype's result control.
// Only the Vault-connected pages may load a script (or a module imported by one) that names the Vault origin.
const reportFiles = [];
for (const page of REPORT_PAGES) {
  if (!files.includes(page)) {
    problems.push(`${page}: is missing`);
    continue;
  }
  const loaded = loadedBy(read(page)).filter((f) => f.endsWith(".js"));
  if (!loaded.length) problems.push(`${page}: loads no script`);
  reportFiles.push(...loaded);
}
// Follow static JS imports from the allowed entry scripts so shared Vault chunks are recognized.
const allowedVaultFiles = new Set(reportFiles);
const queue = [...reportFiles];
while (queue.length) {
  const cur = queue.shift();
  if (!cur || !files.includes(cur)) continue;
  const js = read(cur);
  for (const [, rel] of js.matchAll(/from\s*["']\.\/([^"']+\.js)["']/g)) {
    const dep = `assets/${rel}`;
    if (!allowedVaultFiles.has(dep)) {
      allowedVaultFiles.add(dep);
      queue.push(dep);
    }
  }
}
const sendsReport = scripts.filter((f) =>
  read(f).includes(`${REPORT_ORIGIN}/v1/reports`),
);
if (!sendsReport.length)
  problems.push(`no script sends to ${REPORT_ORIGIN}/v1/reports`);
for (const file of scripts) {
  const js = read(file);
  const isReport = allowedVaultFiles.has(file);
  if (addressesOf(js).some((a) => originOf(a) === REPORT_ORIGIN) && !isReport)
    problems.push(
      `${file}: names ${REPORT_ORIGIN} but is not a report page's script`,
    );
  if (!isReport) continue;
  if (js.includes("rp-sim"))
    problems.push(
      `${file}: the prototype's result control is in the public build`,
    );
  if (js.includes("bench30mb") || js.includes("maybeMockAccount"))
    problems.push(`${file}: dev mock code is in the public build`);
  for (const address of addressesOf(js)) {
    if (![REPORT_ORIGIN, SITE_ORIGIN].includes(originOf(address)))
      problems.push(`${file}: outside address ${address}`);
  }
}
for (const page of pages.filter((p) => !REPORT_PAGES.includes(p))) {
  for (const file of loadedBy(read(page)))
    if (sendsReport.includes(file))
      problems.push(`${page}: loads the report script ${file}`);
}

// Ensure every built prices Web Worker asset matches a _headers rule that removes the general CSP and opens Vault.
const matchesHeaderPattern = (pattern, path) =>
  pattern.endsWith("*")
    ? path.startsWith(pattern.slice(0, -1))
    : path === pattern;
const workerAssets = new Set();
for (const file of allowedVaultFiles) {
  if (!files.includes(file)) continue;
  const js = read(file);
  for (const [, workerRel] of js.matchAll(
    /new\s+Worker\(\s*new\s+URL\(\s*["'`]([^"'`]+\.js)["'`]\s*,\s*(?:["'`]{2}\s*\+\s*)?import\.meta\.url\s*\)/g,
  )) {
    const resolved = new URL(workerRel, `https://local/${file}`).pathname;
    workerAssets.add(resolved);
  }
}
if (!workerAssets.size) {
  problems.push("no built Web Worker found in Vault-connected scripts");
} else {
  const vaultWorkerPatterns = REPORT_RULES.filter((p) =>
    p.startsWith("/assets/"),
  );
  for (const workerPath of workerAssets) {
    const matching = vaultWorkerPatterns.filter((p) =>
      matchesHeaderPattern(p, workerPath),
    );
    if (!matching.length) {
      problems.push(
        `built worker ${workerPath} does not match any Vault _headers rule (${vaultWorkerPatterns.join(", ")})`,
      );
    }
    if (!files.includes(workerPath.slice(1))) {
      problems.push(
        `built worker ${workerPath} is referenced but missing in ${DIST}/`,
      );
    }
  }
}

// The price files: hashed ones are cached for a year; the index, whose name never changes, must drop that cache.
const indexLines = rules
  .filter((r) => r.pattern === "/data/index.json")
  .flatMap((r) => r.lines);
if (!indexLines.includes("! Cache-Control"))
  problems.push(
    "/data/index.json must detach the one-year cache with '! Cache-Control'",
  );

if (problems.length) {
  console.error(problems.map((p) => `FAIL ${p}`).join("\n"));
  process.exit(1);
}
console.log(`ok   strict policy: ${policy}`);
console.log(`ok   report policies open only ${REPORT_ORIGIN} for connect-src`);
console.log(
  `ok   ${pages.length} pages: no inline script, style or handler, every loaded file exists`,
);
console.log(
  `ok   the inline JSON-LD blocks are valid JSON, and no other inline script exists`,
);
console.log(
  `ok   the report script is the only one that sends to ${REPORT_ORIGIN}`,
);
console.log(
  `ok   built worker(s) match Vault _headers rules: ${[...workerAssets].join(", ")}`,
);
