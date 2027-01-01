import assert from "node:assert/strict";
import { test } from "node:test";
import { buildOrderMessage, buildWhatsAppUrl, type OrderSummary } from "../../src/features/orders/whatsapp";

const order: OrderSummary = {
  orderCode: "RLA-1042",
  productName: "Ocean wave wall clock",
  priceInr: 125000,
  customization: "Gold flakes, name 'Asha & Ravi'",
  neededBy: "2027-02-14",
  customerName: "Asha Patel",
  phone: "919876543210",
  addressLines: ["12 Lake Road", "", "Surat", "Gujarat 395007"],
  photoCount: 2,
  studioUrl: "https://example.com/studio/orders/RLA-1042",
};

test("message carries every order detail", () => {
  const message = buildOrderMessage(order);
  assert.match(message, /New order RLA-1042/);
  assert.match(message, /Product: Ocean wave wall clock/);
  assert.match(message, /Price: ₹1,25,000/);
  assert.match(message, /Customization: Gold flakes, name 'Asha & Ravi'/);
  assert.match(message, /Needed by: 14 February 2027/);
  assert.match(message, /Address: 12 Lake Road, Surat, Gujarat 395007/);
  assert.match(message, /Photos attached to the order: 2/);
  assert.match(message, /studio\/orders\/RLA-1042/);
});

test("the size or option ordered has its own line, under the product", () => {
  assert.doesNotMatch(buildOrderMessage(order), /Size or option/, "a product without variants has no such line");
  const lines = buildOrderMessage({ ...order, variantName: "Large, 60 cm" }).split("\n");
  assert.deepEqual(lines.slice(2, 5), ["Product: Ocean wave wall clock", "Size or option: Large, 60 cm", "Price: ₹1,25,000"]);
});

test("missing optional details get a clear fallback", () => {
  const message = buildOrderMessage({
    ...order,
    priceInr: undefined,
    customization: "  ",
    neededBy: undefined,
    studioUrl: undefined,
  });
  assert.match(message, /Price: To be confirmed/);
  assert.match(message, /Customization: None/);
  assert.match(message, /Needed by: No date given/);
  assert.doesNotMatch(message, /Open in Studio/);
});

test("link is a wa.me link with the message safely encoded", () => {
  const url = new URL(buildWhatsAppUrl("+91 98765-43210", buildOrderMessage(order)));
  assert.equal(url.origin + url.pathname, "https://wa.me/919876543210");
  assert.equal(url.searchParams.get("text"), buildOrderMessage(order));
});

test("a number that is too short is rejected", () => {
  assert.throws(() => buildWhatsAppUrl("98765", "hi"));
});
