// The website is static: `astro build` writes dist/, which Cloudflare serves (wrangler.jsonc).
// Every page is a plain HTML file, and every script and stylesheet is an external file of the site itself, so the strict
// Content-Security-Policy in public/_headers holds (scripts/check-csp.mjs checks the output).
import { defineConfig } from "astro/config";

export default defineConfig({
  site: "https://agioah.com",
  output: "static",
  // The addresses are the ones the site has always had: /listas is listas.html, served without the extension or the slash.
  trailingSlash: "never",
  build: {
    format: "file",
    // The hashed bundles and styles live in /assets/, the folder whose one-year cache _headers already names.
    assets: "assets",
    // Stylesheets are never inlined into the pages: an inline style would need a hash or the policy would refuse it.
    inlineStylesheets: "never",
  },
  vite: {
    build: {
      // Fonts and images stay files, as before: none of them becomes a data: URL inside the CSS.
      assetsInlineLimit: 0,
    },
  },
});
