/**
 * Languages of the public site. The old site had English, Hindi and Gujarati.
 * The text for each language lives in ./messages/<code>.json.
 *
 * Not wired into the pages yet: how languages appear in the address
 * (for example /hi/products) will follow the old site's addresses so existing
 * Google results keep working.
 */
export const locales = ["en", "hi", "gu"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "en";

export const localeNames: Record<Locale, string> = {
  en: "English",
  hi: "हिन्दी",
  gu: "ગુજરાતી",
};
