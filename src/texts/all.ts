// Registers the texts of every translated language. Only the build and the tests import this file: a page of the site
// downloads the texts of its own language alone (load.ts).
import { EXTRA_LANGS } from "@/config/paths";
import { registerTexts, type Texts } from "@/scripts/lib/i18n";

const files = import.meta.glob<Texts>("./*.json", {
  eager: true,
  import: "default",
});
for (const lang of EXTRA_LANGS) {
  const texts = files[`./${lang}.json`];
  if (!texts) throw new Error(`src/texts/${lang}.json is missing`);
  registerTexts(lang, texts);
}
