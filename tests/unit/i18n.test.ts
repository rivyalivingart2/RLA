import assert from "node:assert/strict";
import { test } from "node:test";
import { localePath, matchLocale, splitLocale } from "../../src/i18n/config";
import { format, getDictionary, translationFiles } from "../../src/i18n/dictionaries";

/** "nav.shop" style names of every text in a dictionary. */
function keys(value: unknown, prefix = ""): string[] {
  if (!value || typeof value !== "object") return [prefix];
  return Object.entries(value).flatMap(([key, child]) => keys(child, prefix ? `${prefix}.${key}` : key));
}

test("Hindi and Gujarati only translate texts that exist in English", () => {
  const english = new Set(keys(translationFiles.en));
  for (const language of ["hi", "gu"] as const) {
    const unknown = keys(translationFiles[language]).filter((key) => !english.has(key));
    assert.deepEqual(unknown, [], `${language}.json has texts that en.json does not`);
  }
});

test("every word of the menu is translated, so that no menu is half English", () => {
  const menu = Object.keys(translationFiles.en.nav).sort();
  for (const language of ["hi", "gu"] as const) assert.deepEqual(Object.keys(translationFiles[language].nav).sort(), menu, language);
});

test("a text that is not translated yet is shown in English", () => {
  assert.equal(getDictionary("hi").nav.contact, "संपर्क");
  assert.equal(getDictionary("gu").nav.contact, "સંપર્ક");
  assert.equal(getDictionary("hi").site.slogan, getDictionary("en").site.slogan);
});

test("placeholders are filled, and unknown ones are left alone", () => {
  assert.equal(format("All {count} designs", { count: 120 }), "All 120 designs");
  assert.equal(format("Step {number}", {}), "Step {number}");
});

test("the browser's language picks the site language", () => {
  assert.equal(matchLocale("gu-IN,gu;q=0.9,en;q=0.8"), "gu");
  assert.equal(matchLocale("fr-FR,fr;q=0.9,hi;q=0.5,en;q=0.4"), "hi");
  assert.equal(matchLocale("fr-FR,fr;q=0.9"), "en");
  assert.equal(matchLocale(null), "en");
  assert.equal(matchLocale("hi;q=0,en"), "en");
});

test("addresses gain and lose their language", () => {
  assert.equal(localePath("hi", "/"), "/hi");
  assert.equal(localePath("gu", "/shop/river-channel"), "/gu/shop/river-channel");
  assert.deepEqual(splitLocale("/hi/shop/river-channel"), { locale: "hi", path: "/shop/river-channel" });
  assert.deepEqual(splitLocale("/gu"), { locale: "gu", path: "/" });
  assert.deepEqual(splitLocale("/shop"), { locale: undefined, path: "/shop" });
  assert.deepEqual(splitLocale("/english"), { locale: undefined, path: "/english" });
});
