import assert from "node:assert/strict";
import { test } from "node:test";
import { neonConfig } from "@neondatabase/serverless";
import { eq, sql } from "drizzle-orm";
import type { ReactElement } from "react";
import { activityLog, media, orderEvents, orders, productImages, products, staff as staffTable } from "../../src/db/schema";
import { agreedStart, allApprovals, approvalStanding, historyLine, listItems, priceWords, readRupees, type OrderEvent } from "../../src/features/orders/agreed";
import { getOrderReceipt, saveManualOrder } from "../../src/features/orders/save";
import { sealSearch } from "../../src/features/orders/search";
import { neededMark, orderSteps, reasonNeeded } from "../../src/features/orders/status";
import {
  addOrderNote,
  assignOrder,
  cardsPerColumn,
  changeOrderStatus,
  completeAddress,
  finishFollowUp,
  getBoard,
  getOrder,
  lastMove,
  liftHold,
  listOrderPage,
  listOrders,
  orderPicture,
  ordersPerPage,
  recordApproval,
  reopenApproval,
  setAgreedPrice,
  setHold,
} from "../../src/features/orders/studio";
import { seedProductsIfEmpty } from "../../src/db/seed";
import { neonExecutor } from "../../src/db/neon-executor";
import snapshot from "../../db/seed/catalogue.json" with { type: "json" };
import type { FieldState } from "../../src/features/orders/studio-actions";
import { loginEnded } from "../../src/lib/auth/constants";
import { url } from "../helpers/neon-database";
import { request, run } from "../helpers/next-server";
import { form, loseConnection, meanwhile, orderStudio, placeOrder, serverLog, testOrder } from "../helpers/orders";

const day = 24 * 60 * 60 * 1000;
const everything = { items: allApprovals, how: "whatsapp" as const, on: "2027-01-02" };

/* -------------------------------------------------------------------------- */
/* The list                                                                    */
/* -------------------------------------------------------------------------- */

test("the order list comes in pages of 100 with the total, and staff see only the orders assigned to them", async () => {
  const { db, owner, helper } = await orderStudio();
  await db.execute(sql`
    insert into ${orders} (order_code, product_name, customer_name, phone, address_line1, city, state, pincode, status, created_at, assigned_to)
    select 'RLA-AAAAA-' || lpad(n::text, 5, '0'), case when n % 2 = 0 then 'Test tray' else 'Test table' end, 'Test Customer ' || n, '919000000001', '1 Test Road', 'Surat', 'Gujarat', '395007', case when n <= 10 then 'cancelled' else 'new' end, '2027-01-01T00:00:00Z'::timestamptz + n * interval '1 minute', case when n <= 3 then ${helper.id}::uuid end
    from generate_series(1, 205) as n`);
  const first = await listOrderPage(db, owner);
  assert.deepEqual([first.orders.length, first.total, first.page, first.pages], [ordersPerPage, 205, 1, 3]);
  assert.equal(first.orders[0].orderCode, "RLA-AAAAA-00205", "newest first");
  const last = await listOrderPage(db, owner, { page: 3 });
  assert.deepEqual([last.orders.length, last.orders.at(-1)?.orderCode], [5, "RLA-AAAAA-00001"]);
  assert.deepEqual([(await listOrderPage(db, owner, { page: 99 })).page, (await listOrderPage(db, owner, { page: -1 })).page, (await listOrderPage(db, owner, { page: Number.NaN })).page], [3, 1, 1], "a page that is not there opens the nearest");

  const trays = await listOrderPage(db, owner, { search: "tray", status: "open", page: 1 });
  assert.equal(trays.total, 97, "the total counts what the search and the filter leave");
  assert.ok(trays.orders.every((order) => order.productName === "Test tray" && order.status === "new"));
  assert.deepEqual((await listOrderPage(db, owner, { status: "cancelled" })).total, 10);

  assert.deepEqual((await listOrderPage(db, helper)).orders.map((order) => order.orderCode), ["RLA-AAAAA-00003", "RLA-AAAAA-00002", "RLA-AAAAA-00001"]);
  assert.deepEqual(await listOrderPage(db, helper, { search: "00205" }), { orders: [], total: 0, page: 1, pages: 1 });
  assert.equal((await listOrders(db, owner)).length, 200, "the short list stays as it was");
  for (const search of ["090000 00001", "+91 90000-00001", "0919000000001"]) assert.equal((await listOrderPage(db, owner, { search })).total, 205, search);
});

test("a phone number is found by its last digits, also when they begin with 0", async () => {
  const { db, owner } = await orderStudio();
  await placeOrder(db, { phone: "919800000123" });
  await placeOrder(db, { phone: "919800004567" });
  const found = async (search: string) => (await listOrderPage(db, owner, { search })).orders.map((order) => order.phone);
  for (const search of ["0123", "00123", "000123", "98000 00123", "0 98000 00123", "+91 98000-00123"]) assert.deepEqual(await found(search), ["919800000123"], search);
  assert.deepEqual(await found("4567"), ["919800004567"]);
  assert.deepEqual(await found("012"), [], "three digits would find too many");
  assert.equal((await getBoard(db, owner, { search: "0123" }, "2027-01-02"))[0].total, 1, "the board looks in the same way");
});

/** What a page throws when the database does not answer, and what the server's log holds of it. */
async function failing(part: string, page: () => Promise<unknown>) {
  let thrown = "";
  loseConnection(part, { arrives: false });
  const log = await serverLog(() => page().then(
    () => assert.fail("the page should not have come"),
    (error: Error) => void (thrown = `${error.stack} ${JSON.stringify(error)} ${String(error.cause)}`),
  ));
  return { thrown, log };
}

