// The sitemap: the public addresses (the Auction page only while it is on). Prerendered to dist/sitemap.xml.
import type { APIRoute } from "astro";
import { AUCTION, SITE } from "@/config/site";

export const GET: APIRoute = () => {
  const urls = ["/", "/listas", ...(AUCTION ? ["/subasta"] : []), "/skins", "/report"];
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url>\n    <loc>${SITE}${u}</loc>\n  </url>`).join("\n")}\n</urlset>\n`;
  return new Response(body, { headers: { "Content-Type": "application/xml; charset=utf-8" } });
};
