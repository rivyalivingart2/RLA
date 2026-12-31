import { notFound } from "next/navigation";
import { locale as localeParam } from "next/root-params";
import { isLocale, localePath, type Locale } from "./config";
import { getDictionary } from "./dictionaries";

/**
 * The language of the page being rendered, read from the address (/en, /hi, /gu).
 * Any Server Component of the public site can call this; there is no need to
 * pass the language down. An address with an unknown language is a 404.
 */
export async function currentLocale(): Promise<Locale> {
  const value = await localeParam();
  if (!isLocale(value)) notFound();
  return value;
}

/** The language, its fixed text, and a helper that adds the language to an address: href("/shop") -> "/hi/shop". */
export async function getText() {
  const locale = await currentLocale();
  return { locale, t: getDictionary(locale), href: (path: string = "/") => localePath(locale, path) };
}