test("when the database fails, neither the page's error nor the log holds the words searched for or the customer's details", async () => {
  const { db, owner } = await orderStudio();
  Object.assign(request, { db, staff: owner });
  const { code } = await placeOrder(db, { name: "Secret Name", email: "secret@example.com", phone: "919876543210" });
  await changeOrderStatus(db, owner, code, "cancelled", "A test reason");
  const { default: OrdersPage } = await import("../../src/app/studio/(panel)/orders/page");
  const { default: OrderPage } = await import("../../src/app/studio/(panel)/orders/[orderCode]/page");
  const list = async (query: Record<string, string>) => {
    const view = (await OrdersPage({ params: Promise.resolve({}), searchParams: Promise.resolve(query) })) as ReactElement<object>;
    // The page hands the view to a part of its own, which React would run.
    return (view.type as (props: object) => Promise<unknown>)(view.props);
  };
  for (const typed of ["Secret Name", "98765 43210"]) {
    for (const view of ["list", "board"]) {
      const query = { view, q: sealSearch(typed, owner.id) };
      await list(query);
      const { thrown, log } = await failing("ilike", () => list(query));
      assert.match(thrown, /^Error: The orders could not be read/);
      assert.match(log, /^The orders could not be read/);
      assert.ok(!/Secret|98765|params/.test(thrown + log), thrown + log);
    }
  }

  // The page of a closed order: whichever of its questions fails, no value of it is about the customer.
  const page = () => OrderPage({ params: Promise.resolve({ orderCode: code }), searchParams: Promise.resolve({}) });
  const asked: string[] = [];
  const send = neonConfig.fetchFunction as (address: unknown, init?: { body?: unknown }) => Promise<Response>;
  neonConfig.fetchFunction = (address: unknown, init?: { body?: unknown }) => {
    asked.push(String(init?.body));
    return send(address, init);
  };
  await page();
  neonConfig.fetchFunction = send;
  assert.ok(asked.length > 4);
  assert.ok(!/secret|98765/i.test(asked.join("\n")), asked.join("\n"));
  // A search that holds what Postgres refuses is a search like any other.
  await list({ q: sealSearch("Secret\0 \uD83D Name", owner.id) });
});

/* -------------------------------------------------------------------------- */
/* The board                                                                   */
/* -------------------------------------------------------------------------- */

test("the board has a column for each step, what is needed first on top, and only what this person may see", async () => {
  const { db, owner, helper } = await orderStudio();
  const now = new Date("2027-01-10T06:00:00Z");
  const today = "2027-01-10";
  const at = (days: number) => new Date(now.getTime() - days * day);
  const late = await placeOrder(db, { neededBy: "2027-01-09", variantName: "Large", quantity: 3 }, at(1));
  const none = await placeOrder(db, {}, at(9));
  const soon = await placeOrder(db, { neededBy: "2027-01-17" }, at(2));
  const later = await placeOrder(db, { neededBy: "2027-01-18", productName: "Test clock" }, at(3));
  const delivered = [await placeOrder(db, {}, at(40)), await placeOrder(db, {}, at(40)), await placeOrder(db, {}, at(40))];
  for (const [index, days] of [31, 29, 2].entries()) await changeOrderStatus(db, owner, delivered[index].code, "delivered", "A test reason", { now: at(days) });
  const cancelled = await placeOrder(db);
  await changeOrderStatus(db, owner, cancelled.code, "cancelled", "A test reason");
  await assignOrder(db, owner, soon.code, helper.id);

  const board = await getBoard(db, owner, {}, today, now);
  assert.deepEqual(board.map((column) => column.status), [...orderSteps]);
  const [fresh, , , , done] = board;
  assert.deepEqual(fresh.cards.map((card) => [card.orderCode, card.mark]), [[late.code, "past"], [soon.code, "soon"], [later.code, null], [none.code, null]]);
  assert.deepEqual([fresh.cards[0].variantName, fresh.cards[0].quantity, fresh.cards[1].assignedName, fresh.total], ["Large", 3, "Helper", 4]);
  assert.deepEqual(done.cards.map((card) => card.orderCode), [delivered[2].code, delivered[1].code], "delivered in the last 30 days only, the latest first");
  assert.equal(done.total, 2);
  assert.ok(!JSON.stringify(board).includes(cancelled.code), "cancelled orders are in the list, not on the board");
  assert.ok(!/90000|Test Road/.test(JSON.stringify(board)), "a card has no phone number and no address");

  assert.deepEqual((await getBoard(db, helper, {}, today, now)).flatMap((column) => column.cards.map((card) => card.orderCode)), [soon.code]);
  assert.deepEqual((await getBoard(db, owner, { search: "clock" }, today, now)).flatMap((column) => column.cards.map((card) => card.orderCode)), [later.code], "the search counts here too");

  // What a card says about approvals is what the order's page says.
  assert.deepEqual(fresh.cards[0].open, allApprovals);
  await recordApproval(db, owner, late.code, { items: ["size", "colours"], how: "phone", on: today, seenPrice: null }, now);
  const [card] = (await getBoard(db, owner, {}, today, now))[0].cards;
  assert.deepEqual(card.open, ["design", "spelling", "price", "startDate"]);
  assert.deepEqual(card.open, (await getOrder(db, owner, late.code))?.approvals.filter((line) => !line.approved).map((line) => line.item));
});

test("a column of the board shows the 100 orders that are needed first, and counts all of them", async () => {
  const { db, owner } = await orderStudio();
  await db.execute(sql`
    insert into ${orders} (order_code, product_name, customer_name, phone, address_line1, city, state, pincode, needed_by, created_at)
    select 'RLA-AAAAA-' || lpad(n::text, 5, '0'), 'Test piece', 'Test Customer ' || n, '919000000001', '1 Test Road', 'Surat', 'Gujarat', '395007', '2027-12-31'::date - n, '2027-01-01T00:00:00Z'::timestamptz + n * interval '1 minute'
    from generate_series(1, 250) as n`);
  const [fresh, confirmed] = await getBoard(db, owner, {}, "2027-01-02");
  assert.deepEqual([fresh.total, fresh.cards.length, fresh.cards[0].orderCode, fresh.cards[99].orderCode], [250, cardsPerColumn, "RLA-AAAAA-00250", "RLA-AAAAA-00151"]);
  assert.deepEqual([confirmed.total, confirmed.cards.length], [0, 0]);
});

