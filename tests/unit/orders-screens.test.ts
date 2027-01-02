import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { AppRouterContext, type AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { neonExecutor } from "../../src/db/neon-executor";
import { products, reviews } from "../../src/db/schema";
import { seedProductsIfEmpty } from "../../src/db/seed";
import { findCustomer } from "../../src/features/orders/privacy";
import { todayInIndia } from "../../src/features/orders/schema";
import { openSearch, sealSearch } from "../../src/features/orders/search";
import { addOrderNote, changeOrderStatus, getBoard, getOrder, listOrderPage, recordApproval } from "../../src/features/orders/studio";
import { url } from "../helpers/neon-database";
import { request, run } from "../helpers/next-server";
import { form, orderStudio, placeOrder } from "../helpers/orders";

/* What the screens of Studio's orders and reviews say where a wrong or a missing word would mislead. Every customer is made up. */

const noRouter = { push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} } as unknown as AppRouterInstance;
const draw = (node: ReactNode) => renderToStaticMarkup(createElement(AppRouterContext.Provider, { value: noRouter }, node)).replaceAll("&#x27;", "'").replaceAll("&quot;", '"').replaceAll("&amp;", "&");
const wordsOf = (node: ReactNode) => draw(node).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

test("a reason says what it is for, and a cancelled order taken straight into the work names what is not approved", async () => {
  const { priceIsKnown, reasonHint } = await import("../../src/components/studio/orders/order/next-words");
  const open = ["spelling", "price"] as const;
  assert.equal(reasonHint("reopen", "making", open), "Needed because a cancelled order is taken up again. Not approved yet: spelling and price. It is kept in the history.");
  assert.match(reasonHint("reopen", "delivered", open), /Not approved yet: spelling and price\./);
  for (const to of ["new", "confirmed"] as const) assert.doesNotMatch(reasonHint("reopen", to, open), /approved/, "no work begins there");
  assert.doesNotMatch(reasonHint("reopen", "making", []), /approved/);
  assert.doesNotMatch(reasonHint("back", "making", open), /approved/, "the work had begun already");
  assert.match(reasonHint("approval", "shipped", open), /^Needed because work begins before the customer approved everything\. Not approved yet: spelling and price\./);
  assert.deepEqual([priceIsKnown({ agreedPriceInr: null, shown: null }), priceIsKnown({ agreedPriceInr: 1, shown: null }), priceIsKnown({ agreedPriceInr: null, shown: "₹4,500" })], [false, true, true]);
});

test("a search on the board never says that an order is not there when it is only in the list", async () => {
  const { NoOrders } = await import("../../src/components/studio/orders/list/orders-head");
  const { db, owner } = await orderStudio();
  const { code } = await placeOrder(db, { name: "Test Customer Cancelled" });
  await changeOrderStatus(db, owner, code, "cancelled", "A test reason");
  const search = "customer cancelled";
  assert.ok((await getBoard(db, owner, { search }, "2027-01-02")).every((column) => column.total === 0));
  assert.equal((await listOrderPage(db, owner, { search })).total, 1);

  const at = { view: "board", search, sealed: sealSearch(search, owner.id), status: "", page: 1 } as const;
  const none = draw(createElement(NoOrders, { at, owner: true }));
  assert.match(none, /No order on the board matches\. Cancelled orders, and those delivered more than 30 days ago, are only in the list\./);
  const [, q] = none.match(/href="\/studio\/orders\?q=([^"&]+)"/) ?? [];
  assert.equal(openSearch(q, owner.id), search, "the link takes the search along to the list");
  assert.match(wordsOf(createElement(NoOrders, { at: { ...at, search: "", sealed: "" }, owner: false })), /None of your orders is on the board just now\..*Open the list/);
  assert.match(wordsOf(createElement(NoOrders, { at: { ...at, view: "list" }, owner: true })), /No order matches\. Try fewer words\./);
  assert.match(wordsOf(createElement(NoOrders, { at: { ...at, view: "list", search: "", sealed: "" }, owner: false })), /No order is assigned to you just now\./);
  assert.match(wordsOf(createElement(NoOrders, { at: { ...at, search: "", sealed: "" }, owner: true })), /No open orders\..*Add one by hand/);
});

