// The entry of the public app pages (home, lists, auction, skins). Every page calls start() once its DOM is ready.
import { initAuction } from "../auction/page";
import { initHome } from "../home/page";
import { installIconErrors } from "../lib/icons";
import { initLists } from "../lists/page";
import { initPanel } from "../lists/panel";
import { initSkins } from "../skins/page";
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
