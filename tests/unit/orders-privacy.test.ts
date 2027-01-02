import assert from "node:assert/strict";
import { test } from "node:test";
import { eq, sql } from "drizzle-orm";
import type { Db } from "../../src/db/client";
import { activityLog, orderEvents, orderNotes, orderPhotos, orders, products, reviews, storedFiles } from "../../src/db/schema";
import { neonExecutor } from "../../src/db/neon-executor";
import { seedProductsIfEmpty } from "../../src/db/seed";
import snapshot from "../../db/seed/catalogue.json" with { type: "json" };
import { historyLine } from "../../src/features/orders/agreed";
import { deletedOrder, deleteOrderData, deleteTicked, findCustomer, listDue, readCustomerSearch } from "../../src/features/orders/privacy";
import { getOrderReceipt, saveManualOrder } from "../../src/features/orders/save";
import { addOrderNote, assignOrder, changeOrderStatus, getOrder, liftHold, recordApproval, setAgreedPrice, setHold } from "../../src/features/orders/studio";
import { loadApprovedReviews, savePendingReview } from "../../src/features/reviews/store";
import { deleteReview, listReviews, reviewPhotoFile, setReviewStatus } from "../../src/features/reviews/studio";
import type { Staff } from "../../src/features/staff/store";
import { url } from "../helpers/neon-database";
import { request, run } from "../helpers/next-server";
import { form, loseConnection, meanwhile, orderStudio, placeOrder, serverLog, testOrder, testPhoto } from "../helpers/orders";

const why = "A test reason";
/** Ten in the morning in India on a day. */
const on = (day: string) => new Date(`${day}T10:00:00+05:30`);
/** What is due on a day, by the piece's name. */
async function dueOn(db: Db, owner: Staff, day: string) {
  const { due, held } = await listDue(db, owner, on(day));
  const lines = (list: typeof due) => list.map((line) => `${line.productName}: ${line.what} (${line.why}, kept until ${line.keptUntil})`).sort();
  return held.length > 0 ? { due: lines(due), held: lines(held) } : lines(due);
}

/** Everything every table of the database holds, as text. Files are in it as hex. */
async function everythingIn(db: Db): Promise<string> {
  const tables = await db.execute<{ name: string }>(sql`select format('%I.%I', table_schema, table_name) as name from information_schema.tables where table_type = 'BASE TABLE' and table_schema not in ('pg_catalog', 'information_schema')`);
  assert.ok(tables.rows.length > 25, "all tables are looked through");
  const rows = await Promise.all(tables.rows.map(async ({ name }) => `${name} ${JSON.stringify((await db.execute(sql`select to_jsonb(t) as row from ${sql.raw(name)} as t`)).rows)}`));
  return rows.join("\n");
}

/* -------------------------------------------------------------------------- */
/* The periods                                                                 */
/* -------------------------------------------------------------------------- */

test("photos are due 90 days after closing and the order 12 months after it, in days of India", async () => {
  const { db, owner, helper } = await orderStudio();
  const photos = [await testPhoto()];
  const close = async (productName: string, moment: string, to: "delivered" | "cancelled") => {
    const { code } = await placeOrder(db, { productName, photos }, new Date("2025-12-01T00:00:00Z"));
    await changeOrderStatus(db, owner, code, "confirmed", "", { now: new Date("2025-12-02T00:00:00Z") });
    assert.equal(await changeOrderStatus(db, owner, code, to, why, { now: new Date(moment) }), "done");
    return code;
  };
  // In India it is 16 January for both, just begun and nearly over.
  await close("Tray", "2026-01-15T18:30:00Z", "delivered");
  await close("Clock", "2026-01-16T18:29:59Z", "cancelled");
  // And already the 17th.
  await close("Table", "2026-01-16T18:30:00Z", "delivered");
  await placeOrder(db, { productName: "An open one", photos }, new Date("2020-01-01T00:00:00Z"));

  // 16 January and 90 days are 16 April: the last day the photos are kept.
  assert.deepEqual(await dueOn(db, owner, "2026-04-16"), []);
  assert.deepEqual(await dueOn(db, owner, "2026-04-17"), ["Clock: photos (photos, kept until 2026-04-16)", "Tray: photos (photos, kept until 2026-04-16)"]);
  assert.equal((await listDue(db, owner, new Date("2026-04-16T18:29:59Z"))).due.length, 0, "the day ends at midnight in India");
  assert.equal((await listDue(db, owner, new Date("2026-04-16T18:30:00Z"))).due.length, 2);
  assert.ok((await dueOn(db, owner, "2027-01-16") as string[]).every((line) => line.includes(": photos ")));
  assert.deepEqual(await dueOn(db, owner, "2027-01-17"), ["Clock: order (order, kept until 2027-01-16)", "Table: photos (photos, kept until 2026-04-17)", "Tray: order (order, kept until 2027-01-16)"], "an order that is due as a whole is listed once");
  assert.deepEqual(await listDue(db, helper, on("2030-01-01")), { due: [], held: [], more: false }, "only the owner sees what is due");
});

