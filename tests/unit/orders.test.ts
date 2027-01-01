import assert from "node:assert/strict";
import { test } from "node:test";
import sharp from "sharp";
import { orders, storedFiles } from "../../src/db/schema";
import { preparePhoto } from "../../src/features/media/images";
import { isOrderCode, newOrderCode } from "../../src/features/orders/code";
import { getOrderReceipt, saveOrder, type NewOrder } from "../../src/features/orders/save";
import { answerName, asksSomethingNew, checkOrder, normalizePhone, shownField, todayInIndia, variantField } from "../../src/features/orders/schema";
import type { CatalogueField } from "../../src/features/products/types";
import { countAttempt, visitorKey } from "../../src/lib/rate-limit";
import { readFile, storedBytes } from "../../src/lib/storage";
import { createNeonTestDatabase } from "../helpers/neon-database";

const fields: CatalogueField[] = [
  { key: "use", type: "text", label: { en: "Where will it go?" }, options: [], required: true },
  {
    key: "size",
    type: "select",
    label: { en: "Dimensions" },
    options: [
      { value: "as-shown", label: { en: "As shown" } },
      { value: "own", label: { en: "I have dimensions" } },
    ],
    required: true,
  },
  { key: "size_detail", type: "text", label: { en: "Your dimensions" }, options: [], required: true, visibleWhen: { field: "size", value: "own" } },
  { key: "quantity", type: "number", label: { en: "Quantity" }, options: [], required: true, min: 1, max: 500 },
];

const good = {
  name: "  Asha Patel ",
  phone: "98765 43210",
  email: "",
  addressLine1: "12 Lake Road",
  addressLine2: "",
  city: "Surat",
  state: "Gujarat",
  pincode: "395007",
  notes: "Deep green, please.",
  neededBy: "2027-02-01",
  consent: "yes",
  [answerName("use")]: "Dining room",
  [answerName("size")]: "as-shown",
  [answerName("quantity")]: "2",
};
const today = "2027-01-01";

test("a complete order passes and is tidied", () => {
  const result = checkOrder(good, fields, today);
  assert.ok(result.ok);
  assert.equal(result.order.name, "Asha Patel");
  assert.equal(result.order.phone, "919876543210", "a 10-digit number gets 91");
  assert.equal(result.order.quantity, 2);
  assert.equal(result.order.email, undefined);
  assert.deepEqual(
    result.order.answers,
    [
      { question: "Where will it go?", answer: "Dining room" },
      { question: "Dimensions", answer: "As shown" },
    ],
    "answers keep the order of the questions, with the choice's words",
  );
  const covered: CatalogueField[] = [...fields, { key: "city", type: "text", label: { en: "Delivery city" }, options: [], required: true }];
  assert.ok(checkOrder(good, covered, today).ok, "a question the delivery step already asks is not asked twice");
});

test("each rule of the order form is enforced", () => {
  const problemsOf = (change: Record<string, string>) => {
    const result = checkOrder({ ...good, ...change }, fields, today);
    return result.ok ? {} : result.problems;
  };
  assert.deepEqual(problemsOf({ name: "A" }), { name: "tooShort" });
  assert.deepEqual(problemsOf({ name: "" }), { name: "required" });
  assert.deepEqual(problemsOf({ phone: "12345" }), { phone: "phone" });
  assert.deepEqual(problemsOf({ email: "not-an-email" }), { email: "email" });
  assert.deepEqual(problemsOf({ pincode: "39500" }), { pincode: "pincode" });
  assert.deepEqual(problemsOf({ neededBy: "2026-12-31" }), { neededBy: "datePast" });
  assert.deepEqual(problemsOf({ neededBy: today }), {}, "today is allowed");
  assert.deepEqual(problemsOf({ consent: "" }), { consent: "consent" });
  assert.deepEqual(problemsOf({ notes: "x".repeat(1201) }), { notes: "tooLong" });
  assert.deepEqual(problemsOf({ [answerName("use")]: "" }), { [answerName("use")]: "required" });
  assert.deepEqual(problemsOf({ [answerName("use")]: "x".repeat(241) }), { [answerName("use")]: "tooLong" });
  assert.deepEqual(problemsOf({ [answerName("size")]: "made-up" }), { [answerName("size")]: "choice" });
  assert.deepEqual(problemsOf({ [answerName("quantity")]: "0" }), { [answerName("quantity")]: "number" });
  assert.deepEqual(problemsOf({ [answerName("quantity")]: "501" }), { [answerName("quantity")]: "number" });
  assert.deepEqual(problemsOf({ [answerName("quantity")]: "2.5" }), { [answerName("quantity")]: "number" });
  // A follow-up question is asked only when its condition is met.
  assert.deepEqual(problemsOf({ [answerName("size")]: "own" }), { [answerName("size_detail")]: "required" });
  assert.deepEqual(problemsOf({ [answerName("size_detail")]: "ignored when not asked" }), {});
});

