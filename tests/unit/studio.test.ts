import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import sharp from "sharp";
import { neonExecutor } from "../../src/db/neon-executor";
import { seedContentIfMissing, seedProductsIfEmpty } from "../../src/db/seed";
import { loadPages } from "../../src/features/content/load";
import { listContent, setContentStatus, updateFaq } from "../../src/features/content/studio";
import { preparePhoto } from "../../src/features/media/images";
import { saveOrder, type NewOrder } from "../../src/features/orders/save";
import { addOrderNote, assignOrder, changeOrderStatus, dueFollowUps, finishFollowUp, getOrder, listOrders, needsReason, orderPhotoFile, studioCounts } from "../../src/features/orders/studio";
import { checkReview } from "../../src/features/reviews/schema";
import { loadApprovedReviews, savePendingReview } from "../../src/features/reviews/store";
import { listReviews, reviewPhotoFile, setReviewStatus } from "../../src/features/reviews/studio";
import { readSettings, saveSettings, settingsSchema } from "../../src/features/settings/studio";
import { createFirstOwner, createPasswordLink, logIn, redeemPasswordLink } from "../../src/features/staff/store";
import { createNeonTestDatabase } from "../helpers/neon-database";

const url = "postgres://test:test@localhost:4444/test";
const read = (name: string) => JSON.parse(readFileSync(`db/seed/${name}.json`, "utf8"));

async function studio() {
  const { db } = await createNeonTestDatabase();
  await seedProductsIfEmpty(neonExecutor(url), read("catalogue"));
  await createFirstOwner(db, { login: "owner@example.com", name: "Owner", password: "a long owner password 1" });
  const owner = await logIn(db, "owner@example.com", "a long owner password 1", "v");
  assert.ok(owner.ok);
  const invite = await createPasswordLink(db, owner.staff, { kind: "account", login: "helper@example.com", name: "Helper" });
  assert.ok(invite && (await redeemPasswordLink(db, invite, "helper password 12345")));
  const helper = await logIn(db, "helper@example.com", "helper password 12345", "v");
  assert.ok(helper.ok);
  const photo = await preparePhoto(await sharp({ create: { width: 300, height: 200, channels: 3, background: "#123d32" } }).jpeg().toBuffer());
  assert.ok(photo);
  const order = (name: string): NewOrder => ({
    name,
    phone: "919876543210",
    addressLine1: "12 Lake Road",
    addressLine2: "",
    city: "Surat",
    state: "Gujarat",
    pincode: "395007",
    notes: "",
    quantity: 1,
    answers: [{ question: "Colour direction", answer: "Deep green" }],
    productId: "DP001",
    productName: "River Channel",
    priceInr: null,
    locale: "en",
    photos: [photo],
  });
  return { db, owner: owner.staff, helper: helper.staff, first: await saveOrder(db, order("Asha Patel")), second: await saveOrder(db, order("Ravi Shah")) };
}

test("staff see only the orders assigned to them; the owner sees all", async () => {
  const { db, owner, helper, first, second } = await studio();
  assert.equal((await listOrders(db, owner)).length, 2);
  assert.deepEqual(await listOrders(db, helper), []);
  assert.equal(await getOrder(db, helper, first), undefined);
  assert.equal(await addOrderNote(db, helper, first, "Not mine"), false);
  assert.equal(await changeOrderStatus(db, helper, first, "confirmed", ""), "unknown");

  assert.equal(await assignOrder(db, owner, first, helper.id), true);
  assert.deepEqual((await listOrders(db, helper)).map((order) => order.orderCode), [first]);
  const seen = await getOrder(db, helper, first);
  assert.ok(seen && seen.assignedName === "Helper" && seen.photos.length === 1);
  assert.ok(await orderPhotoFile(db, helper, seen.photos[0].id), "the photo of an assigned order can be opened");
  const other = await getOrder(db, owner, second);
  assert.ok(other);
  assert.equal(await orderPhotoFile(db, helper, other.photos[0].id), undefined, "but not the photo of someone else's order");
  assert.equal(await orderPhotoFile(db, owner, "not-an-id"), undefined);

  assert.deepEqual((await listOrders(db, owner, { search: "ravi" })).map((order) => order.customerName), ["Ravi Shah"]);
  assert.equal((await listOrders(db, owner, { search: first.toLowerCase() })).length, 1);
  assert.equal((await listOrders(db, owner, { search: "98765 43210" })).length, 2);
  assert.equal((await listOrders(db, owner, { status: "making" })).length, 0);
  assert.equal((await listOrders(db, owner, { status: "open" })).length, 2);
});

test("status changes are written to the history, and going back or cancelling needs a reason", async () => {
  const { db, owner, first } = await studio();
  assert.equal(needsReason("new", "confirmed"), false);
  assert.equal(needsReason("making", "confirmed"), true);
  assert.equal(needsReason("new", "cancelled"), true);
  assert.equal(needsReason("cancelled", "new"), true);

  assert.equal(await changeOrderStatus(db, owner, first, "new", ""), "same");
  assert.equal(await changeOrderStatus(db, owner, first, "confirmed", ""), "done");
  assert.equal(await changeOrderStatus(db, owner, first, "making", ""), "done");
  assert.equal(await changeOrderStatus(db, owner, first, "confirmed", ""), "reasonNeeded");
  assert.equal(await changeOrderStatus(db, owner, first, "confirmed", "Customer changed the size"), "done");
  assert.equal(await changeOrderStatus(db, owner, first, "cancelled", " "), "reasonNeeded");
  assert.equal(await changeOrderStatus(db, owner, first, "cancelled", "Customer cancelled before work began"), "done");

  const order = await getOrder(db, owner, first);
  assert.ok(order && order.status === "cancelled" && order.closedAt, "closing sets the closed date");
  assert.deepEqual(order.events.map((event) => event.toStatus).reverse(), ["new", "confirmed", "making", "confirmed", "cancelled"]);
  assert.equal(order.events[0].reason, "Customer cancelled before work began");
  assert.equal(order.events[0].by, "Owner");
  assert.deepEqual(order.answers, [{ question: "Colour direction", answer: "Deep green" }], "the customer's brief is untouched");

  assert.equal(await changeOrderStatus(db, owner, first, "new", "Reopened at the customer's request"), "done");
  assert.equal((await getOrder(db, owner, first))?.closedAt, null);
});