test("an inquiry that never became an order is due 90 days after the last contact, whatever that was", async () => {
  const { db, owner } = await orderStudio();
  const place = async (productName: string) => {
    const order = await placeOrder(db, { productName }, on("2026-01-01"));
    return order;
  };
  const note = (id: string, day: string) => db.insert(orderNotes).values({ orderId: id, body: "A test note", createdAt: on(day) });
  const quiet = await place("Quiet");
  const noted = await place("Noted");
  const asked = await place("Asked");
  const once = await place("Once confirmed");
  await note(quiet.id, "2026-01-05");
  await changeOrderStatus(db, owner, once.code, "confirmed", "", { now: on("2026-01-02") });
  await changeOrderStatus(db, owner, once.code, "new", why, { now: on("2026-01-03") });
  for (const { code } of [quiet, noted, asked, once]) await changeOrderStatus(db, owner, code, "cancelled", why, { now: on("2026-01-10") });
  await note(noted.id, "2026-02-01");
  await setAgreedPrice(db, owner, asked.code, 5000, null, on("2026-02-02"));

  // 10 January and 90 days are 10 April, 1 February and 90 days are 2 May.
  assert.deepEqual(await dueOn(db, owner, "2026-04-10"), []);
  assert.deepEqual(await dueOn(db, owner, "2026-04-11"), ["Quiet: order (inquiry, kept until 2026-04-10)"]);
  assert.deepEqual(await dueOn(db, owner, "2026-05-02"), ["Quiet: order (inquiry, kept until 2026-04-10)"]);
  assert.deepEqual(await dueOn(db, owner, "2026-05-03"), ["Noted: order (inquiry, kept until 2026-05-02)", "Quiet: order (inquiry, kept until 2026-04-10)"]);
  assert.equal((await dueOn(db, owner, "2026-05-04") as string[]).length, 3, "a line of the history counts like a note");
  assert.ok(!(await dueOn(db, owner, "2027-01-10") as string[]).some((line) => line.startsWith("Once")), "what was confirmed once is an order, and is kept for 12 months");
  assert.ok((await dueOn(db, owner, "2027-01-11") as string[]).includes("Once confirmed: order (order, kept until 2027-01-10)"));
  const [line] = (await listDue(db, owner, on("2026-05-03"))).due;
  assert.deepEqual([line.productName, line.lastContactOn, line.notes, line.photos], ["Quiet", "2026-01-10", 1, 0]);
});

test("deleting the photos is no contact with the customer, so the inquiry itself stays due when it was", async () => {
  const { db, owner } = await orderStudio();
  const { code, id } = await placeOrder(db, { productName: "Tray", photos: [await testPhoto()] }, on("2026-01-01"));
  await changeOrderStatus(db, owner, code, "cancelled", why, { now: on("2026-01-10") });
  await db.insert(orderNotes).values({ orderId: id, body: "A test note", createdAt: on("2026-02-01") });
  assert.deepEqual(await dueOn(db, owner, "2026-04-20"), ["Tray: photos (photos, kept until 2026-04-10)"]);
  assert.deepEqual(await deleteOrderData(db, owner, id, "photos", { by: "period" }, on("2026-04-20")), { ok: true, orderCode: code });
  assert.deepEqual(await dueOn(db, owner, "2026-05-02"), []);
  assert.deepEqual(await dueOn(db, owner, "2026-05-03"), ["Tray: order (inquiry, kept until 2026-05-02)"]);
});

/* -------------------------------------------------------------------------- */
/* What stops it                                                               */
/* -------------------------------------------------------------------------- */