test("a product with sizes or options is ordered as one of them", () => {
  const variants = [{ id: "5b1f6f0e-6f0a-4c59-9d5e-0c3f1f6a7b11" }, { id: "0d9a7c2e-3b44-4f0e-8a51-7e2b9c4d6f22" }];
  const problemsOf = (chosen?: string) => {
    const result = checkOrder(chosen === undefined ? good : { ...good, [variantField]: chosen }, fields, today, variants);
    return result.ok ? {} : result.problems;
  };
  assert.deepEqual(problemsOf(), { [variantField]: "required" });
  assert.deepEqual(problemsOf("  "), { [variantField]: "required" });
  assert.deepEqual(problemsOf("made-up"), { [variantField]: "choice" }, "only a variant of this product can be chosen");

  const chosen = checkOrder({ ...good, [variantField]: ` ${variants[1].id} ` }, fields, today, variants);
  assert.ok(chosen.ok);
  assert.equal(chosen.order.variantId, variants[1].id);

  // A product without variants is ordered as before, whatever the browser sends.
  const plain = checkOrder({ ...good, [variantField]: variants[0].id }, fields, today);
  assert.ok(plain.ok);
  assert.equal("variantId" in plain.order, false);
});

test("an order never holds more than 500 pieces, whatever a product's quantity question allows", () => {
  const generous: CatalogueField[] = fields.map((field) => (field.key === "quantity" ? { ...field, min: 0, max: 100_000 } : field));
  const quantityOf = (value: string) => {
    const result = checkOrder({ ...good, [answerName("quantity")]: value }, generous, today);
    return result.ok ? result.order.quantity : result.problems;
  };
  assert.equal(quantityOf("500"), 500);
  assert.deepEqual(quantityOf("501"), { [answerName("quantity")]: "number" });
  assert.deepEqual(quantityOf("0"), { [answerName("quantity")]: "number" });
});

test("a form that was open while the product changed is told so", () => {
  const variants = [{ id: "5b1f6f0e-6f0a-4c59-9d5e-0c3f1f6a7b11" }];
  const finish: CatalogueField = { key: "finish", type: "select", label: { en: "Finish" }, options: [{ value: "matt", label: { en: "Matt" } }], required: true };
  const shown = fields.map((field) => field.key).join(" ");
  /** Whether the customer must load the form again, or can put right what is marked. */
  const isNew = (sent: Record<string, string>, asked: CatalogueField[] = fields, sizes: { id: string }[] = []) => {
    const checked = checkOrder(sent, asked, today, sizes);
    assert.ok(!checked.ok);
    return asksSomethingNew(sent, checked.problems);
  };
  // The product has got its first sizes, or a new question that must be answered: the open form shows neither.
  assert.equal(isNew({ ...good, [shownField]: shown }, fields, variants), true);
  assert.equal(isNew({ ...good, [shownField]: shown }, [...fields, finish]), true);
  // What the form does show is marked there, as ever.
  assert.equal(isNew({ ...good, [shownField]: `${shown} finish` }, [...fields, finish]), false, "a question that was left empty");
  assert.equal(isNew({ ...good, [shownField]: shown, [variantField]: "" }, fields, variants), false, "a size that was not chosen");
  assert.equal(isNew({ ...good, [shownField]: shown, phone: "12" }), false);
  assert.equal(isNew(good, [...fields, finish]), false, "a form from before this list was sent is answered as before");
});

