import assert from "node:assert/strict";
import { test } from "node:test";
import { eq, sql } from "drizzle-orm";
import sharp from "sharp";
import snapshot from "../../db/seed/catalogue.json" with { type: "json" };
import { neonExecutor } from "../../src/db/neon-executor";
import { activityLog, orderPhotos, orders, productFields, productVariants, storedFiles } from "../../src/db/schema";
import { seedProductsIfEmpty } from "../../src/db/seed";
import { historyLine } from "../../src/features/orders/agreed";
import { customOrderFields } from "../../src/features/orders/custom";
import { checkAddress, checkManualOrder, customPieceInWords, manualQuestions } from "../../src/features/orders/manual";
import { getOrderReceipt, saveManualOrder } from "../../src/features/orders/save";
import { answerName, checkOrder, variantField } from "../../src/features/orders/schema";
import { getOrder, listOrderPage, orderPhotoFile } from "../../src/features/orders/studio";
import type { CatalogueField } from "../../src/features/products/types";
import { privateStorageCapBytes } from "../../src/lib/storage";
import { url } from "../helpers/neon-database";
import { request, run } from "../helpers/next-server";
import { form, loseConnection, orderStudio, serverLog, testOrder } from "../helpers/orders";

const today = "2027-01-02";
const fields: CatalogueField[] = [
  { key: "use", type: "text", label: { en: "Where will it go?" }, options: [], required: true },
  { key: "finish", type: "select", label: { en: "Finish" }, options: [{ value: "matt", label: { en: "Matt" } }], required: true },
  { key: "matt_kind", type: "text", label: { en: "How matt?" }, options: [], required: true, visibleWhen: { field: "finish", value: "matt" } },
  { key: "city", type: "text", label: { en: "Delivery city" }, options: [], required: true },
  { key: "quantity", type: "number", label: { en: "Quantity" }, options: [], required: true, min: 1, max: 4 },
];
const variants = [{ id: "5b1f6f0e-6f0a-4c59-9d5e-0c3f1f6a7b11" }];
const piece = { custom: false, fields, variants };
const custom = { custom: true, fields: customOrderFields(), variants: [] };
const least = { name: " Test Customer One ", phone: "90000 00001", channel: "phone", consentNote: "Said yes on the phone on 1 January" };
const address = { addressLine1: "1 Test Road", addressLine2: "", city: "Surat", state: "Gujarat", pincode: "395007" };

test("an order added by hand needs a name, a phone number, how it came and how the customer agreed, and nothing else", () => {
  const checked = checkManualOrder(least, piece, today);
  assert.ok(checked.ok);
  assert.deepEqual(checked.order, { name: "Test Customer One", phone: "919000000001", email: undefined, neededBy: undefined, notes: "", addressLine1: "", addressLine2: "", city: "", state: "", pincode: "", quantity: 1, answers: [], channel: "phone", consentNote: "Said yes on the phone on 1 January", agreedPriceInr: null });
  const empty = checkManualOrder({}, piece, today);
  assert.deepEqual(empty, { ok: false, problems: { name: "Write the customer's name.", phone: "Write the customer's phone number.", channel: "Choose how the order came.", consentNote: "Write how the customer agreed to their details being kept." } });
  const inWords = checkManualOrder(least, custom, today);
  assert.deepEqual(inWords, { ok: false, problems: { [answerName(customPieceInWords)]: "Describe the piece in a few words." } });
  assert.ok(checkManualOrder({ ...least, [answerName(customPieceInWords)]: "A test tray" }, custom, today).ok);
});