test("an open order, a hold, a note or a second person between the list and the click stop the deletion", async () => {
  const { db, owner, helper } = await orderStudio();
  const inquiry = async (productName: string) => {
    const order = await placeOrder(db, { productName, photos: [await testPhoto()] }, on("2026-01-01"));
    await changeOrderStatus(db, owner, order.code, "cancelled", why, { now: on("2026-01-10") });
    return order;
  };
  const now = on("2026-06-01");
  const remove = (id: string, staff = owner) => deleteOrderData(db, staff, id, "order", { by: "period" }, now);
  const files = () => db.$count(storedFiles);
  const { code, id } = await inquiry("Tray");
  const stays = async (answer: Awaited<ReturnType<typeof remove>>, reason: string) => {
    assert.deepEqual(answer, { ok: false, why: reason, orderCode: code });
    assert.deepEqual([await db.$count(orders), await files(), await db.$count(orderPhotos), await db.$count(activityLog)], [1, 1, 1, 0], "nothing of it is gone, and the log says nothing");
  };

  assert.deepEqual(await remove(id, helper), { ok: false, why: "forbidden" });
  // Already so when the button is pressed.
  await setHold(db, owner, code, "A test hold", now);
  await stays(await remove(id), "held");
  await stays(await deleteOrderData(db, owner, id, "photos", { by: "request", askedOn: "2026-06-01" }, now), "held");
  assert.deepEqual(await dueOn(db, owner, "2026-09-01"), { due: [], held: ["Tray: order (inquiry, kept until 2026-08-30)"] }, "the page says what the hold stops");
  await liftHold(db, owner, code, why, "A test hold", on("2026-01-11"));
  await db.delete(orderEvents).where(sql`${orderEvents.details}->>'kind' = 'hold'`);

  // Or it happens in the very moment between the last look and the deletion.
  meanwhile("for update", () => setHold(db, owner, code, "A test hold", on("2026-01-12")));
  await stays(await remove(id), "held");
  await liftHold(db, owner, code, why, "A test hold", on("2026-01-13"));
  meanwhile("for update", () => changeOrderStatus(db, owner, code, "new", why, { now }));
  await stays(await remove(id), "open");
  await stays(await remove(id), "open");
  await stays(await deleteOrderData(db, owner, id, "order", { by: "request", askedOn: "2026-06-01" }, now), "open");
  await changeOrderStatus(db, owner, code, "cancelled", why, { now: on("2026-01-14") });
  await db.update(orderEvents).set({ createdAt: on("2026-01-14") });
  meanwhile("for update", () => addOrderNote(db, owner, code, "The customer called"));
  await stays(await remove(id), "notDue");
  await stays(await remove(id), "notDue");
  await db.delete(orderNotes);

  // Two people press at once: one deletes, the other is told, and the log has one line.
  meanwhile("for update", () => remove(id));
  assert.deepEqual(await remove(id), { ok: false, why: "gone", orderCode: code });
  assert.deepEqual(await remove(id), { ok: false, why: "gone" });
  assert.deepEqual([await db.$count(orders), await files(), await db.$count(activityLog)], [0, 0, 1]);

  // The same for the photos alone.
  const other = await inquiry("Clock");
  const photos = () => deleteOrderData(db, owner, other.id, "photos", { by: "period" }, now);
  meanwhile("for update", photos);
  assert.deepEqual(await photos(), { ok: false, why: "gone", orderCode: other.code });
  assert.equal(await db.$count(activityLog), 2);
});

test("when the line for the log cannot be written nothing is deleted", async () => {
  const { db, owner } = await orderStudio();
  const { code, id } = await placeOrder(db, { photos: [await testPhoto()] }, on("2026-01-01"));
  await changeOrderStatus(db, owner, code, "cancelled", why, { now: on("2026-01-10") });
  await db.execute(sql`alter table ${activityLog} add constraint no_lines check (summary = '')`);
  for (const what of ["photos", "order"] as const) await assert.rejects(deleteOrderData(db, owner, id, what, { by: "request", askedOn: "2026-01-11" }, on("2026-01-12")));
  assert.deepEqual([await db.$count(orders), await db.$count(storedFiles), await db.$count(orderPhotos)], [1, 1, 1]);
  assert.equal((await getOrder(db, owner, code))?.events.length, 2, "the history says nothing of it either");
});

/* -------------------------------------------------------------------------- */
/* What goes and what stays                                                    */
/* -------------------------------------------------------------------------- */