test("phone numbers and dates are read the Indian way", () => {
  assert.equal(normalizePhone("+91 98765-43210"), "919876543210");
  assert.equal(normalizePhone("098765 43210"), "919876543210");
  assert.equal(normalizePhone("+44 20 7946 0958"), "442079460958");
  assert.equal(todayInIndia(new Date("2026-12-31T19:00:00Z")), "2027-01-01", "it is already tomorrow in India");
});

test("order IDs are random and well formed", () => {
  const codes = new Set(Array.from({ length: 500 }, newOrderCode));
  assert.equal(codes.size, 500);
  assert.ok([...codes].every(isOrderCode));
  assert.equal(isOrderCode("RLA-00000-00000"), false);
});

const picture = (width: number, height: number, format: "jpeg" | "png" | "gif") =>
  sharp({ create: { width, height, channels: 3, background: "#123d32" } }).toFormat(format).toBuffer();

test("a reference photo is checked by its contents, shrunk and re-saved", async () => {
  const large = await preparePhoto(await picture(3000, 2000, "jpeg"));
  assert.deepEqual({ type: large?.contentType, width: large?.width, height: large?.height }, { type: "image/webp", width: 1800, height: 1200 });
  const small = await preparePhoto(await picture(400, 300, "png"));
  assert.equal(small?.width, 400, "a small picture is not enlarged");
  assert.equal(await preparePhoto(await picture(10, 10, "gif")), null, "only JPG, PNG and WebP");
  assert.equal(await preparePhoto(Buffer.from("<script>alert(1)</script>")), null, "a file that is not a picture");

  // Some phones write a few bytes too many into a photo, which nobody can see. A photo that was cut off is another matter.
  const photo = await sharp({ create: { width: 800, height: 800, channels: 3, background: "#000", noise: { type: "gaussian", mean: 128, sigma: 40 } } }).jpeg().toBuffer();
  const pixelsBegin = photo.indexOf(Buffer.from([0xff, 0xda]));
  const faulty = Buffer.concat([photo.subarray(0, pixelsBegin), Buffer.from([1, 2, 3]), photo.subarray(pixelsBegin)]);
  await assert.rejects(sharp(faulty).webp().toBuffer(), /extraneous bytes/, "the fault is a real one");
  assert.equal((await preparePhoto(faulty))?.width, 800);
  assert.equal(await preparePhoto(photo.subarray(0, photo.length / 2)), null);
});

test("an order, its photos and its history are saved together and read back", async () => {
  const { db } = await createNeonTestDatabase();
  const checked = checkOrder(good, fields, today);
  assert.ok(checked.ok);
  const photo = await preparePhoto(await picture(600, 400, "jpeg"));
  assert.ok(photo);
  const order: NewOrder = { ...checked.order, productId: null, productName: "Custom piece", priceInr: null, locale: "en", photos: [photo, photo] };

  const code = await saveOrder(db, order);
  const receipt = await getOrderReceipt(db, code);
  assert.ok(receipt);
  assert.deepEqual(
    { status: receipt.status, name: receipt.name, quantity: receipt.quantity, photoCount: receipt.photoCount, neededBy: receipt.neededBy, address: receipt.addressLines },
    { status: "new", name: "Asha Patel", quantity: 2, photoCount: 2, neededBy: "2027-02-01", address: ["12 Lake Road", "", "Surat, Gujarat 395007"] },
  );
  assert.equal(receipt.detailsShown, true);
  assert.equal((await getOrderReceipt(db, code, new Date(Date.now() + 25 * 3_600_000)))?.detailsShown, false, "after a day the receipt hides personal details");
  assert.equal(await getOrderReceipt(db, "RLA-22222-22222"), undefined);
  assert.equal(await getOrderReceipt(db, "'; drop table orders; --"), undefined);

  // The photo's bytes survive the trip through the database unchanged.
  const [stored] = await db.select({ key: storedFiles.key }).from(storedFiles).limit(1);
  const file = await readFile(db, stored.key);
  assert.ok(file && file.data.equals(photo.data) && file.contentType === "image/webp");
  assert.equal(await storedBytes(db), photo.data.length * 2);

  // If any part cannot be saved, nothing is: no order, and no stray photo.
  await assert.rejects(saveOrder(db, { ...order, quantity: 501 }));
  assert.equal((await db.select().from(orders)).length, 1);
  assert.equal(await storedBytes(db), photo.data.length * 2);
});

