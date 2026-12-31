import assert from "node:assert/strict";
import { test } from "node:test";
import snapshot from "../../db/seed/catalogue.json" with { type: "json" };
import {
  catalogueFromSeed,
  groupByCategory,
  localizeProduct,
  parseSeedProducts,
  slugify,
} from "../../src/features/products/types";

test("every product in the seed file passes the product checks", () => {
  const products = parseSeedProducts(snapshot);
  assert.equal(products.length, snapshot.length);
  assert.equal(new Set(products.map((p) => p.slug)).size, products.length, "slugs are unique");
});

test("malformed documents are skipped, not thrown", () => {
  assert.deepEqual(parseSeedProducts([{ id: "X" }, null, "text"]), []);
});

test("every product gets a collection, a category and a main picture", () => {
  const catalogue = catalogueFromSeed(snapshot);
  assert.equal(catalogue.length, snapshot.length);
  for (const product of catalogue) {
    assert.ok(product.images.length > 0, `${product.id} has a picture`);
    assert.ok(product.images.every((image) => image.visualization), `${product.id} pictures are design visualizations`);
  }
  assert.deepEqual([...new Set(catalogue.map((p) => p.collection.slug))], [
    "furniture-and-spatial-art",
    "memory-art",
    "personal-art-and-gifts",
  ]);
});

test("products group by category in first-seen order", () => {
  const groups = groupByCategory(catalogueFromSeed(snapshot));
  assert.equal(groups[0].category.slug, "tables");
  assert.equal(groups.reduce((n, g) => n + g.products.length, 0), snapshot.length);
});

test("a product is shown in the wanted language, and in English where it is not translated", () => {
  const [product] = catalogueFromSeed(snapshot);
  const translated = { ...product, name: { ...product.name, hi: "नदी" } };
  assert.equal(localizeProduct(translated, "hi").name, "नदी");
  assert.equal(localizeProduct(translated, "gu").name, "River Channel");
  assert.equal(localizeProduct(translated, "hi").subtitle, product.subtitle.en);
});

test("slugs are url-safe", () => {
  assert.equal(slugify("Baby keepsakes"), "baby-keepsakes");
});
