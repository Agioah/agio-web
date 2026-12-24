// Fails when the built site (dist/, from `astro build`) needs anything the strict Content-Security-Policy in public/_headers
// would refuse: inline scripts or styles, style attributes, inline event handlers, eval, a policy that allows unsafe sources,
// or a page that loads a file it does not have. The report page (/report) is the one page that may reach the report service;
// its policy is the strict one plus that origin.
import { existsSync, readdirSync, readFileSync } from "node:fs";

const REPORT_ORIGIN = "https://vault.agioah.com";
const SITE_ORIGIN = "https://agioah.com";
const DIST = "dist";
const REPORT_PAGE = "report.html";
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

// /report: its own policy replaces the general one (the "! " line removes it), and only the connect source differs.
const reportLines = rules
  .filter((r) => r.pattern === "/report")
  .flatMap((r) => r.lines);
if (!reportLines.includes("! Content-Security-Policy"))
  problems.push(
    "/report must remove the general policy with '! Content-Security-Policy'",
  );
const reportPolicy = cspOf(reportLines);
const reportDirectives = parse(reportPolicy);
if (
  JSON.stringify(reportDirectives["img-src"]) !==
  JSON.stringify(["'self'", "data:"])
)
  problems.push(`/report img-src must be 'self' data:`);
if (
  JSON.stringify(reportDirectives["connect-src"]) !==
  JSON.stringify(["'self'", REPORT_ORIGIN])
)
  problems.push(`/report connect-src must be 'self' ${REPORT_ORIGIN} only`);
const { ["connect-src"]: _a, ...reportRest } = reportDirectives;
const { ["connect-src"]: _b, ...generalRest } = directives;
if (JSON.stringify(reportRest) !== JSON.stringify(generalRest))
  problems.push(
    "/report must differ from the general policy only in connect-src",
  );
/** The addresses written in a text. */
function addressesOf(text) {
  return text.match(/https?:\/\/[^"'\s;)`]+/g) ?? [];
}
/** The whole origin of an address, so agioah.com.example.org never passes for agioah.com; "" when it is not an address. */
function originOf(address) {
  return URL.canParse(address) ? new URL(address).origin : "";
}

// Outside /report the report origin is open for images only (the icons), never for a script, a request or a frame.
for (const { pattern, lines } of rules) {
  if (pattern === "/report") continue;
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

for (const page of pages) {
  const html = read(page);
  for (const [, body] of html.matchAll(
    /<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g,
  ))
    if (body.trim()) problems.push(`${page}: inline script`);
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

// The report script sends to the report service, and carries none of the prototype's result control.
// Only the report page may load a script that names the report service: no other page may reach it.
const reportFiles = files.includes(REPORT_PAGE)
  ? loadedBy(read(REPORT_PAGE)).filter((f) => f.endsWith(".js"))
  : [];
if (!reportFiles.length) problems.push(`${REPORT_PAGE}: loads no script`);
const sendsReport = scripts.filter((f) =>
  read(f).includes(`${REPORT_ORIGIN}/v1/reports`),
);
if (!sendsReport.length)
  problems.push(`no script sends to ${REPORT_ORIGIN}/v1/reports`);
for (const file of scripts) {
  const js = read(file);
  const isReport = reportFiles.includes(file);
  if (addressesOf(js).some((a) => originOf(a) === REPORT_ORIGIN) && !isReport)
    problems.push(
      `${file}: names ${REPORT_ORIGIN} but is not the report page's script`,
    );
  if (!isReport) continue;
  if (js.includes("rp-sim"))
    problems.push(
      `${file}: the prototype's result control is in the public build`,
    );
  for (const address of addressesOf(js)) {
    if (![REPORT_ORIGIN, SITE_ORIGIN].includes(originOf(address)))
      problems.push(`${file}: outside address ${address}`);
  }
}
for (const page of pages.filter((p) => p !== REPORT_PAGE)) {
  for (const file of loadedBy(read(page)))
    if (sendsReport.includes(file))
      problems.push(`${page}: loads the report script ${file}`);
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
console.log(`ok   /report policy opens only ${REPORT_ORIGIN} for connect-src`);
console.log(
  `ok   ${pages.length} pages: no inline script, style or handler, every loaded file exists`,
);
console.log(
  `ok   the report script is the only one that sends to ${REPORT_ORIGIN}`,
);
