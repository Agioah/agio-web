// The accent of the Agio mark in the header: the hero's skin, or the skin being edited on the Skins page. (The title and the
// description of a page are in its HTML, written by the build in the page's language.)
import { SKINS } from "@/data/sample";
import { contrast, skinOf } from "@/scripts/skins/format";
import { mine } from "@/scripts/skins/picker";
import { heroSkin } from "@/scripts/skins/window";
import { getView } from "./view";

// The built-in skins as the page paints them (the hero's skin is looked up here by its id).
const ALL = SKINS.map(skinOf);

/** The Agio mark takes the accent of the skin the visitor chose; under 3:1 against the header the site's own accent is used. */
export function paintMark(): void {
  const root = getComputedStyle(document.documentElement);
  const shell = root.getPropertyValue("--shell").trim();
  const own = root.getPropertyValue("--acc").trim();
  const chosen =
    getView() === "skins"
      ? mine().accent
      : ALL.find((s) => s.id === heroSkin())?.a;
  const colour = chosen && contrast(chosen, shell) >= 3 ? chosen : own;
  document.querySelectorAll<HTMLElement>(".brand-mark").forEach((m) => {
    m.style.color = colour;
  });
}
