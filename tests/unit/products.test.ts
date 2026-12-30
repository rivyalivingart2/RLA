import assert from "node:assert/strict";
import { test } from "node:test";
import snapshot from "../../db/seed/catalogue.json" with { type: "json" };
import { categoryAnchor, groupByCategory, parseProducts } from "../../src/features/products/types";

test("every product in the snapshot passes the product checks", () => {
  const products = parseProducts(snapshot);
  assert.equal(products.length, snapshot.length);
  assert.equal(new Set(products.map((p) => p.slug)).size, products.length, "slugs are unique");
});

test("malformed documents are skipped, not thrown", () => {
  assert.deepEqual(parseProducts([{ id: "X" }, null, "text"]), []);
});

test("products group by category in first-seen order", () => {
  const groups = groupByCategory(parseProducts(snapshot));
  assert.equal(groups[0].category, "Tables");
  assert.equal(groups.reduce((n, g) => n + g.products.length, 0), snapshot.length);
});

test("category anchors are url-safe", () => {
  assert.equal(categoryAnchor("Baby keepsakes"), "baby-keepsakes");
});
