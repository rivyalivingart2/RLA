/**
 * Languages of the public site. Every public address starts with the language:
 * /en/shop, /hi/shop, /gu/shop. Studio is English only.
 *
 * This file has no imports, so the proxy, server code and browser code can all use it.
 */
export const locales = ["en", "hi", "gu"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "en";

/** Each language's own name, as shown in the language switcher. */
export const localeNames: Record<Locale, string> = {
  en: "English",
  hi: "हिन्दी",
  gu: "ગુજરાતી",
};

/** What Studio, which is in English, calls each language. */
export const languageName: Record<Locale, string> = { en: "English", hi: "Hindi", gu: "Gujarati" };

/** Cookie that remembers the visitor's chosen language for a year. */
export const LOCALE_COOKIE = "rla_locale";

export function isLocale(value: string | undefined | null): value is Locale {
  return locales.includes(value as Locale);
}

/**
 * The best site language for a browser's Accept-Language header,
 * for example "gu-IN,gu;q=0.9,en;q=0.8" gives "gu".
 */
export function matchLocale(acceptLanguage: string | null | undefined): Locale {
  const wanted = (acceptLanguage ?? "")
    .split(",")
    .map((part) => {
      const [tag, quality] = part.trim().split(";q=");
      return { language: tag.toLowerCase().split("-")[0], quality: quality === undefined ? 1 : Number(quality) };
    })
    .filter((item) => item.language && item.quality > 0)
    .sort((a, b) => b.quality - a.quality);
  for (const item of wanted) {
    if (isLocale(item.language)) return item.language;
  }
  return defaultLocale;
}

/** "/shop" -> "/hi/shop". `path` is an address inside the public site, starting with "/". */
export function localePath(locale: Locale, path: string = "/"): string {
  return path === "/" ? `/${locale}` : `/${locale}${path}`;
}

/** Splits "/hi/shop/x" into the language and the rest: { locale: "hi", path: "/shop/x" }. */
export function splitLocale(pathname: string): { locale: Locale | undefined; path: string } {
  const [, first, ...rest] = pathname.split("/");
  if (!isLocale(first)) return { locale: undefined, path: pathname || "/" };
  return { locale: first, path: `/${rest.join("/")}`.replace(/\/$/, "") || "/" };
}
