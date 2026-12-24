// Fails when the public site needs anything the strict Content-Security-Policy in public/_headers would refuse:
// inline scripts or styles, style attributes, inline event handlers, eval, or a policy that allows unsafe sources.
// The report page (/report) is the one page that may reach the report service; its policy is the strict one plus that origin.
import { readdirSync, readFileSync } from "node:fs";

const REPORT_ORIGIN = "https://vault.agioah.com";
// The item icons (issue #276) are the same host, and every page may show them: img-src only, on both policies.
const ICON_ORIGIN = REPORT_ORIGIN;
const headers = readFileSync("public/_headers", "utf8");
const problems = [];

// The rules of _headers: a pattern line, then its indented header lines.
const rules = [];
let current = null;
for (const line of headers.split("\n")) {
  if (!line.trim() || line.trimStart().startsWith("#")) continue;
  if (/^\s/.test(line)) current?.lines.push(line.trim());
  else { current = { pattern: line.trim(), lines: [] }; rules.push(current); }
}
const cspOf = (lines) => lines.find((l) => l.startsWith("Content-Security-Policy:"))?.slice("Content-Security-Policy:".length).trim() ?? "";
const parse = (policy) => Object.fromEntries(policy.split(";").map((d) => d.trim().split(/\s+/)).map(([name, ...values]) => [name, values]));

const policy = cspOf(rules.filter((r) => r.pattern === "/*").flatMap((r) => r.lines));
const directives = parse(policy);
for (const name of ["default-src", "script-src", "style-src"]) {
  if (JSON.stringify(directives[name]) !== JSON.stringify(["'self'"])) problems.push(`${name} must be 'self' only`);
}
if (/unsafe-|sha256-|nonce-/.test(policy)) problems.push("the policy allows unsafe sources, hashes or nonces");
if (JSON.stringify(directives["img-src"]) !== JSON.stringify(["'self'", "data:", ICON_ORIGIN])) problems.push(`img-src must be 'self' data: ${ICON_ORIGIN}`);

// /report: its own policy replaces the general one (the "! " line removes it), and only the connect source differs.
const reportLines = rules.filter((r) => r.pattern === "/report").flatMap((r) => r.lines);
if (!reportLines.includes("! Content-Security-Policy")) problems.push("/report must remove the general policy with '! Content-Security-Policy'");
const reportPolicy = cspOf(reportLines);
const reportDirectives = parse(reportPolicy);
if (JSON.stringify(reportDirectives["img-src"]) !== JSON.stringify(["'self'", "data:", ICON_ORIGIN])) problems.push(`/report img-src must be 'self' data: ${ICON_ORIGIN}`);
if (JSON.stringify(reportDirectives["connect-src"]) !== JSON.stringify(["'self'", REPORT_ORIGIN])) problems.push(`/report connect-src must be 'self' ${REPORT_ORIGIN} only`);
const { ["connect-src"]: _a, ...reportRest } = reportDirectives;
const { ["connect-src"]: _b, ...generalRest } = directives;
if (JSON.stringify(reportRest) !== JSON.stringify(generalRest)) problems.push("/report must differ from the general policy only in connect-src");
// Outside /report the report origin is open for images only (the icons), never for a script, a request or a frame.
for (const { pattern, lines } of rules) {
  if (pattern === "/report") continue;
  const others = Object.fromEntries(Object.entries(parse(cspOf(lines))).filter(([name]) => name !== "img-src"));
  if (JSON.stringify(others).includes(REPORT_ORIGIN)) problems.push(`${pattern} must not open ${REPORT_ORIGIN} beyond img-src`);
}

// Windows lists the paths with backslashes; the checks use forward slashes.
const files = readdirSync("public", { recursive: true }).map((f) => String(f).split("\\").join("/"));
for (const file of files.filter((f) => f.endsWith(".html"))) {
  const html = readFileSync(`public/${file}`, "utf8");
  for (const [, body] of html.matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g)) if (body.trim()) problems.push(`${file}: inline script`);
  if (/<style[\s>]/.test(html)) problems.push(`${file}: inline <style>`);
  if (/\sstyle="/.test(html)) problems.push(`${file}: style attribute`);
  if (/\son[a-z]+="/i.test(html)) problems.push(`${file}: inline event handler`);
}
for (const file of files.filter((f) => /^assets\/(app|report)-.*\.js$/.test(f))) {
  const js = readFileSync(`public/${file}`, "utf8");
  if (/style="/.test(js)) problems.push(`${file}: style attribute in the script`);
  if (/\beval\(|new Function\(/.test(js)) problems.push(`${file}: eval`);
}
// The report script sends to the report service, and carries none of the prototype's result control.
const reportScript = files.find((f) => /^assets\/report-.*\.js$/.test(f));
if (!reportScript) problems.push("the report script is missing");
else {
  const js = readFileSync(`public/${reportScript}`, "utf8");
  if (!js.includes(`${REPORT_ORIGIN}/v1/reports`)) problems.push(`${reportScript}: does not send to ${REPORT_ORIGIN}/v1/reports`);
  if (js.includes("rp-sim")) problems.push(`${reportScript}: the prototype's result control is in the public build`);
  for (const origin of js.match(/https?:\/\/[^"'\s)`]+/g) ?? []) {
    if (!origin.startsWith(REPORT_ORIGIN) && !origin.startsWith("https://agioah.com")) problems.push(`${reportScript}: outside address ${origin}`);
  }
}

// The price files: hashed ones are cached for a year; the index, whose name never changes, must drop that cache.
const indexLines = rules.filter((r) => r.pattern === "/data/index.json").flatMap((r) => r.lines);
if (!indexLines.includes("! Cache-Control")) problems.push("/data/index.json must detach the one-year cache with '! Cache-Control'");

if (problems.length) {
  console.error(problems.map((p) => `FAIL ${p}`).join("\n"));
  process.exit(1);
}
console.log(`ok   strict policy: ${policy}`);
console.log(`ok   /report policy opens only ${REPORT_ORIGIN} for connect-src`);
console.log(`ok   ${files.filter((f) => f.endsWith(".html")).length} pages: no inline script, style or handler`);