test("after a deletion no table holds anything of the customer, and the line in the log names nobody", async () => {
  const { db, owner, helper } = await orderStudio();
  const photo = await testPhoto("#a1b2c3");
  const marks = ["Zzname", "9000000077", "zzmail", "Zzstreet", "Zzfloor", "Zztown", "Zzstate", "399977", "Zznotes", "Zzanswer", "Zzstaffnote", "Zzreason", "Zzhold", "Zzconsent", photo.data.toString("hex").slice(0, 400)];
  const customer = {
    name: "Zzname Test Customer",
    phone: "919000000077",
    email: "zzmail@example.com",
    addressLine1: "1 Zzstreet",
    addressLine2: "Zzfloor",
    city: "Zztown",
    state: "Zzstate",
    pincode: "399977",
    notes: "Zznotes",
    answers: [{ question: "Name on the piece", answer: "Zzanswer" }],
    photos: [photo, photo],
  };
  const website = (await placeOrder(db, customer, on("2026-01-01"))).code;
  const manual = (await saveManualOrder(db, testOrder(customer), { by: owner, channel: "phone", consentNote: "Zzconsent", agreedPriceInr: 5000 }, on("2026-01-01")))!;
  const stays = await placeOrder(db, { name: "Test Customer Two", photos: [await testPhoto()] }, on("2026-01-01"));
  Object.assign(request, { db, staff: owner });
  const actions = await import("../../src/features/orders/studio-actions");
  for (const code of [website, manual]) {
    // All that Studio can do with an order, through its own buttons, so that the log has every kind of line.
    const press = async (action: (data: FormData) => Promise<{ error?: string }>, fields: Record<string, string | string[]>) => assert.equal((await action(form({ orderCode: code, ...fields }))).error, undefined);
    const seen = code === manual ? "5000" : "";
    await press(actions.assignAction, { staffId: helper.id });
    await press(actions.addNoteAction, { body: "Zzstaffnote", followUpOn: "" });
    await press(actions.recordApprovalAction, { item: ["size"], how: "phone", on: "2026-12-31", seen });
    await press(actions.reopenApprovalAction, { item: ["size"], reason: "Zzreason" });
    await press(actions.setAgreedPriceAction, { price: "6000", seen });
    await press(actions.changeStatusAction, { status: "confirmed", from: "new", reason: "" });
    await press(actions.setHoldAction, { reason: "Zzhold" });
    await press(actions.liftHoldAction, { reason: "Zzreason", seen: "Zzhold" });
    await press(actions.changeStatusAction, { status: "cancelled", from: "confirmed", reason: "Zzreason" });
  }
  const before = await everythingIn(db);
  for (const mark of marks) assert.ok(before.includes(mark), `the test itself would find ${mark}`);

  const ids = (await db.select({ id: orders.id, code: orders.orderCode }).from(orders)).filter((row) => row.code !== stays.code);
  const result = await deleteTicked(db, owner, ids.map(({ id }) => ({ id, what: "order" as const })), { by: "request", askedOn: "2027-01-01" });
  assert.deepEqual([result.deleted.map((item) => item.orderCode).sort(), result.refused, result.uncertain], [[website, manual].sort(), [], []]);

  const after = await everythingIn(db);
  for (const mark of marks) assert.ok(!after.includes(mark), `${mark} is still somewhere: ${after.split("\n").find((table) => table.includes(mark))?.slice(0, 300)}`);
  for (const { id } of ids) assert.ok(!after.includes(id), "nothing points at the order any more");
  // What is left is who did what and when, by the order ID.
  const lines = (await db.select().from(activityLog).where(eq(activityLog.entityId, website))).map((line) => line.summary);
  assert.ok(lines.includes(`Deleted all data of order ${website}: the customer asked for it on 1 January 2027`), lines.join("\n"));
  assert.equal(lines.length, 9);

  // The other order is untouched, and the public address of the deleted one leads nowhere.
  assert.equal((await getOrder(db, owner, stays.code))?.photos.length, 1);
  assert.equal(await db.$count(storedFiles), 1);
  assert.equal(await getOrderReceipt(db, website), undefined);
  assert.equal(await getOrder(db, owner, website), undefined);
  assert.equal((await deletedOrder(db, owner, website))?.by, "Owner");
  assert.equal(await deletedOrder(db, helper, website), undefined);
  assert.equal(await deletedOrder(db, owner, stays.code), undefined);
});