test("a date needed is marked from seven days before, in the calendar of India", () => {
  const mark = (neededBy: string | null, status: "making" | "delivered" = "making") => neededMark({ status, neededBy }, "2027-02-27");
  assert.deepEqual(["2027-02-26", "2027-02-27", "2027-03-06", "2027-03-07", null].map((date) => mark(date)), ["past", "soon", "soon", null, null]);
  assert.equal(mark("2027-01-01", "delivered"), null, "what is delivered is never late");
});

/* -------------------------------------------------------------------------- */
/* Moving                                                                      */
/* -------------------------------------------------------------------------- */

test("cancelling, taking up again, moving back, and beginning without the approval ask for a reason", () => {
  assert.equal(reasonNeeded("new", "confirmed", allApprovals), null);
  assert.equal(reasonNeeded("new", "cancelled"), "cancel");
  assert.equal(reasonNeeded("cancelled", "making"), "reopen");
  assert.equal(reasonNeeded("shipped", "making", []), "back");
  assert.equal(reasonNeeded("confirmed", "making", []), null);
  assert.equal(reasonNeeded("confirmed", "making", ["size"]), "approval");
  assert.equal(reasonNeeded("new", "shipped", ["size"]), "approval", "the step cannot be jumped over");
  assert.equal(reasonNeeded("making", "shipped", ["size"]), null, "once work has begun it is not asked again");
});

test("of two people moving the same order the second is told, and the history has one line", async () => {
  const { db, owner, helper } = await orderStudio();
  const { code, id } = await placeOrder(db);
  await assignOrder(db, owner, code, helper.id);
  const lines = async () => (await getOrder(db, owner, code))!.events.filter((event) => event.type === "status").map((event) => `${event.fromStatus}>${event.toStatus}`);

  // The second person's screen still showed New.
  assert.equal(await changeOrderStatus(db, helper, code, "confirmed", "", { from: "new" }), "done");
  assert.equal(await changeOrderStatus(db, owner, code, "cancelled", "A test reason", { from: "new" }), "moved");
  assert.equal(await changeOrderStatus(db, owner, code, "confirmed", "", { from: "new" }), "same");

  // Both press in the same moment: the other move arrives between the reading and the writing.
  meanwhile("for update", () => changeOrderStatus(db, helper, code, "cancelled", "Test: cancelled first", { from: "confirmed" }));
  assert.equal(await changeOrderStatus(db, owner, code, "making", "A test reason", { from: "confirmed" }), "moved");
  assert.deepEqual(await lines(), ["confirmed>cancelled", "new>confirmed", "null>new"]);
  assert.ok((await getOrder(db, owner, code))?.closedAt);
  const last = await lastMove(db, owner, code);
  assert.deepEqual([last?.status, last?.by], ["cancelled", "Helper"]);

  // Deleted, or taken away from the staff member, in that same moment.
  meanwhile("for update", () => assignOrder(db, owner, code, null));
  assert.equal(await changeOrderStatus(db, helper, code, "new", "A test reason", { from: "cancelled" }), "unknown");
  assert.equal(await lastMove(db, helper, code), undefined);
  meanwhile("for update", () => db.delete(orders).where(eq(orders.id, id)));
  assert.equal(await changeOrderStatus(db, owner, code, "new", "A test reason", { from: "cancelled" }), "unknown");
  assert.equal(await db.$count(orderEvents), 0);
});

test("work begins only with everything approved, or with a written reason", async () => {
  const { db, owner } = await orderStudio();
  const { code } = await placeOrder(db);
  await changeOrderStatus(db, owner, code, "confirmed", "");
  assert.equal(await changeOrderStatus(db, owner, code, "making", "  "), "approvalNeeded");
  assert.equal(await changeOrderStatus(db, owner, code, "shipped", ""), "approvalNeeded");
  await setAgreedPrice(db, owner, code, 5000, null);
  await recordApproval(db, owner, code, { ...everything, items: allApprovals.filter((item) => item !== "spelling"), seenPrice: 5000 });
  assert.equal(await changeOrderStatus(db, owner, code, "making", ""), "approvalNeeded", "one item is enough");
  await recordApproval(db, owner, code, { ...everything, items: ["spelling"], seenPrice: 5000 });

  // The price changes, or an approval is taken back, in the very moment the order is moved.
  meanwhile("for update", () => setAgreedPrice(db, owner, code, 6000, 5000));
  assert.equal(await changeOrderStatus(db, owner, code, "making", ""), "approvalNeeded");
  await recordApproval(db, owner, code, { ...everything, items: ["price"], seenPrice: 6000 });
  meanwhile("for update", () => reopenApproval(db, owner, code, ["size"], "A test reason"));
  assert.equal(await changeOrderStatus(db, owner, code, "making", ""), "approvalNeeded");
  await recordApproval(db, owner, code, { ...everything, items: ["size"], seenPrice: 6000 });
  // A note in the same moment changes nothing of this.
  meanwhile("for update", () => addOrderNote(db, owner, code, "A test note"));
  assert.equal(await changeOrderStatus(db, owner, code, "making", ""), "done");

  const other = await placeOrder(db);
  assert.equal(await changeOrderStatus(db, owner, other.code, "making", "Test: the customer agreed in the shop"), "done");
  assert.equal((await getOrder(db, owner, other.code))?.events[0].reason, "Test: the customer agreed in the shop");
});

/* -------------------------------------------------------------------------- */
/* Price and approval                                                          */
/* -------------------------------------------------------------------------- */

test("a price is read as people type it", () => {
  for (const [typed, amount] of [["12500", 12500], [" ₹ 12,500 ", 12500], ["Rs. 1,25,000/-", 125000], ["1,250,000", 1250000], ["rs 900", 900], ["", null], ["  ", null]] as const) assert.equal(readRupees(typed), amount, typed);
  for (const typed of ["0", "12.50", "-5", "twelve", "1,2", "12,50", "₹", "100000001", "1e5", "=1+1"]) assert.equal(readRupees(typed), undefined, typed);
});

