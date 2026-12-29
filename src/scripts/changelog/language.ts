// The language list of the changelog page. The page is English only, so a choice of another language does not change the page
// in place: it is stored like everywhere else (app/choice.ts), and the visitor goes to the home page of that language. A choice
// of English, or "Automatic" when the browser's languages give English, keeps the visitor on the changelog page.
// Exports: changelogTarget(choice, languages).
import { pathOf, type Lang } from "@/config/paths";
import { autoLanguage, type Choice } from "@/scripts/app/choice";

/** The address the list sends the visitor to from the changelog page: the home of the chosen language, or null to stay. */
export function changelogTarget(choice: Choice, languages: readonly string[]): string | null {
  const lang: Lang = choice === "auto" ? autoLanguage(languages) : choice;
  return lang === "en" ? null : pathOf("inicio", lang);
}