test("notes, follow-ups and the dashboard counts", async () => {
  const { db, owner, helper, first } = await studio();
  assert.deepEqual(await studioCounts(db, owner, "2027-01-10"), { newOrders: 2, openOrders: 2, followUpsDue: 0, pendingReviews: 0 });
  assert.equal(await addOrderNote(db, owner, first, "Call about the colour", "2027-01-05"), true);
  assert.equal(await addOrderNote(db, owner, first, "Later", "2027-02-01"), true);
  assert.equal((await studioCounts(db, owner, "2027-01-10")).followUpsDue, 1);
  assert.equal((await studioCounts(db, helper, "2027-01-10")).followUpsDue, 0, "staff do not see follow-ups of orders that are not theirs");
  const [due] = await dueFollowUps(db, owner, "2027-01-10");
  assert.equal(due.body, "Call about the colour");
  assert.equal(await finishFollowUp(db, helper, due.noteId), false);
  assert.equal(await finishFollowUp(db, owner, due.noteId), true);
  assert.equal((await studioCounts(db, owner, "2027-01-10")).followUpsDue, 0);
  assert.equal((await getOrder(db, owner, first))?.staffNotes.length, 2);
});

test("a review appears on the site only after the owner approves it", async () => {
  const { db, owner } = await studio();
  const checked = checkReview({ rating: "5", name: "Asha", body: "It sits in our hall and everyone asks about it.", consent: "yes" });
  assert.ok(checked.ok);
  const photo = await preparePhoto(await sharp({ create: { width: 200, height: 200, channels: 3, background: "#c9a879" } }).png().toBuffer());
  await savePendingReview(db, "DP001", checked.review, "en", photo ?? undefined);
  assert.equal((await studioCounts(db, owner, "2027-01-10")).pendingReviews, 1);
  const [review] = await listReviews(db);
  assert.ok(review.status === "pending" && review.hasPhoto && review.productName.en === "River Channel");
  assert.ok(await reviewPhotoFile(db, review.id));

  assert.equal(await setReviewStatus(db, owner, review.id, "approved"), true);
  assert.equal((await loadApprovedReviews(db, "DP001")).length, 1);
  assert.equal(await setReviewStatus(db, owner, review.id, "hidden"), true);
  assert.equal((await loadApprovedReviews(db, "DP001")).length, 0);
  assert.equal(await setReviewStatus(db, owner, "00000000-0000-0000-0000-000000000000", "approved"), false);
});

test("content is published by the owner, a policy takes its date then, and settings are saved", async () => {
  const { db } = await studio();
  const content = (name: string) => JSON.parse(readFileSync(`db/seed/content/${name}.json`, "utf8"));
  await seedContentIfMissing(neonExecutor(url), { faqs: content("faqs"), journal: content("journal"), pages: content("pages"), settings: content("settings") });
  const all = await listContent(db);
  assert.deepEqual([all.filter((row) => row.kind === "page").length, all.filter((row) => row.kind === "faq").length, all.filter((row) => row.kind === "post").length], [7, 120, 120]);
  assert.ok(all.every((row) => row.status === "draft"));

  assert.equal(await setContentStatus(db, "page", ["privacy", "about", "no-such-page"], "published", "2027-01-15"), 2);
  const pages = await loadPages(db);
  assert.deepEqual(
    ["privacy", "about", "terms"].map((slug) => { const page = pages.find((candidate) => candidate.slug === slug); return [page?.status, page?.effectiveOn]; }),
    [["published", "2027-01-15"], ["published", undefined], ["draft", undefined]],
  );
  const faq = all.find((row) => row.kind === "faq")!;
  assert.equal(await setContentStatus(db, "faq", [faq.slug], "published", "2027-01-15"), 1);
  assert.equal(await updateFaq(db, faq.slug, { question: " A new question? ", answer: "A new answer." }), true);
  const changed = (await listContent(db)).find((row) => row.kind === "faq" && row.slug === faq.slug);
  assert.deepEqual([changed?.title.en, changed?.status], ["A new question?", "published"]);

  const before = await readSettings(db);
  assert.equal(before.instagram, "https://www.instagram.com/resinriva/");
  const parsed = settingsSchema.safeParse({ ...before, whatsapp: "+91 83204 04132", hours: "", instagram: "" });
  assert.ok(parsed.success);
  await saveSettings(db, parsed.data);
  const after = await readSettings(db);
  assert.deepEqual([after.whatsapp, after.hours, after.instagram, after.replyTime], ["918320404132", "", "", before.replyTime]);
  assert.equal(settingsSchema.safeParse({ ...before, mapUrl: "javascript:alert(1)" }).success, false);
  assert.equal(settingsSchema.safeParse({ ...before, whatsapp: "12345" }).success, false);
});