test("the agreed price is for the whole order and stands beside the price the customer saw", async () => {
  const { db, owner, helper, another } = await orderStudio();
  const { code } = await placeOrder(db, { priceInr: 4500, quantity: 3 });
  await assignOrder(db, owner, code, helper.id);
  assert.equal(await setAgreedPrice(db, another, code, 12000, null), "unknown", "only for whom the order is assigned to");
  assert.equal(await setAgreedPrice(db, helper, code, 12000, null), "done");
  assert.equal(await setAgreedPrice(db, helper, code, 12000, 12000), "same");
  assert.equal(await setAgreedPrice(db, owner, code, 13000, null), "changed", "the owner's page still showed no price");
  meanwhile("for update", () => setAgreedPrice(db, helper, code, 12500, 12000));
  assert.equal(await setAgreedPrice(db, owner, code, 13000, 12000), "changed");
  assert.equal(await setAgreedPrice(db, owner, code, null, 12500), "done");
  assert.equal(await setAgreedPrice(db, owner, code, 11000, null), "done");

  const order = (await getOrder(db, owner, code))!;
  assert.deepEqual([order.priceInr, order.agreedPriceInr], [4500, 11000]);
  assert.deepEqual(priceWords(order), { shown: "₹4,500 for one piece", agreed: "₹11,000 for all 3 pieces" });
  assert.deepEqual(priceWords({ priceInr: null, agreedPriceInr: null, quantity: 1 }), { shown: "To be confirmed", agreed: "Not agreed yet" });
  assert.equal((await getOrderReceipt(db, code))?.priceInr, 4500, "the receipt goes on showing what the customer saw");
  assert.deepEqual(
    order.events.filter((event) => event.details?.kind === "price").map((event) => [historyLine(event, order).text, event.by]),
    [
      ["Agreed price: ₹11,000 for the whole order", "Owner"],
      ["Agreed price of ₹12,500 taken out", "Owner"],
      ["Agreed price changed from ₹12,000 to ₹12,500", "Helper"],
      ["Agreed price: ₹12,000 for the whole order", "Helper"],
    ],
  );
});

test("the order says what is approved, and a later change of the price makes the price open again", async () => {
  const { db, owner, helper } = await orderStudio();
  const { code } = await placeOrder(db);
  const standing = async () => Object.fromEntries((await getOrder(db, owner, code))!.approvals.map((line) => [line.item, line.approved ? `${line.approved.how} ${line.approved.on} ${line.approved.by}` : line.lapsed]));
  const at = (minute: number) => new Date(Date.UTC(2027, 0, 2, 10, minute));
  const open = { design: null, size: null, spelling: null, colours: null, price: null, startDate: null };
  assert.deepEqual(await standing(), open);

  assert.equal(await recordApproval(db, helper, code, { items: ["size"], how: "phone", on: "2027-01-01", seenPrice: null }), "unknown", "not for someone else's order");
  assert.equal(await recordApproval(db, owner, code, { items: ["price"], how: "phone", on: "2027-01-01", seenPrice: null }), "noPrice", "there is no price yet");
  await setAgreedPrice(db, owner, code, 5000, null, at(1));
  assert.equal(await recordApproval(db, owner, code, { items: ["price"], how: "phone", on: "2027-01-01", seenPrice: null }), "changed");
  meanwhile("for update", () => setAgreedPrice(db, owner, code, 5500, 5000, at(2)));
  assert.equal(await recordApproval(db, owner, code, { items: ["size", "price"], how: "phone", on: "2027-01-01", seenPrice: 5000 }, at(3)), "changed");
  assert.deepEqual(await standing(), open, "nothing is recorded for a price the customer was not asked about");
  assert.deepEqual(await recordApproval(db, owner, code, { items: ["size", "price"], how: "phone", on: "2027-01-01", seenPrice: 5500 }, at(4)), ["size", "price"]);
  assert.deepEqual(await standing(), { ...open, size: "phone 2027-01-01 Owner", price: "phone 2027-01-01 Owner" });

  await setAgreedPrice(db, owner, code, 6000, 5500, at(5));
  assert.deepEqual(await standing(), { ...open, size: "phone 2027-01-01 Owner", price: "price" });
  await setAgreedPrice(db, owner, code, 5500, 6000, at(6));
  assert.equal((await standing()).price, "price", "also when it is changed back");
  await recordApproval(db, owner, code, { items: ["price", "design"], how: "inPerson", on: "2027-01-02", seenPrice: 5500 }, at(7));
  assert.equal((await standing()).price, "inPerson 2027-01-02 Owner");

  // A wrong tick can be taken back, with a reason.
  assert.equal(await reopenApproval(db, owner, code, ["size", "colours"], "Test: the wrong box", at(8)), "done");
  assert.deepEqual(await standing(), { ...open, design: "inPerson 2027-01-02 Owner", size: "reopened", price: "inPerson 2027-01-02 Owner" });
  assert.equal(await reopenApproval(db, owner, code, ["size", "colours"], "Test", at(9)), "same");
  const order = (await getOrder(db, owner, code))!;
  assert.deepEqual(order.events.slice(0, 2).map((event) => historyLine(event, order)), [
    { text: "Not approved any more: size", reason: "Test: the wrong box" },
    { text: "The customer approved the design and price, in person on 2 Jan 2027 (₹5,500)", reason: null },
  ]);
  // Without an agreed price it is the price of the website, and the history says so: an agreed one may come later.
  const websitePrice = { type: "approval", fromStatus: null, toStatus: null, reason: null, details: { kind: "approved" as const, items: ["price" as const], how: "phone" as const, on: "2027-01-01", priceInr: null } };
  assert.equal(historyLine(websitePrice, order).text, "The customer approved the price, by phone on 1 Jan 2027 (the price on the website)");
  assert.equal(listItems(["startDate", "design", "size"]), "design, size and start date");
});

