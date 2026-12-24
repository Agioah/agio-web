// Fails when the public site needs anything the strict Content-Security-Policy in public/_headers would refuse:
// inline scripts or styles, style attributes, inline event handlers, eval, or a policy that allows unsafe sources.
import { readdirSync, readFileSync } from "node:fs";

const headers = readFileSync("public/_headers", "utf8");
const policy = headers.match(/^\s+Content-Security-Policy: (.+)$/m)?.[1] ?? "";
const problems = [];

const directives = Object.fromEntries(policy.split(";").map((d) => d.trim().split(/\s+/)).map(([name, ...values]) => [name, values]));
for (const name of ["default-src", "script-src", "style-src"]) {
  if (JSON.stringify(directives[name]) !== JSON.stringify(["'self'"])) problems.push(`${name} must be 'self' only`);
}
if (/unsafe-|sha256-|nonce-/.test(policy)) problems.push("the policy allows unsafe sources, hashes or nonces");

const files = readdirSync("public", { recursive: true }).map(String);
for (const file of files.filter((f) => f.endsWith(".html"))) {
  const html = readFileSync(`public/${file}`, "utf8");
  for (const [, body] of html.matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g)) if (body.trim()) problems.push(`${file}: inline script`);
  if (/<style[\s>]/.test(html)) problems.push(`${file}: inline <style>`);
  if (/\sstyle="/.test(html)) problems.push(`${file}: style attribute`);
  if (/\son[a-z]+="/i.test(html)) problems.push(`${file}: inline event handler`);
}
for (const file of files.filter((f) => /^assets\/app-.*\.js$/.test(f))) {
  const js = readFileSync(`public/${file}`, "utf8");
  if (/style="/.test(js)) problems.push(`${file}: style attribute in the script`);
  if (/\beval\(|new Function\(/.test(js)) problems.push(`${file}: eval`);
}

if (problems.length) {
  console.error(problems.map((p) => `FAIL ${p}`).join("\n"));
  process.exit(1);
}
console.log(`ok   strict policy: ${policy}`);
console.log(`ok   ${files.filter((f) => f.endsWith(".html")).length} pages: no inline script, style or handler`);