test("attempts are counted per visitor and per hour", async () => {
  const { db } = await createNeonTestDatabase();
  const visitor = visitorKey("203.0.113.7", "secret");
  assert.equal(visitor.length, 32);
  assert.notEqual(visitor, visitorKey("203.0.113.8", "secret"));
  const at = new Date("2027-01-01T10:05:00Z");
  const counts = [];
  for (let attempt = 0; attempt < 7; attempt += 1) counts.push(await countAttempt(db, "order", visitor, at));
  assert.deepEqual(counts, [1, 2, 3, 4, 5, 6, 7]);
  assert.equal(await countAttempt(db, "order", visitorKey("203.0.113.8", "secret"), at), 1, "another visitor has their own count");
  assert.equal(await countAttempt(db, "review", visitor, at), 1, "another kind of attempt has its own count");
  assert.equal(await countAttempt(db, "order", visitor, new Date("2027-01-01T11:00:00Z")), 1, "the next hour starts again");
});

test("a review is checked, saved as pending and shown only once approved", async () => {
  const { checkReview, averageRating } = await import("../../src/features/reviews/schema");
  const { loadApprovedReviews, savePendingReview } = await import("../../src/features/reviews/store");
  const { reviews } = await import("../../src/db/schema");
  const { seedProductsIfEmpty } = await import("../../src/db/seed");
  const { neonExecutor } = await import("../../src/db/neon-executor");
  const { readFileSync } = await import("node:fs");

  const goodReview = { rating: "5", name: "Asha", body: "It sits in our hall and everyone asks about it.", consent: "yes" };
  assert.ok(checkReview(goodReview).ok);
  const problems = (change: Record<string, string>) => {
    const result = checkReview({ ...goodReview, ...change });
    return result.ok ? {} : result.problems;
  };
  assert.deepEqual(problems({ rating: "6" }), { rating: "rating" });
  assert.deepEqual(problems({ rating: "" }), { rating: "rating" });
  assert.deepEqual(problems({ body: "Nice" }), { body: "tooShort" });
  assert.deepEqual(problems({ name: "" }), { name: "required" });
  assert.deepEqual(problems({ consent: "" }), { consent: "consent" });
  assert.equal(averageRating([5, 4, 4]), 4.3);
  assert.equal(averageRating([]), 0);

  const { db } = await createNeonTestDatabase();
  await seedProductsIfEmpty(neonExecutor("postgres://test:test@localhost:4444/test"), JSON.parse(readFileSync("db/seed/catalogue.json", "utf8")));
  const checked = checkReview(goodReview);
  assert.ok(checked.ok);
  const photo = await preparePhoto(await picture(500, 500, "png"));
  await savePendingReview(db, "DP001", checked.review, "en", photo ?? undefined);
  assert.deepEqual(await loadApprovedReviews(db, "DP001"), [], "a pending review is not shown");
  assert.equal(await storedBytes(db), photo?.data.length, "its photo is kept privately");

  await db.update(reviews).set({ status: "approved" });
  const shown = await loadApprovedReviews(db, "DP001");
  assert.deepEqual(shown.map((review) => [review.rating, review.authorName]), [[5, "Asha"]]);
  await db.update(reviews).set({ status: "hidden" });
  assert.deepEqual(await loadApprovedReviews(db, "DP001"), [], "a hidden review is not shown");
});
