// The entry of the public app pages (home, lists, auction, skins). Every page calls start() once its DOM is ready.
import { initAuction } from "@/scripts/auction/page";
import { initLiveRefresh } from "@/scripts/data/live";
import { initServerPicker } from "@/scripts/data/server-picker";
import { initHome } from "@/scripts/home/page";
import { installIconErrors } from "@/scripts/lib/icons";
import { initLists } from "@/scripts/lists/page";
import { initPanel } from "@/scripts/lists/panel";
import { initSkins } from "@/scripts/skins/page";
import { draw, route } from "./draw";
import { initEvents } from "./events";
import { alignLanguage, syncLanguageList } from "./language";
import { setRedraw } from "./redraw";
import { pageOf } from "./view";

/**
 * Starts the app. A visitor whose language choice is not the page's language is moved to the right address first, and
 * nothing else starts. Otherwise the features register their listeners first, then the app's own, and the page is drawn
 * last: as in the prototype, a shared link on the lists page is read (initLists) before the first drawing.
 */
export function start(): void {
  if (alignLanguage(pageOf(location.pathname))) return;
  syncLanguageList();
  setRedraw(draw);
  installIconErrors();
  initSkins();
  initHome();
  initLists();
  initPanel();
  initAuction();
  initServerPicker();
  initEvents();
  initLiveRefresh();
  route();
}