test("before customers' data is deleted, a shared phone is warned of and the day of the request is looked at as the server does", async () => {
  const { askedOnProblem, directFirst, lookAtTheName, yearBefore } = await import("../../src/components/studio/orders/privacy/privacy-words");
  const { deleteOnRequestAction } = await import("../../src/features/orders/privacy-actions");
  const { db, owner } = await orderStudio();
  Object.assign(request, { db, staff: owner });
  const email = "test.daughter@example.com";
  const mother = await placeOrder(db, { name: "Test Customer Mother" }, new Date("2026-10-01T05:00:00Z"));
  const daughter = await placeOrder(db, { name: "Test Customer Daughter", email }, new Date("2026-10-02T05:00:00Z"));
  const other = await placeOrder(db, { name: " test customer  DAUGHTER", email, phone: "919000000002" }, new Date("2026-10-03T05:00:00Z"));
  const found = async (search: string) => directFirst((await findCustomer(db, owner, search))!);

  const byPhone = await found("90000 00001");
  assert.deepEqual(byPhone.map((line) => line.id), [daughter.id, mother.id, other.id], "what was searched for stands first, the newest on top");
  assert.deepEqual(byPhone.map((line) => lookAtTheName(line, byPhone)?.split(".")[0]), ["These orders carry more than one name", "These orders carry more than one name", "Found by the same phone or email"]);
  const byCode = await found(mother.code);
  assert.equal(byCode[0].id, mother.id, "opened from an order, that order stands first");
  const sameName = byPhone.filter((line) => line.id !== mother.id);
  assert.equal(lookAtTheName(sameName[0], sameName), null, "the same name in other letters is one name");

  // The two rules agree: what the field lets through is taken by the server, and the other way round.
  await changeOrderStatus(db, owner, mother.code, "cancelled", "A test reason");
  const today = todayInIndia();
  const dayAfter = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
  for (const askedOn of ["", dayAfter(today, 1), dayAfter(yearBefore(today), -1), "2030-01-01"]) {
    assert.ok(askedOnProblem(askedOn, today), askedOn);
    const { answer } = await run(() => deleteOnRequestAction(form({ order: mother.id, askedOn })));
    assert.match(answer?.error ?? "", /^Choose the day on which the customer asked for it/, askedOn);
  }
  for (const askedOn of [today, yearBefore(today)]) assert.equal(askedOnProblem(askedOn, today), undefined);
  const { answer } = await run(() => deleteOnRequestAction(form({ order: mother.id, askedOn: yearBefore(today) })));
  assert.ok(answer?.done);
});

test("the order card says that the studio's notes are not on it, prints them only when ticked, and names the day the work starts", async () => {
  const { orderCardOf } = await import("../../src/components/studio/orders/card/card-doc");
  const { CardScreen } = await import("../../src/components/studio/orders/card/card-screen");
  const { CardSheet } = await import("../../src/components/studio/orders/card/card-sheet");
  const { approvalLines } = await import("../../src/components/studio/orders/order/order-words");
  const { db, owner } = await orderStudio();
  const { code } = await placeOrder(db);
  const card = async () => orderCardOf((await getOrder(db, owner, code))!, undefined, new Date("2027-01-02T08:35:00Z"));
  assert.doesNotMatch(wordsOf(createElement(CardScreen, { card: await card() })), /studio's notes|of the studio/, "nothing is said where there are none");

  await recordApproval(db, owner, code, { items: ["colours", "startDate"], how: "phone", on: "2027-01-01", seenPrice: null, startOn: "2027-02-05" });
  await addOrderNote(db, owner, code, "Changed on the phone: midnight blue, not deep green.");
  const noted = await card();
  const screen = wordsOf(createElement(CardScreen, { card: noted }));
  assert.match(screen, /With the studio's notes \( ?1 ?\)/);
  assert.match(screen, /This order has 1 note of the studio\. What changed after the order came in stands only there, and is not on the card\./);
  assert.doesNotMatch(screen, /midnight blue/);
  const sheet = wordsOf(createElement(CardSheet, { card: noted, personal: false, studioNotes: true, photos: [] }));
  assert.ok(sheet.indexOf("midnight blue") > 0 && sheet.indexOf("midnight blue") < sheet.indexOf("Deep green"), "what changed stands before what the customer asked for");
  assert.match(sheet, /Work starts on 5 February 2027/);
  assert.match(approvalLines((await getOrder(db, owner, code))!.approvals, "2027-01-02").find((line) => line.item === "startDate")!.text, /^5 Feb\. Approved 1 Jan, by phone$/);
});

test("the reviews come in pages, with a choice of status and how many there are of each", async () => {
  const { default: ReviewsPage } = await import("../../src/app/studio/(panel)/reviews/page");
  const { db, owner } = await orderStudio();
  Object.assign(request, { db, staff: owner });
  const page = async (query: Record<string, string>) => draw((await ReviewsPage({ params: Promise.resolve({}), searchParams: Promise.resolve(query) })) as ReactNode);
  assert.match(await page({ status: "hidden" }), /No reviews yet\. When a customer writes one/, "with none at all it does not speak of hidden ones");

  await seedProductsIfEmpty(neonExecutor(url), JSON.parse(readFileSync("db/seed/catalogue.json", "utf8")));
  const [{ id: productId }] = await db.select({ id: products.id }).from(products).limit(1);
  const made = (index: number, status: "pending" | "approved" | "hidden") => ({ productId, rating: 5, body: `Test review ${index}.`, authorName: `Test Reviewer ${index}`, locale: "en", status, createdAt: new Date(Date.UTC(2026, 11, 1, 0, -index)) });
  await db.insert(reviews).values([...Array.from({ length: 101 }, (_, index) => made(index, "approved")), made(101, "hidden")]);

  const all = await page({});
  for (const shown of ["All (102)", "Waiting (0)", "Shown (101)", "Hidden (1)", "Page 1 of 2", 'href="/studio/reviews?page=2"', "Test review 99."]) assert.ok(all.includes(shown), shown);
  assert.ok(!all.includes("Test review 101."), "the oldest is on the next page");
  assert.ok((await page({ page: "2" })).includes("Test review 101."));
  const hidden = await page({ status: "hidden" });
  assert.ok(hidden.includes("Test review 101.") && hidden.includes("Delete for good") && !hidden.includes("Page 1 of"), "an old hidden review is one press away");
  assert.match(await page({ status: "pending" }), /No review waits for you just now\./);
});
