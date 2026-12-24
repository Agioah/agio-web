// The entry of the public app pages (home, lists, auction, skins). Every page calls start() once its DOM is ready.
import { initAuction } from "@/scripts/auction/page";
import { initHome } from "@/scripts/home/page";
import { installIconErrors } from "@/scripts/lib/icons";
import { initLists } from "@/scripts/lists/page";
import { initPanel } from "@/scripts/lists/panel";
import { initSkins } from "@/scripts/skins/page";
import { draw, route } from "./draw";
import { initEvents } from "./events";
import { setRedraw } from "./redraw";

/**
 * Starts the app. The features register their listeners first, then the app's own, and the page is drawn last: as in
 * the prototype, a shared link on the lists page is read (initLists) before the first drawing.
 */
export function start(): void {
  setRedraw(draw);
  installIconErrors();
  initSkins();
  initHome();
  initLists();
  initPanel();
  initAuction();
  initEvents();
  route();
}
