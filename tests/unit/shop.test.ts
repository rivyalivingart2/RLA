import assert from "node:assert/strict";
import { test } from "node:test";
import snapshot from "../../db/seed/catalogue.json" with { type: "json" };
import {
  filterProducts,
  filtersFromQuery,
  filtersToQuery,
  noFilters,
  plainWords,
  sizeClassOf,
  toSummary,
} from "../../src/features/products/summary";
import { catalogueFromSeed, localizeProduct } from "../../src/features/products/types";

const products = catalogueFromSeed(snapshot).map((product) => toSummary(localizeProduct(product, "en")));

test("a piece's size comes from its largest side", () => {
  assert.equal(sizeClassOf("240 × 100 × 75 cm"), "large");
  assert.equal(sizeClassOf("2200 × 950 × 750 mm"), "large");
  assert.equal(sizeClassOf("240 × 60 × 300 mm"), "medium");
  assert.equal(sizeClassOf("100 × 40 cm"), "medium");
  assert.equal(sizeClassOf("12 × 8 cm"), "small");
  assert.equal(sizeClassOf("Dimensions tailored to your brief"), undefined);
});

test("search finds a product by name, reference or material, whatever the case or hyphens", () => {
  const find = (query: string) => filterProducts(products, { ...noFilters, query }).map((product) => product.id);
  assert.ok(find("river channel").includes("DP001"));
  assert.deepEqual(find("dp001"), ["DP001"]);
  assert.ok(find("LIVE EDGE timber").includes("DP001"));
  assert.deepEqual(find("no such thing anywhere"), []);
  assert.equal(find("  ").length, products.length, "an empty search shows everything");
});

test("filters of one kind widen the list, filters of different kinds narrow it", () => {
  const tables = filterProducts(products, { ...noFilters, categories: ["tables"] });
  const seating = filterProducts(products, { ...noFilters, categories: ["seating"] });
  const both = filterProducts(products, { ...noFilters, categories: ["tables", "seating"] });
  assert.equal(both.length, tables.length + seating.length);
  const smallTables = filterProducts(products, { ...noFilters, categories: ["tables"], sizes: ["small"] });
  assert.ok(smallTables.length < tables.length);
  const memory = filterProducts(products, { ...noFilters, collections: ["memory-art"] });
  assert.ok(memory.length > 0 && memory.every((product) => product.collection.slug === "memory-art"));
});

test("sorting by name orders the list and keeps every product", () => {
  const sorted = filterProducts(products, { ...noFilters, sort: "name" });
  assert.equal(sorted.length, products.length);
  assert.deepEqual(sorted.map((p) => p.name), [...products.map((p) => p.name)].sort((a, b) => a.localeCompare(b)));
  assert.equal(filterProducts(products, noFilters)[0].id, "DP001", "the usual order is the catalogue's");
});

test("priced products come before 'Price on request' in both price orders", () => {
  const some = [
    { ...products[0], priceInr: undefined },
    { ...products[1], priceInr: 9000 },
    { ...products[2], priceInr: 4000 },
  ];
  assert.deepEqual(filterProducts(some, { ...noFilters, sort: "price" }).map((p) => p.priceInr), [4000, 9000, undefined]);
  assert.deepEqual(filterProducts(some, { ...noFilters, sort: "price-desc" }).map((p) => p.priceInr), [9000, 4000, undefined]);
});

test("a product priced only through its sizes is sorted by the lowest of them", () => {
  const [a, b, c, d] = catalogueFromSeed(snapshot);
  const sizes = (...prices: (number | undefined)[]) => prices.map((priceInr, index) => ({ id: String(index), name: { en: `Size ${index}` }, priceInr }));
  const some = [a, { ...b, priceInr: 3_000 }, { ...c, variants: sizes(5_000, 2_000, undefined) }, { ...d, priceInr: 9_000, variants: sizes(1_000) }].map((product) => toSummary(localizeProduct(product, "en")));
  assert.deepEqual(some.map((product) => [product.priceInr, product.priceFrom]), [[undefined, false], [3_000, false], [2_000, true], [9_000, false]]);
  assert.deepEqual(filterProducts(some, { ...noFilters, sort: "price" }).map((product) => product.id), [c.id, b.id, d.id, a.id]);
  assert.deepEqual(filterProducts(some, { ...noFilters, sort: "price-desc" }).map((product) => product.id), [d.id, b.id, c.id, a.id]);
});

test("the size filter goes by the English size, whatever language the page is in", () => {
  const [product] = catalogueFromSeed(snapshot);
  const tray = { ...product, dimensions: { en: "300 x 200 mm", hi: "300 x 200 मिमी", gu: "૩૦૦ x ૨૦૦ મિમી" } };
  for (const locale of ["en", "hi", "gu"] as const) {
    const summary = toSummary(localizeProduct(tray, locale));
    assert.equal(summary.size, "medium", locale);
    assert.equal(filterProducts([summary], { ...noFilters, sizes: ["medium"] }).length, 1, locale);
  }
  assert.equal(toSummary(localizeProduct(tray, "hi")).dimensions, "300 x 200 मिमी", "the page still shows the size in its own language");
});

test("search tells Hindi and Gujarati words apart by their vowel signs", () => {
  const [product] = catalogueFromSeed(snapshot);
  const named = (id: string, hi: string) => toSummary(localizeProduct({ ...product, id, name: { en: "Piece", hi }, material: { en: "-" }, subtitle: { en: "-" }, category: { ...product.category, name: { en: "-" } } }, "hi"));
  const pieces = [named("A", "नदी मेज़"), named("B", "मोम का जहाज़"), named("C", "फूलों का फ्रेम")];
  const find = (query: string) => filterProducts(pieces, { ...noFilters, query }).map((piece) => piece.id);
  assert.deepEqual(find("मेज़"), ["A"], "table, and not every word with the same consonants");
  assert.deepEqual(find("फूल"), ["C"]);
  assert.deepEqual(find("मेज़, नदी!"), ["A"], "punctuation and the order of the words do not matter");
  assert.equal(plainWords("ક્\u200Dષમા"), plainWords("ક્ષમા"), "invisible joiners are not part of the word");
  assert.equal(plainWords("Café Live-Edge"), "cafe live edge", "Latin accents still go");
});

test("filters survive a trip through the address bar, and unknown values are dropped", () => {
  const filters = { query: "oak", collections: ["memory-art"], categories: ["tables", "seating"], sizes: ["large" as const], sort: "name" as const };
  assert.deepEqual(filtersFromQuery(new URLSearchParams(filtersToQuery(filters))), filters);
  assert.equal(filtersToQuery(noFilters), "");
  assert.deepEqual(filtersFromQuery(new URLSearchParams("size=huge&sort=cheapest")), noFilters);
});