test("an approval that is recorded already stays as the first person wrote it, and is not written twice", async () => {
  const { db, owner, helper } = await orderStudio();
  const { code } = await placeOrder(db);
  await assignOrder(db, owner, code, helper.id);
  const lines = async () => (await getOrder(db, owner, code))!.events.filter((event) => event.type === "approval").length;
  const design = async () => (await getOrder(db, owner, code))!.approvals[0].approved;
  const first = { items: ["design" as const], how: "inPerson" as const, on: "2027-01-02", seenPrice: null };
  const second = { items: ["design" as const], how: "phone" as const, on: "2026-12-30", seenPrice: null };
  assert.deepEqual(await recordApproval(db, owner, code, first), ["design"]);
  // The second person's page still showed it as open, or the first one sends it again because no answer came.
  assert.equal(await recordApproval(db, helper, code, second), "same");
  assert.equal(await recordApproval(db, owner, code, first), "same");
  assert.deepEqual([await lines(), await design()], [1, { on: "2027-01-02", how: "inPerson", by: "Owner" }]);
  assert.deepEqual(await recordApproval(db, helper, code, { ...second, items: ["design", "size"] }), ["size"], "what is new is written down, and nothing else");
  assert.deepEqual((await design())?.on, "2027-01-02");
  // Both press in the same moment.
  meanwhile("for update", () => recordApproval(db, owner, code, { ...first, items: ["colours"] }));
  assert.equal(await recordApproval(db, helper, code, { ...second, items: ["colours"] }), "changed");
  assert.equal(await lines(), 3);
  // Taken back, it can be recorded again.
  await reopenApproval(db, owner, code, ["design"], "A test reason");
  assert.deepEqual(await recordApproval(db, helper, code, second), ["design"]);

  Object.assign(request, { db, staff: helper });
  const { recordApprovalAction } = await buttons();
  const press = (item: string[]) => recordApprovalAction(form({ orderCode: code, item, how: "phone", on: "2027-01-01", seen: "" }));
  assert.deepEqual(await press(["design", "colours"]), { error: "This is recorded already. Reload the page to see it." });
  assert.deepEqual(await press(["design", "spelling"]), { done: "Recorded: spelling. Approved already, and left as it was: design." });
  const [line] = await db.select({ summary: activityLog.summary }).from(activityLog);
  assert.equal(line.summary, `Recorded the customer's approval for order ${code}: spelling`);
});

test("the start date is approved with the day on which the work begins, when it is known", async () => {
  const { db, owner } = await orderStudio();
  const { code } = await placeOrder(db);
  Object.assign(request, { db, staff: owner });
  const { recordApprovalAction } = await buttons();
  const press = (fields: Record<string, string | string[]>) => recordApprovalAction(form({ orderCode: code, how: "whatsapp", on: "2027-01-01", seen: "", ...fields }));
  const wrong = "Choose the day on which the work is to begin, or leave it empty.";
  for (const startOn of ["soon", "2207-01-10", "1927-01-10"]) assert.deepEqual(await press({ item: "startDate", startOn }), { error: wrong, problems: { startOn: wrong } }, startOn);
  assert.equal((await press({ item: ["design", "startDate"], startOn: "2027-01-10" })).error, undefined);
  const order = (await getOrder(db, owner, code))!;
  assert.equal(agreedStart(order.approvals), "2027-01-10");
  assert.equal(order.approvals.find((line) => line.item === "design")?.approved?.startOn, undefined, "the day belongs to the start date alone");
  assert.equal(historyLine(order.events[0], order).text, "The customer approved the design and start date, on WhatsApp on 1 Jan 2027 (start on 10 Jan 2027)");
  // Without the start date the day counts for nothing, and the start date needs no day.
  assert.equal((await press({ item: "size", startOn: "2027-01-11" })).error, undefined);
  assert.ok(!JSON.stringify((await getOrder(db, owner, code))!.events[0].details).includes("startOn"));
  await reopenApproval(db, owner, code, ["startDate"], "A test reason");
  assert.equal(agreedStart((await getOrder(db, owner, code))!.approvals), null);
  assert.deepEqual(await press({ item: "startDate", startOn: "" }), { done: "Recorded: start date." });
  assert.equal(agreedStart((await getOrder(db, owner, code))!.approvals), null);
});

test("the price the website showed can be approved as it is, and two lines of one moment never pass for an approval", () => {
  const at = new Date();
  const line = (details: OrderEvent["details"]) => ({ details, by: "Owner", createdAt: at });
  const approved = line({ kind: "approved", items: ["price"], how: "phone", on: "2027-01-02", priceInr: 5000 });
  const priceOf = (events: ReturnType<typeof line>[], agreed: number | null) => approvalStanding(events, agreed).find((one) => one.item === "price");
  assert.ok(priceOf([line({ kind: "approved", items: ["price"], how: "phone", on: "2027-01-02", priceInr: null })], null)?.approved);
  assert.equal(priceOf([approved], 6000)?.lapsed, "price");
  for (const order of [0, 1]) {
    const both = [approved, line({ kind: "price", from: 5000, to: 6000 })];
    assert.equal(priceOf(order ? both.reverse() : both, 6000)?.approved, null);
  }
});

/* -------------------------------------------------------------------------- */
/* Hold, assignment, address                                                   */
/* -------------------------------------------------------------------------- */

