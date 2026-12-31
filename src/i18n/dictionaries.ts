import type { Locale } from "./config";
import en from "./dictionaries/en.json";
import gu from "./dictionaries/gu.json";
import hi from "./dictionaries/hi.json";

/**
 * The fixed text of the public site (menus, buttons, labels), per language.
 * English is complete. Hindi and Gujarati hold what is translated so far;
 * anything missing is shown in English until it is added.
 *
 * Text the owner edits (products, pages, posts) is not here: it lives in the
 * database as { en, hi, gu }.
 */
export type Dictionary = typeof en;

type Partial2<T> = { [K in keyof T]?: T[K] extends object ? Partial2<T[K]> : T[K] };

function merge<T extends Record<string, unknown>>(base: T, over: Partial2<T>): T {
  const result: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(over)) {
    const original = result[key];
    result[key] =
      value && typeof value === "object" && original && typeof original === "object"
        ? merge(original as Record<string, unknown>, value as Record<string, unknown>)
        : value;
  }
  return result as T;
}

const dictionaries: Record<Locale, Dictionary> = {
  en,
  hi: merge<Dictionary>(en, hi),
  gu: merge<Dictionary>(en, gu),
};

export function getDictionary(locale: Locale): Dictionary {
  return dictionaries[locale];
}

/** Fills the {placeholders} of a dictionary text: format("All {count} designs", { count: 120 }). */
export function format(text: string, values: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match));
}

/** The translations as written in the files, for the tests. */
export const translationFiles = { en, hi, gu };
