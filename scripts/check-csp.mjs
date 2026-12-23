// Fails when an inline <script> or <style> of a page is not allowed by its hash in public/_headers.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";

const headers = readFileSync("public/_headers", "utf8");
const pages = readdirSync("public", { recursive: true }).filter((file) => String(file).endsWith(".html"));
let failed = false;

for (const page of pages) {
  const html = readFileSync(`public/${page}`, "utf8").replace(/\r\n/g, "\n");
  for (const [, tag, body] of html.matchAll(/<(script|style)>([\s\S]*?)<\/\1>/g)) {
    const hash = `sha256-${createHash("sha256").update(body).digest("base64")}`;
    const ok = headers.includes(`'${hash}'`);
    failed ||= !ok;
    console.log(`${ok ? "ok  " : "FAIL"} ${page} <${tag}> ${hash}`);
  }
}
process.exit(failed ? 1 : 0);