test("what is filled in goes by the rules of the website's form", () => {
  const wrong: Record<string, string> = {
    name: "A",
    phone: "12345",
    email: "not-an-email",
    notes: "x".repeat(1201),
    neededBy: "2027-01-01",
    ...address,
    pincode: "39500",
    [answerName("use")]: "x".repeat(241),
    [answerName("finish")]: "made-up",
    [variantField]: "made-up",
  };
  const website = checkOrder({ ...wrong, consent: "yes", [answerName("quantity")]: "1" }, fields, today, variants);
  const manual = checkManualOrder({ ...least, ...wrong }, piece, today);
  assert.ok(!website.ok && !manual.ok);
  assert.deepEqual(Object.keys(manual.problems).sort(), Object.keys(website.problems).sort(), "the same fields are refused");
  assert.ok(Object.values(manual.problems).every((sentence) => /^(This|Write|Choose) .+\.$/.test(sentence)), JSON.stringify(manual.problems));

  const problemsOf = (change: Record<string, string>) => {
    const checked = checkManualOrder({ ...least, ...change }, piece, today);
    return checked.ok ? {} : checked.problems;
  };
  for (const quantity of ["0", "501", "2.5", "-1", "many"]) assert.deepEqual(problemsOf({ quantity }), { quantity: "Write a whole number from 1 to 500." }, quantity);
  assert.deepEqual(problemsOf({ quantity: "500" }), {}, "the product's own limit is for visitors");
  assert.deepEqual(Object.keys(problemsOf({ agreedPrice: "12.50" })), ["agreedPrice"]);
  assert.deepEqual(problemsOf({ channel: "post" }), { channel: "Choose how the order came." });
  assert.deepEqual(problemsOf({ consentNote: "ok" }), { consentNote: "This is too short." });
  assert.deepEqual(problemsOf({ consentNote: "x".repeat(301) }), { consentNote: "This is too long. Please shorten it." });

  // The same questions as in the shop, without those the form has a field of its own for.
  assert.deepEqual(manualQuestions(fields).map((field) => field.key), ["use", "finish", "matt_kind"]);
  const answered = checkManualOrder({ ...least, [answerName("finish")]: "matt", [answerName("matt_kind")]: "Very", [answerName("quantity")]: "9", quantity: "3", agreedPrice: "₹12,000", [variantField]: variants[0].id }, piece, today);
  assert.ok(answered.ok);
  assert.deepEqual([answered.order.answers, answered.order.quantity, answered.order.agreedPriceInr, answered.order.variantId], [[{ question: "Finish", answer: "Matt" }, { question: "How matt?", answer: "Very" }], 3, 12000, variants[0].id]);
  const unasked = checkManualOrder({ ...least, [answerName("matt_kind")]: "Not asked" }, piece, today);
  assert.ok(unasked.ok && unasked.order.answers.length === 0);
});

test("an address is there as a whole or not at all", () => {
  const sentence = "Fill in the whole address, or leave all of it empty.";
  const checked = checkManualOrder({ ...least, city: "Surat" }, piece, today);
  assert.deepEqual(checked, { ok: false, problems: { addressLine1: sentence, state: sentence, pincode: sentence } });
  assert.ok(checkManualOrder({ ...least, ...address }, piece, today).ok);
  assert.deepEqual(checkAddress({}, today, true), { ok: true, address: { addressLine1: "", addressLine2: "", city: "", state: "", pincode: "" } });
  const completing = checkAddress({}, today);
  const missing = "Please fill this in.";
  assert.deepEqual(completing, { ok: false, problems: { addressLine1: missing, city: missing, state: missing, pincode: missing } }, "when it is completed all of it must be there");
});