test("deleting only the photos keeps the order, which says so in its history", async () => {
  const { db, owner } = await orderStudio();
  const { code, id } = await placeOrder(db, { photos: [await testPhoto(), await testPhoto("#ffffff")] }, on("2026-01-01"));
  await changeOrderStatus(db, owner, code, "delivered", why, { now: on("2026-01-10") });
  const before = (await getOrder(db, owner, code))!;
  assert.deepEqual(await deleteOrderData(db, owner, id, "photos", { by: "period" }, on("2026-04-10")), { ok: false, why: "notDue", orderCode: code });
  assert.deepEqual(await deleteOrderData(db, owner, id, "photos", { by: "period" }, on("2026-04-11")), { ok: true, orderCode: code });
  assert.deepEqual([await db.$count(storedFiles), await db.$count(orderPhotos)], [0, 0], "the files themselves are gone");
  const after = (await getOrder(db, owner, code))!;
  assert.deepEqual(after, { ...before, photos: [], events: after.events });
  assert.deepEqual(after.events.slice(1), before.events);
  assert.deepEqual([historyLine(after.events[0], after).text, after.events[0].by], ["The 2 reference photos were deleted", "Owner"]);
  const [line] = await db.select({ summary: activityLog.summary, action: activityLog.action }).from(activityLog);
  assert.deepEqual(line, { action: "order.photos", summary: `Deleted the photos of order ${code}: more than 90 days since it was closed` });
  assert.equal(await deletedOrder(db, owner, code), undefined, "the order itself is not deleted");
});

/* -------------------------------------------------------------------------- */
/* A customer asked                                                            */
/* -------------------------------------------------------------------------- */

test("a customer is found by a phone number written in any way, by email or by order ID", () => {
  for (const typed of ["9000000001", "90000 00001", "+91 90000-00001", "+91 (0) 90000 00001", "0091 9000000001", "090000.00001", " 919000000001 ", "९०००० ००००१", "+૯૧ ૯૦૦૦૦ ૦૦૦૦૧"]) assert.deepEqual(readCustomerSearch(typed), { by: "phone", end: "9000000001" }, typed);
  assert.deepEqual(readCustomerSearch("+44 20 7946 0958"), { by: "phone", end: "2079460958" });
  assert.deepEqual(readCustomerSearch(" One@Example.com "), { by: "email", email: "one@example.com" });
  assert.deepEqual(readCustomerSearch("rla-7kq4m-x2pdb"), { by: "code", code: "RLA-7KQ4M-X2PDB" });
  for (const typed of ["", "90000", "Test Customer One", "%", "one@", "RLA-7KQ4M"]) assert.equal(readCustomerSearch(typed), undefined, `${typed} would find other people too`);
});

test("the search shows every order of the person, what would go, and what stops it", async () => {
  const { db, owner, helper } = await orderStudio();
  const open = await placeOrder(db, { phone: "919000000001", email: "One@example.com" }, on("2026-01-05"));
  const closed = await placeOrder(db, { phone: "919000000001", photos: [await testPhoto()] }, on("2026-01-04"));
  const held = await placeOrder(db, { phone: "919000000002", email: "one@EXAMPLE.com" }, on("2026-01-03"));
  const third = await placeOrder(db, { phone: "919000000002" }, on("2026-01-02"));
  const stranger = await placeOrder(db, { phone: "919000000003", email: "three@example.com" }, on("2026-01-01"));
  await changeOrderStatus(db, owner, closed.code, "confirmed", "", { now: on("2026-01-05") });
  for (const { code } of [closed, held]) await changeOrderStatus(db, owner, code, "cancelled", why, { now: on("2026-01-10") });
  await setHold(db, owner, held.code, "A test hold", on("2026-01-11"));

  const found = (await findCustomer(db, owner, "+91 90000-00001"))!;
  assert.deepEqual(
    found.map((line) => [line.orderCode, line.direct, line.stopped, line.keptUntil, line.photos, line.holdReason]),
    [
      [open.code, true, "open", null, 0, null],
      [closed.code, true, null, "2027-01-10", 1, null],
      [held.code, false, "held", "2026-04-11", 0, "A test hold"],
      [third.code, false, "open", null, 0, null],
    ],
    "also the orders with the same email address, and those with that one's number",
  );
  assert.deepEqual((await findCustomer(db, owner, third.code))?.map((line) => [line.orderCode, line.direct]), [[open.code, false], [closed.code, false], [held.code, false], [third.code, true]]);
  assert.equal((await findCustomer(db, owner, "ONE@example.com"))?.filter((line) => line.direct).length, 2);
  assert.deepEqual((await findCustomer(db, owner, stranger.code))?.map((line) => line.orderCode), [stranger.code]);
  assert.deepEqual(await findCustomer(db, owner, "9111111111"), []);
  assert.equal(await findCustomer(db, owner, "one"), undefined);
  assert.deepEqual(await findCustomer(db, helper, "9000000001"), [], "only the owner may look");
});

