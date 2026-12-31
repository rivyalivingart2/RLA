import assert from "node:assert/strict";
import { test } from "node:test";
import snapshot from "../../db/seed/catalogue.json" with { type: "json" };
import {
  filterProducts,
  filtersFromQuery,
  filtersToQuery,
  noFilters,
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

test("filters survive a trip through the address bar, and unknown values are dropped", () => {
  const filters = { query: "oak", collections: ["memory-art"], categories: ["tables", "seating"], sizes: ["large" as const], sort: "name" as const };
  assert.deepEqual(filtersFromQuery(new URLSearchParams(filtersToQuery(filters))), filters);
  assert.equal(filtersToQuery(noFilters), "");
  assert.deepEqual(filtersFromQuery(new URLSearchParams("size=huge&sort=cheapest")), noFilters);
});