test("an order added by hand says so in Studio, and has no receipt", async () => {
  const { db, owner, helper } = await orderStudio();
  const added = { channel: "whatsapp" as const, consentNote: "Wrote yes on WhatsApp", agreedPriceInr: 7500 };
  assert.equal(await saveManualOrder(db, testOrder(), { by: helper, ...added }), undefined, "only the owner may");
  const code = (await saveManualOrder(db, testOrder({ quantity: 2, neededBy: "2027-02-01" }), { by: owner, ...added }))!;
  assert.match(code, /^RLA-[2-9A-HJ-NP-Z]{5}-[2-9A-HJ-NP-Z]{5}$/);
  const order = (await getOrder(db, owner, code))!;
  assert.deepEqual([order.source, order.channel, order.consentNote, order.status, order.priceInr, order.agreedPriceInr, order.addressMissing], ["manual", "whatsapp", "Wrote yes on WhatsApp", "new", null, 7500, false]);
  assert.deepEqual(order.events.map((event) => [historyLine(event, order).text, event.by]), [["Agreed price: ₹7,500 for the whole order", "Owner"], ["Order added by hand. It came by WhatsApp", "Owner"]]);
  assert.equal((await listOrderPage(db, owner)).orders[0].source, "manual");
  assert.equal(await getOrderReceipt(db, code), undefined, "nobody was given the address of a receipt");
  const [row] = await db.select({ consentAt: orders.consentAt }).from(orders);
  assert.equal(row.consentAt, null, "nobody ticked a box");
});

