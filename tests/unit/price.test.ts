import assert from "node:assert/strict";
import { test } from "node:test";
import { priceLine, priceText, startingPrice, variantPrice } from "../../src/features/products/price";
import { getDictionary } from "../../src/i18n/dictionaries";

const t = getDictionary("en");
const line = (product: Parameters<typeof startingPrice>[0], locale: "en" | "hi" | "gu" = "en") => priceLine(startingPrice(product), locale, getDictionary(locale));

test("a product's own price comes before the prices of its sizes", () => {
  assert.equal(line({ priceInr: 4_500, variants: [] }), "₹4,500");
  assert.equal(line({ priceInr: 145_000, variants: [{ priceInr: 2_000 }, {}] }), "₹1,45,000", "also when a size costs less");
});

test("without a price of its own, the lowest price among its sizes is named as the lowest", () => {
  assert.equal(line({ variants: [{ priceInr: 5_000 }, {}, { priceInr: 2_000 }] }), "From ₹2,000. Made to order.");
  assert.equal(line({ variants: [{ priceInr: 2_000 }] }), "From ₹2,000. Made to order.");
  assert.equal(line({ variants: [{ priceInr: 2_000 }] }), t.product.priceFrom.replace("{price}", "₹2,000"), "in the words of the dictionary");
  assert.match(line({ variants: [{ priceInr: 2_000 }] }, "hi"), /₹2,000/);
});

test("without any price it is Price on request", () => {
  assert.equal(line({ variants: [] }), "Price on request");
  assert.equal(line({ variants: [{}, {}] }), "Price on request");
  assert.equal(line({ priceInr: 0, variants: [{ priceInr: 0 }] }), "Price on request", "an unfinished draft in the preview is never shown at ₹0");
});

test("a size costs its own price, else the product's", () => {
  const shown = (variant: { priceInr?: number }, product: { priceInr?: number }) => priceText(variantPrice(variant, product), "en", t.common.priceOnRequest);
  assert.equal(shown({ priceInr: 2_000 }, { priceInr: 4_500 }), "₹2,000");
  assert.equal(shown({}, { priceInr: 4_500 }), "₹4,500");
  assert.equal(shown({}, {}), "Price on request");
});