/* -------------------------------------------------------------------------- */
/* The buttons                                                                 */
/* -------------------------------------------------------------------------- */

test("the buttons delete what was ticked, one by one, and say what was not deleted and why", async () => {
  const { db, owner, helper } = await orderStudio();
  const { deleteDueAction, deleteOnRequestAction, findCustomerAction } = await import("../../src/features/orders/privacy-actions");
  Object.assign(request, { db, staff: owner });
  const long = on("2024-01-10");
  const make = async (status: "delivered" | "cancelled" | null, now = long) => {
    const order = await placeOrder(db, { name: "Secret Name", photos: [await testPhoto()] }, on("2024-01-01"));
    if (status) await changeOrderStatus(db, owner, order.code, status, why, { now });
    return order;
  };
  const [whole, photosOnly, held, open, recent] = [await make("delivered"), await make("delivered"), await make("delivered"), await make(null), await make("delivered", new Date())];
  await setHold(db, owner, held.code, "Secret hold", long);

  assert.deepEqual(await deleteDueAction(form({})), { error: "Tick at least one order first." });
  assert.equal((await deleteDueAction(form({ order: "not-an-id" }))).error, "That could not be sent. Reload the page and try again.");
  assert.equal((await deleteDueAction(form({ order: Array.from({ length: 51 }, () => whole.id) }))).error, "Tick at most 50 at a time.");
  const answer = await deleteDueAction(form({ order: [whole.id, held.id, recent.id], photos: [photosOnly.id, whole.id, open.id] }));
  assert.equal(answer.done, `Deleted for good: the data of order ${whole.code}. The photos of this order are deleted for good: ${photosOnly.code}.`);
  for (const sentence of [`Order ${held.code} is on hold, so it was not deleted.`, `Order ${recent.code} is not due any more`, `Order ${open.code} is not finished`]) assert.ok(answer.error?.includes(sentence), answer.error);
  assert.deepEqual(answer.deleted?.sort(), [whole.id, photosOnly.id].sort());

  // A customer's request needs its date, and then the period does not matter. A hold does.
  const request_ = (fields: Record<string, string | string[]>) => deleteOnRequestAction(form(fields));
  assert.equal((await request_({ order: recent.id, askedOn: "" })).error, "Choose the day on which the customer asked for it.");
  assert.match((await request_({ order: recent.id, askedOn: "2999-01-01" })).error!, /today, or a day within the last year/);
  assert.match((await request_({ order: recent.id, askedOn: "2017-01-02" })).error!, /today, or a day within the last year/);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
  assert.deepEqual(await request_({ order: recent.id, askedOn: today }), { done: `Deleted for good: the data of order ${recent.code}.`, deleted: [recent.id] });
  assert.match((await request_({ order: held.id, askedOn: today })).error!, /is on hold, so it was not deleted\.$/);

  const found = await findCustomerAction({ search: "90000 00001" });
  assert.ok(found.ok && found.lines.length === 3);
  const unclear = await findCustomerAction({ search: "Secret" });
  assert.ok(!unclear.ok && /^Write the whole phone number/.test(unclear.error));

  // The answer is lost on the way back: it is deleted, but nobody may say so for certain.
  const lost = await make("delivered");
  loseConnection("for update", { arrives: true });
  const told = await serverLog(async () => assert.match((await deleteDueAction(form({ order: lost.id }))).error!, /^It is not certain that one of the orders was deleted\. Reload the page/));
  assert.ok(!told.includes("Secret"), told);
  assert.match((await deleteDueAction(form({ order: lost.id }))).error!, /was deleted already/);

  const left = await db.$count(orders);
  request.staff = helper;
  assert.equal((await run(() => deleteDueAction(form({ order: held.id })))).to, "/studio");
  assert.equal((await run(() => findCustomerAction({ search: "9000000001" }))).to, "/studio");
  assert.equal(await db.$count(orders), left);
});