test("only the owner sets and lifts a hold, with a reason, and nobody lifts a hold they have not seen", async () => {
  const { db, owner, helper } = await orderStudio();
  const { code } = await placeOrder(db);
  await assignOrder(db, owner, code, helper.id);
  assert.equal(await setHold(db, helper, code, "A test hold"), "forbidden");
  assert.equal(await setHold(db, owner, code, "  A test\r\nhold "), "done");
  assert.equal((await getOrder(db, owner, code))?.holdReason, "A test hold");
  assert.equal(await setHold(db, owner, code, "Another test hold"), "changed");
  assert.equal(await liftHold(db, helper, code, "A test reason", "A test hold"), "forbidden");
  assert.equal(await liftHold(db, owner, code, "A test reason", "Another test hold"), "changed");
  assert.equal(await liftHold(db, owner, code, "Test: settled", "A test hold"), "done");
  assert.equal(await liftHold(db, owner, code, "Test: settled", "A test hold"), "same");
  meanwhile("for update", () => setHold(db, owner, code, "Test: the first"));
  assert.equal(await setHold(db, owner, code, "Test: the second"), "changed");
  const order = (await getOrder(db, owner, code))!;
  assert.equal(order.holdReason, "Test: the first");
  assert.deepEqual(order.events.filter((event) => event.details?.kind === "hold").map((event) => historyLine(event, order)), [
    { text: "Put on hold: nothing of it is deleted", reason: "Test: the first" },
    { text: "Hold lifted", reason: "Test: settled" },
    { text: "Put on hold: nothing of it is deleted", reason: "A test hold" },
  ]);
});

test("an order is assigned by the owner only, to an account in use, and not over somebody else's choice", async () => {
  const { db, owner, helper, another } = await orderStudio();
  const { code } = await placeOrder(db);
  assert.equal(await assignOrder(db, helper, code, helper.id), "forbidden");
  await db.update(staffTable).set({ active: false }).where(eq(staffTable.id, another.id));
  assert.equal(await assignOrder(db, owner, code, another.id), "person");
  assert.equal(await assignOrder(db, owner, code, helper.id, { from: null }), "done");
  assert.equal(await assignOrder(db, owner, code, null, { from: null }), "changed");
  assert.equal(await assignOrder(db, owner, code, helper.id, { from: null }), "same");
  meanwhile("for update", () => assignOrder(db, owner, code, null));
  assert.equal(await assignOrder(db, owner, code, owner.id, { from: helper.id }), "changed");
  assert.deepEqual((await getOrder(db, owner, code))?.events.filter((event) => event.type === "assignment").map((event) => event.reason), ["Assigned to no one", "Assigned to Helper"]);
});

test("the address of an order added by hand is filled in once, and never that of another order", async () => {
  const { db, owner, helper } = await orderStudio();
  const address = { addressLine1: "2 Test Road", addressLine2: "", city: "Surat", state: "Gujarat", pincode: "395007" };
  const empty = { addressLine1: "", addressLine2: "", city: "", state: "", pincode: "" };
  const code = (await saveManualOrder(db, testOrder(empty), { by: owner, channel: "phone", consentNote: "Agreed in the test", agreedPriceInr: null }))!;
  await assignOrder(db, owner, code, helper.id);
  const before = (await getOrder(db, owner, code))!;
  assert.deepEqual([before.addressLines, before.addressMissing], [[], true]);
  assert.equal(await completeAddress(db, helper, code, address), "forbidden");
  meanwhile("for update", () => completeAddress(db, owner, code, { ...address, addressLine1: "3 Test Road" }));
  assert.equal(await completeAddress(db, owner, code, address), "same", "the second of two people is told");
  const after = (await getOrder(db, owner, code))!;
  assert.deepEqual([after.addressLines, after.addressMissing], [["3 Test Road", "Surat, Gujarat 395007"], false]);
  const [line] = after.events;
  assert.equal(historyLine(line, after).text, "Address completed");
  assert.ok(!JSON.stringify(after.events).includes("Test Road"), "the history does not repeat the address");

  const website = await placeOrder(db);
  assert.equal(await completeAddress(db, owner, website.code, address), "same");
  assert.deepEqual((await getOrder(db, owner, website.code))?.addressLines, ["1 Test Road", "Surat, Gujarat 395007"]);
});

test("whoever changes an order that is deleted in the same moment is told that it is gone", async () => {
  const { db, owner, helper } = await orderStudio();
  const address = { addressLine1: "2 Test Road", addressLine2: "", city: "Surat", state: "Gujarat", pincode: "395007" };
  const changes: ((code: string) => Promise<unknown>)[] = [
    (code) => setHold(db, owner, code, "A test hold"),
    (code) => liftHold(db, owner, code, "A test reason", "Before"),
    (code) => setAgreedPrice(db, owner, code, 5000, null),
    (code) => recordApproval(db, owner, code, { ...everything, items: ["size"], seenPrice: null }),
    (code) => reopenApproval(db, owner, code, ["design"], "A test reason"),
    (code) => assignOrder(db, owner, code, helper.id),
    (code) => completeAddress(db, owner, code, address),
    (code) => changeOrderStatus(db, owner, code, "confirmed", "", { from: "new" }),
  ];
  for (const [index, change] of changes.entries()) {
    const { code, id } = await placeOrder(db);
    await recordApproval(db, owner, code, { ...everything, items: ["design"], seenPrice: null });
    if (index === 1) await setHold(db, owner, code, "Before");
    meanwhile("for update", () => db.delete(orders).where(eq(orders.id, id)));
    assert.equal(await change(code), "unknown", `change ${index}`);
  }
  assert.deepEqual([await db.$count(orders), await db.$count(orderEvents)], [0, 0]);
});

test("a note, or its tick, to an order that is deleted in the same moment is refused, not an error", async () => {
  const { db, owner } = await orderStudio();
  const { code, id } = await placeOrder(db);
  assert.equal(await addOrderNote(db, owner, code, "A \0 test note \uD83D", "2027-01-05"), true);
  const [note] = (await getOrder(db, owner, code))!.staffNotes;
  assert.equal(note.body, "A  test note");
  meanwhile("for update", () => db.delete(orders).where(eq(orders.id, id)));
  assert.equal(await addOrderNote(db, owner, code, "Another"), false);
  assert.equal(await finishFollowUp(db, owner, note.id), false);
});

