// The money of the game: 1 gold is 100 silver, 1 silver is 100 copper. The amounts are kept in copper.
import { currentLang } from "./i18n";

export const G = 10000;
export const S = 100;

/**
 * The whole price, as in the addon: from the first coin that counts down to the copper ("95g 00s 00c", "4s 48c", "7c").
 * Returns HTML: the thousands of the gold follow the current language.
 */
export function money(c: number): string {
  const lang = currentLang();
  const n = Math.max(0, Math.round(c));
  const g = Math.floor(n / G);
  const s = Math.floor((n % G) / S);
  const k = n % S;
  const two = (v: number, first: boolean): string =>
    first ? String(v) : String(v).padStart(2, "0");
  return `<span class="money">${g ? `${g.toLocaleString(lang)}<i>g</i> ` : ""}${g || s ? `${two(s, !g)}<i class="s">s</i> ` : ""}${two(k, !g && !s)}<i class="c">c</i></span>`;
}
