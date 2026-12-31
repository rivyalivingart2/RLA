import type { LocalizedText } from "@/db/schema";
import { defaultLocale, type Locale } from "./config";

/** The text in the wanted language, or in English when it is not translated yet. */
export function pick(text: LocalizedText | null | undefined, locale: Locale): string {
  if (!text) return "";
  return text[locale]?.trim() || text[defaultLocale] || "";
}