test("a follow-up is ticked off once, and not by somebody whose order is taken away in the same moment", async () => {
  const { db, owner, helper } = await orderStudio();
  const { code } = await placeOrder(db);
  await assignOrder(db, owner, code, helper.id);
  await addOrderNote(db, helper, code, "A test note", "2027-01-05");
  const note = async () => (await getOrder(db, owner, code))!.staffNotes[0];
  const { id } = await note();
  meanwhile("for update", () => assignOrder(db, owner, code, null));
  assert.equal(await finishFollowUp(db, helper, id), false);
  assert.equal((await note()).followUpDoneAt, null, "it stays among the owner's follow-ups");
  const first = new Date("2027-01-05T06:00:00Z");
  assert.equal(await finishFollowUp(db, owner, id, first), true);
  assert.equal(await finishFollowUp(db, owner, id, new Date("2027-01-06T06:00:00Z")), true);
  assert.deepEqual((await note()).followUpDoneAt, first, "a second press does not change when it was done");
});

test("the picture of the piece is there for who may see the order, also when the piece has left the shop", async () => {
  const { db, owner, helper } = await orderStudio();
  await seedProductsIfEmpty(neonExecutor(url), snapshot);
  const { code } = await placeOrder(db, { productId: "DP001", productName: "River Channel" });
  await db.update(products).set({ status: "hidden" }).where(eq(products.id, "DP001"));
  const picture = await orderPicture(db, owner, code);
  const [main] = await db.select({ url: media.url, alt: media.alt }).from(productImages).innerJoin(media, eq(media.id, productImages.mediaId)).where(eq(productImages.productId, "DP001")).orderBy(productImages.sortOrder).limit(1);
  assert.deepEqual([picture?.src, picture?.alt, picture?.visualization], [main.url, main.alt.en, true]);
  assert.equal(await orderPicture(db, helper, code), undefined);
  assert.equal(await orderPicture(db, owner, (await placeOrder(db)).code), undefined, "a custom piece has none");
});

/* -------------------------------------------------------------------------- */
/* The buttons                                                                 */
/* -------------------------------------------------------------------------- */

const buttons = () => import("../../src/features/orders/studio-actions");

test("a move from the board is refused in words, with the place the card belongs to", async () => {
  const { db, owner, helper } = await orderStudio();
  const { moveOrderAction, changeStatusAction, recordApprovalAction, setAgreedPriceAction } = await buttons();
  const { code } = await placeOrder(db);
  const move = async (input: Parameters<typeof moveOrderAction>[0]) => (await run(() => moveOrderAction(input))).answer!;
  Object.assign(request, { db, staff: owner });

  assert.deepEqual(await move({ orderCode: code, from: "new", to: "confirmed" }), { ok: true, status: "confirmed", message: "Moved to Confirmed." });
  request.staff = helper;
  assert.deepEqual([await move({ orderCode: code, from: "confirmed", to: "making" })].map((answer) => !answer.ok && answer.why), ["gone"]);
  await assignOrder(db, owner, code, helper.id);
  const late = await move({ orderCode: code, from: "new", to: "making", reason: "A test reason" });
  assert.ok(!late.ok && late.why === "moved" && late.status === "confirmed");
  assert.match(late.error, /^Your move was not made, because this order is in Confirmed now\. Owner moved it there on /);
  const open = await move({ orderCode: code, from: "confirmed", to: "making" });
  assert.ok(!open.ok && open.why === "approval");
  assert.deepEqual([open.status, open.open], ["confirmed", allApprovals]);
  const back = await move({ orderCode: code, from: "confirmed", to: "new", reason: " a " });
  assert.ok(!back.ok && back.why === "reason" && back.status === "confirmed");

  // The order's own page goes the same way.
  assert.match((await changeStatusAction(form({ orderCode: code, status: "making", from: "new", reason: "A test reason" }))).error ?? "", /is in Confirmed now/);
  assert.deepEqual(await setAgreedPriceAction(form({ orderCode: code, price: "₹ 5,000", seen: "" })), { done: "Saved: ₹5,000 for the whole order. This price needs the customer's approval, also if an earlier one was approved." });
  assert.match((await setAgreedPriceAction(form({ orderCode: code, price: "5000.50", seen: "5000" }))).error ?? "", /^Write the price in whole rupees, from ₹1 to ₹10,00,00,000/);
  assert.deepEqual(await recordApprovalAction(form({ orderCode: code, item: allApprovals, how: "whatsapp", on: "2027-01-01", seen: "5000" })), { done: "Recorded: design, size, spelling, colours, price and start date." });
  assert.equal((await recordApprovalAction(form({ orderCode: code, item: ["size"], how: "whatsapp", on: "2999-01-01", seen: "5000" }))).error, "Choose the day on which the customer approved: today or an earlier one.");
  assert.equal((await recordApprovalAction(form({ orderCode: code, how: "whatsapp", on: "2027-01-01", seen: "5000" }))).error, "Tick at least one item first.");
  assert.equal((await recordApprovalAction(form({ orderCode: code, item: ["size"], how: "post", on: "2027-01-01", seen: "5000" }))).error, "Choose how the customer approved.");
  assert.deepEqual(await changeStatusAction(form({ orderCode: code, status: "making", from: "confirmed", reason: "" })), { done: "Moved to Making." });
  assert.equal((await move({ orderCode: "RLA-1", from: "new", to: "making" })).ok, false);
});

test("a wrong entry in a window is answered with the field it is about", async () => {
  const { db, owner } = await orderStudio();
  const { addNoteAction, changeStatusAction, liftHoldAction, recordApprovalAction, reopenApprovalAction, setAgreedPriceAction, setHoldAction } = await buttons();
  const { code } = await placeOrder(db);
  Object.assign(request, { db, staff: owner });
  const steps: [(data: FormData) => Promise<FieldState>, Record<string, string>, string[]][] = [
    [setAgreedPriceAction, { price: "8500.50", seen: "" }, ["price"]],
    [changeStatusAction, { status: "cancelled", from: "new", reason: " a " }, ["reason"]],
    [changeStatusAction, { status: "making", from: "new", reason: "" }, ["reason"]],
    [setHoldAction, { reason: "a" }, ["reason"]],
    [liftHoldAction, { reason: "", seen: "A hold" }, ["reason"]],
    [reopenApprovalAction, { item: "size", reason: "" }, ["reason"]],
    [recordApprovalAction, { on: "2999-01-01", seen: "" }, ["item", "how", "on"]],
    [addNoteAction, { body: " ", followUpOn: "2020-01-01" }, ["body", "followUpOn"]],
  ];
  for (const [action, fields, names] of steps) {
    const { error, problems = {}, done } = await action(form({ orderCode: code, ...fields }));
    assert.deepEqual([Object.keys(problems), done], [names, undefined], action.name);
    assert.ok(error === problems[names[0]] && Object.values(problems).every((sentence) => /^[A-Z].+\.$/.test(sentence)), JSON.stringify(problems));
  }
  // What no field can help is about the window as a whole.
  assert.deepEqual(await setHoldAction(form({ orderCode: "RLA-1", reason: "A test hold" })), { error: "That could not be sent. Reload the page and try again." });
});

