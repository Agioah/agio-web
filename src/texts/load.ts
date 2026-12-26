// The texts of a language, downloaded before the page's script draws anything, or when the visitor switches to that language.
// English and Spanish are in the scripts, so they download nothing. When a download fails, the caller decides: the start of a
// page goes on in English, and a switch of language loads the address the usual way.
import { currentLang, registerTexts, type Lang, type Texts } from "@/scripts/lib/i18n";

const files = import.meta.glob<Texts>("./*.json", { import: "default" });

/** Downloads and registers the texts of `lang` (the page's language by default). Returns false when they did not load. */
export async function loadTexts(lang: Lang = currentLang()): Promise<boolean> {
  const file = files[`./${lang}.json`];
  if (!file) return lang === "en" || lang === "es";
  try {
    registerTexts(lang, await file());
    return true;
  } catch (error) {
    console.error("agio: texts not loaded", {
      lang,
      name: error instanceof Error ? error.name : undefined,
    });
    return false;
  }
}
