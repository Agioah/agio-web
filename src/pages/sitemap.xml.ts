// The sitemap: every public page in both languages, each with its language alternates (the Auction page only while it is on).
// Prerendered to dist/sitemap.xml. The text is made by config/seo.ts.
import type { APIRoute } from "astro";
import { sitemapXml } from "@/config/seo";

export const GET: APIRoute = () =>
  new Response(sitemapXml(), {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
