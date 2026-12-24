// The markup of each app page. The browser draws it (draw.ts) and the build puts the same markup in the page's HTML
// (src/layouts/AppPage.astro), in the page's language. One table, so the two never disagree.
import { renderAuction } from "@/scripts/auction/page";
import { renderHome } from "@/scripts/home/page";
import { renderLists } from "@/scripts/lists/page";
import { renderSkins } from "@/scripts/skins/page";
import type { View } from "./view";

export const RENDER: Readonly<Record<View, () => string>> = {
  inicio: renderHome,
  listas: renderLists,
  subasta: renderAuction,
  skins: renderSkins,
};