/* -------------------------------------------------------------------------- */
/* Reviews                                                                     */
/* -------------------------------------------------------------------------- */

test("the owner deletes a hidden review for good, with its photo, and no other", async () => {
  const { db, owner, helper } = await orderStudio();
  await seedProductsIfEmpty(neonExecutor(url), snapshot);
  const [{ id: productId }] = await db.select({ id: products.id }).from(products).limit(1);
  const photo = await testPhoto("#a1b2c3");
  for (const name of ["Zzname Test Customer", "Test Customer Two"]) await savePendingReview(db, productId, { rating: 5, name, body: `Words of ${name}` }, "en", photo);
  const review = (await listReviews(db)).find((one) => one.authorName.startsWith("Zzname"))!;
  const { deleteReviewAction, setReviewStatusAction } = await import("../../src/features/reviews/studio-actions");
  Object.assign(request, { db, staff: owner });

  assert.equal(await deleteReview(db, helper, review.id), "forbidden");
  assert.equal(await deleteReview(db, owner, "not-an-id"), "gone");
  assert.equal(await deleteReview(db, owner, review.id), "notHidden", "one that waits is hidden first");
  await setReviewStatusAction(form({ reviewId: review.id, status: "approved" }));
  assert.deepEqual(await run(() => deleteReviewAction(form({ reviewId: review.id }))), { answer: { error: "Hide this review first. Only a hidden review can be deleted." }, cleared: [] });
  await setReviewStatusAction(form({ reviewId: review.id, status: "hidden" }));
  // Shown again in the moment of the click.
  meanwhile("for update", () => setReviewStatus(db, owner, review.id, "approved"));
  assert.equal(await deleteReview(db, owner, review.id), "notHidden");
  assert.equal((await loadApprovedReviews(db, productId)).length, 1);
  await setReviewStatus(db, owner, review.id, "hidden");

  assert.deepEqual(await run(() => deleteReviewAction(form({ reviewId: review.id }))), { answer: { done: "The review is deleted for good." }, cleared: ["reviews"] });
  assert.deepEqual((await run(() => deleteReviewAction(form({ reviewId: review.id })))).answer, { done: "This review was deleted already." });
  assert.equal(await reviewPhotoFile(db, review.id), undefined);
  assert.deepEqual([await db.$count(reviews), await db.$count(storedFiles)], [1, 1], "the other review keeps its photo");
  assert.ok(!(await everythingIn(db)).includes("Zzname"));
  const [line] = await db.select({ summary: activityLog.summary, entityId: activityLog.entityId }).from(activityLog).where(eq(activityLog.action, "review.delete"));
  assert.deepEqual(line, { summary: "Deleted a hidden review for good", entityId: review.id });

  // A lost answer promises nothing, and the website is made anew in any case.
  const [other] = await listReviews(db);
  await setReviewStatus(db, owner, other.id, "hidden");
  loseConnection("for update", { arrives: true });
  let lost;
  const told = await serverLog(async () => (lost = await run(() => deleteReviewAction(form({ reviewId: other.id })))));
  assert.deepEqual(lost, { answer: { error: "It is not certain that this review was deleted. Reload the page to see whether it is still there." }, cleared: ["reviews"] });
  assert.ok(!told.includes("Test Customer"), told);
  assert.equal(await db.$count(reviews), 0);
});

test("a deleted order leaves the log readable, also after the person who deleted it is gone", async () => {
  const { db, owner, helper } = await orderStudio();
  const { code, id } = await placeOrder(db, {}, on("2026-01-01"));
  await assignOrder(db, owner, code, helper.id, { now: on("2026-01-02") });
  await recordApproval(db, helper, code, { items: ["size"], how: "phone", on: "2026-01-02", seenPrice: null }, on("2026-01-02"));
  await changeOrderStatus(db, helper, code, "cancelled", why, { now: on("2026-01-10") });
  assert.ok((await deleteOrderData(db, owner, id, "order", { by: "period" }, on("2026-04-11"))).ok);
  await db.execute(sql`delete from staff where id = ${owner.id}`);
  const [line] = await db.select({ summary: activityLog.summary, by: activityLog.staffName, staffId: activityLog.staffId }).from(activityLog);
  assert.deepEqual(line, { summary: `Deleted all data of order ${code}: it never became an order, and the last contact was more than 90 days ago`, by: "Owner", staffId: null });
});