test("the form saves the order with its piece, answers and photos, and opens its page", async () => {
  const { db, owner, helper } = await orderStudio();
  await seedProductsIfEmpty(neonExecutor(url), snapshot);
  const [variant] = await db.insert(productVariants).values({ productId: "DP001", name: { en: "Large" }, priceInr: 90000 }).returning({ id: productVariants.id });
  Object.assign(request, { db, staff: owner });
  process.env.DATABASE_URL = url;
  const { createManualOrderAction, manualPieceAction } = await import("../../src/features/orders/studio-actions");

  const slug = "river-channel";
  const asked = (await run(() => manualPieceAction({ product: slug }))).answer!;
  assert.deepEqual([asked.id, asked.name, asked.variants], ["DP001", "River Channel", [{ id: variant.id, name: { en: "Large" }, priceInr: 90000 }]]);
  assert.ok(asked.fields.length > 0 && asked.fields.length < (await db.$count(productFields, eq(productFields.productId, "DP001"))), "the address, the date and the number have fields of their own");
  assert.deepEqual((await manualPieceAction({ product: "" }))?.fields.map((field) => field.key), ["kind", "idea", "size"]);
  assert.equal(await manualPieceAction({ product: "not-there" }), null);

  const jpeg = new Uint8Array(await sharp({ create: { width: 2400, height: 1200, channels: 3, background: "#123d32" } }).jpeg().toBuffer());
  const photo = () => new File([jpeg], "test.jpg", { type: "image/jpeg" });
  const question = asked.fields.find((field) => field.type === "text")!;
  const saved = await run(() => createManualOrderAction(form({ ...least, name: "Test \0Customer One", product: slug, variant: variant.id, quantity: "2", agreedPrice: "1,50,000", neededBy: "", email: "", notes: "", ...address, [answerName(question.key)]: "A test answer", photos: [photo(), photo()] })));
  const code = saved.to?.match(/^\/studio\/orders\/(RLA-.+)$/)?.[1] ?? "";
  const order = (await getOrder(db, owner, code))!;
  assert.deepEqual([order.customerName, order.productId, order.productName, order.variantName, order.priceInr, order.agreedPriceInr, order.quantity], ["Test Customer One", "DP001", "River Channel", "Large", null, 150000, 2]);
  assert.deepEqual(order.answers, [{ question: question.label.en, answer: "A test answer" }]);
  assert.equal(order.photos.length, 2);
  const file = await orderPhotoFile(db, owner, order.photos[0].id);
  assert.deepEqual([file?.contentType, (await sharp(file?.data).metadata()).width], ["image/webp", 1800], "the photos are made smaller and saved anew");
  assert.equal(await orderPhotoFile(db, helper, order.photos[0].id), undefined);
  assert.deepEqual((await db.select({ summary: activityLog.summary }).from(activityLog)), [{ summary: `Added order ${code} by hand` }]);

  // A custom piece in words, without an address.
  const other = await run(() => createManualOrderAction(form({ ...least, product: "", [answerName(customPieceInWords)]: "A tray with the test flowers" })));
  const made = (await getOrder(db, owner, other.to!.split("/").at(-1)!))!;
  assert.deepEqual([made.productId, made.productName, made.addressLines, made.addressMissing], [null, "Custom piece", [], true]);

  // What is wrong comes back by field, or as a whole, and nothing is saved.
  const before = await db.$count(orders);
  const refused = async (change: Parameters<typeof form>[0]) => (await run(() => createManualOrderAction(form({ ...least, product: slug, ...change })))).answer!;
  assert.deepEqual(await refused({ phone: "12" }), { error: "Some fields need another look. Each one is marked below.", problems: { phone: "Write a phone number of 10 to 15 digits." } });
  assert.match((await refused({ product: "not-there" })).error!, /not in the shop any more/);
  assert.equal((await refused({ photos: [photo(), photo(), photo(), photo()] })).error, "Add up to 3 photos.");
  assert.equal((await refused({ photos: [new File(["<svg/>"], "drawing.jpg", { type: "image/jpeg" })] })).error, "drawing.jpg is not a JPG, PNG or WebP picture. Choose another.");
  assert.equal((await refused({ photos: [new File([new Uint8Array(3 * 1024 * 1024 + 1)], "big.jpg")] })).error, "big.jpg is larger than 3 MB. Choose a smaller picture.");

  // The same cap as for the photos of visitors.
  await db.execute(sql`insert into ${storedFiles} ("key", "content_type", "bytes", "data") values ('test/full', 'image/webp', ${privateStorageCapBytes - 200}, ''::bytea)`);
  assert.match((await refused({ photos: [photo()] })).error!, /^There is no room left for these photos/);
  assert.equal(await db.$count(orders), before);
  assert.ok((await run(() => createManualOrderAction(form({ ...least, product: slug })))).to, "without photos it is saved all the same");

  // The answer is lost: it may be saved, so the owner is told to look first.
  loseConnection("insert into", { arrives: true });
  const told = await serverLog(async () => assert.match((await refused({ name: "Secret Test Customer" })).error!, /^It is not certain that this order was saved\. Look at the top of the order list/));
  assert.ok(!told.includes("Secret"), told);
  assert.equal(await db.$count(orders), before + 2);
  assert.equal(await db.$count(orderPhotos), 2);

  // Not for staff, and not without a login.
  request.staff = helper;
  assert.equal((await run(() => createManualOrderAction(form({ ...least, product: slug })))).to, "/studio");
  request.staff = undefined;
  assert.equal((await run(() => createManualOrderAction(form({ ...least, product: slug })))).answer, undefined);
  assert.equal(await db.$count(orders), before + 2);
});

test("the address is completed by its own form, once", async () => {
  const { db, owner } = await orderStudio();
  Object.assign(request, { db, staff: owner });
  const { completeAddressAction } = await import("../../src/features/orders/studio-actions");
  const empty = { addressLine1: "", city: "", state: "", pincode: "" };
  const code = (await saveManualOrder(db, testOrder(empty), { by: owner, channel: "visit", consentNote: "Agreed in the test", agreedPriceInr: null }))!;
  const short = await completeAddressAction(form({ orderCode: code, ...address, pincode: "3950" }));
  assert.deepEqual(short.problems, { pincode: "Write the 6-digit PIN code." });
  assert.deepEqual(await completeAddressAction(form({ orderCode: code, ...address })), { done: "Address saved." });
  assert.match((await completeAddressAction(form({ orderCode: code, ...address, city: "Another Town" }))).error!, /^This order has an address already/);
  assert.deepEqual((await getOrder(db, owner, code))?.addressLines, ["1 Test Road", "Surat, Gujarat 395007"]);
  assert.ok((await db.select().from(activityLog)).every((line) => !/Test Road|Surat|395007/.test(line.summary)));
});