test("a text near its limit is not refused for its line breaks, which a form sends as two characters each", async () => {
  const { db, owner } = await orderStudio();
  const { addNoteAction, setHoldAction } = await buttons();
  const { code } = await placeOrder(db);
  Object.assign(request, { db, staff: owner });
  const lines = (length: number) => "Test line\r\n".repeat(length / 10).slice(0, -2).padEnd(length + length / 10 - 1, "x");
  const typed = lines(2000).replaceAll("\r\n", "\n");
  assert.ok(typed.length === 2000 && lines(2000).length > 2100);
  assert.deepEqual(await addNoteAction(form({ orderCode: code, body: lines(2000) })), { done: "Note added." });
  assert.equal((await getOrder(db, owner, code))!.staffNotes[0].body, typed);
  assert.equal((await setHoldAction(form({ orderCode: code, reason: lines(500) }))).error, undefined);
  assert.equal((await addNoteAction(form({ orderCode: code, body: `${lines(2000)}x` }))).error, "A note may be up to 2,000 characters.");
});

test("a note needs no date: the form leaves the field out until a date is asked for", async () => {
  const { db, owner } = await orderStudio();
  const { addNoteAction } = await buttons();
  const { code } = await placeOrder(db);
  Object.assign(request, { db, staff: owner });
  const add = async (fields: Record<string, string>) => (await run(() => addNoteAction(form({ orderCode: code, ...fields })))).answer;
  assert.deepEqual(await add({ body: "Without a date" }), { done: "Note added." });
  assert.deepEqual(await add({ body: "On a day", followUpOn: "2999-01-01" }), { done: "Note added." });
  // The field was opened and left empty.
  assert.deepEqual(await add({ body: "Opened", followUpOn: "" }), { done: "Note added." });
  assert.equal((await add({ body: "Too late", followUpOn: "2020-01-01" }))?.error, "Choose today or a later date to follow up on.");
  assert.equal((await add({ body: "No day", followUpOn: "soon" }))?.error, "Choose the day to follow up on from the calendar.");
  assert.equal((await add({ body: " " }))?.error, "Write the note first.");
  assert.deepEqual((await getOrder(db, owner, code))!.staffNotes.map((note) => note.followUpOn).sort(), ["2999-01-01", null, null].sort());
});

test("the activity log and the server's log name an order by its ID and nothing else of it", async () => {
  const { db, owner } = await orderStudio();
  Object.assign(request, { db, staff: owner });
  const actions = await buttons();
  const secret = "Secret words of the test";
  const { code } = await placeOrder(db, { name: secret });
  const steps: [(data: FormData) => Promise<{ error?: string; done?: string }>, Record<string, string | string[]>][] = [
    [actions.addNoteAction, { body: `${secret} in a note`, followUpOn: "" }],
    [actions.setHoldAction, { reason: `${secret} in a hold` }],
    [actions.liftHoldAction, { reason: `${secret} in a reason`, seen: `${secret} in a hold` }],
    [actions.setAgreedPriceAction, { price: "98765", seen: "" }],
    [actions.recordApprovalAction, { item: ["size"], how: "phone", on: "2027-01-01", seen: "98765" }],
    [actions.reopenApprovalAction, { item: ["size"], reason: `${secret} in a reason` }],
    [actions.assignAction, { staffId: owner.id, from: "" }],
    [actions.changeStatusAction, { status: "cancelled", from: "new", reason: `${secret} in a reason` }],
  ];
  for (const [action, fields] of steps) assert.equal((await action(form({ orderCode: code, ...fields }))).error, undefined, action.name);
  const log = (await db.select().from(activityLog)).map((line) => line.summary);
  assert.equal(log.length, steps.length - 1, "a note is not in the log, the rest has a line each");
  assert.ok(log.every((summary) => summary.includes(code) && !/Secret|98,?765/.test(summary)), log.join("\n"));

  // The connection breaks: nothing is promised, and the host is told nothing of what was typed.
  for (const [action, fields] of steps) {
    const order = await placeOrder(db, { name: secret });
    if (action === actions.liftHoldAction) await setHold(db, owner, order.code, `${secret} in a hold`);
    if (action === actions.reopenApprovalAction) await recordApproval(db, owner, order.code, { items: ["size"], how: "phone", on: "2027-01-01", seenPrice: null });
    if (action === actions.recordApprovalAction) await setAgreedPrice(db, owner, order.code, 98765, null);
    loseConnection("for update", { arrives: true });
    const told = await serverLog(async () => assert.match((await action(form({ orderCode: order.code, ...fields }))).error ?? "", /^It is not certain that this went through\./, action.name));
    assert.match(told, /An order could not be changed/);
    assert.ok(!/Secret|98765/.test(told), told);
  }

  // Nobody is logged in any more: nothing happens, and the page is told.
  request.staff = undefined;
  const before = await db.$count(orderEvents);
  assert.equal((await actions.addNoteAction(form({ orderCode: code, body: "x", followUpOn: "" }))).error, loginEnded);
  const move = await actions.moveOrderAction({ orderCode: code, from: "cancelled", to: "new", reason: "A test reason" });
  assert.ok(!move.ok && move.why === "login" && move.error === loginEnded);
  assert.equal(await db.$count(orderEvents), before);
});
