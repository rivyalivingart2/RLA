import assert from "node:assert/strict";
import { test } from "node:test";
import { arranged, findCard, movesOf, neighbour, stillGoing, withWords, type Card, type Column } from "../../src/components/studio/orders/board/board-doc";
import { ordersHref, readOrderView } from "../../src/components/studio/orders/list/address";
import { neededWords, phoneWords, pieceDetail, shortDay } from "../../src/components/studio/orders/list/words";
import { agreementOf, briefOf, cameFrom, historyRows, mayGo, noteRows, since } from "../../src/components/studio/orders/order/order-words";
import { openSearch, sealSearch } from "../../src/features/orders/search";
import { getOrder, listOrderPage, recordApproval, setAgreedPrice, changeOrderStatus, getBoard, addOrderNote } from "../../src/features/orders/studio";
import { request, run } from "../helpers/next-server";
import { form, orderStudio, placeOrder } from "../helpers/orders";

const today = "2027-01-02";
/** The words as a person reads them: spaces that may not end a line count as spaces. */
const plain = (text: string) => text.replaceAll("\u00a0", " ");
const needed = (neededBy: string | null, status: "new" | "delivered" = "new") => {
  const { text, mark } = neededWords({ status, neededBy }, today);
  return [plain(text), mark];
};

test("the date needed is said in words, near and past", () => {
  assert.deepEqual(needed("2027-01-02"), ["Needed today", "soon"]);
  assert.deepEqual(needed("2027-01-03"), ["Needed 3 Jan, tomorrow", "soon"]);
  assert.deepEqual(needed("2027-01-09"), ["Needed 9 Jan, in 7 days", "soon"]);
  assert.deepEqual(needed("2027-01-10"), ["Needed 10 Jan", null]);
  assert.deepEqual(needed("2027-01-01"), ["Needed 1 Jan, 1 day late", "past"]);
  assert.deepEqual(needed("2026-12-30"), ["Needed 30 Dec, 3 days late", "past"]);
  assert.deepEqual(needed("2028-02-01"), ["Needed 1 Feb 2028", null]);
  assert.deepEqual(needed(null), ["No date given", null]);
  // A delivered order is never late.
  assert.deepEqual(needed("2026-12-30", "delivered"), ["Needed 30 Dec 2026", null]);
  assert.equal(plain(neededWords({ status: "new", neededBy: "2026-12-30" }, today, { year: true }).text), "Needed 30 Dec 2026, 3 days late");
  assert.equal(shortDay("2027-03-14", today), "14 Mar");
  assert.equal(shortDay("2026-03-14", today), "14 Mar 2026");
});

test("a phone number and the details of a piece read well", () => {
  assert.equal(phoneWords("919000000001"), "+91 90000 00001");
  assert.equal(phoneWords("447700900123"), "+447700900123");
  assert.equal(pieceDetail({ variantName: "A3", quantity: 2 }), "A3, 2 pieces");
  assert.equal(pieceDetail({ variantName: null, quantity: 1 }), "");
});

test("the address of the list keeps the view, the search, the status and the page", () => {
  assert.equal(ordersHref(), "/studio/orders");
  assert.equal(ordersHref({ view: "board", sealed: "abc_-1", status: "open", page: 3 }), "/studio/orders?view=board&q=abc_-1&status=open");
  assert.equal(ordersHref({ sealed: "abc", page: 2 }), "/studio/orders?q=abc&page=2");
  assert.deepEqual(readOrderView({ view: "table", q: ["a", "b"], status: "lost", page: "-1" }, () => "never asked"), { view: "list", search: "", sealed: "", status: "", page: 1 });
});

test("what was searched for stands in the address so that only this server can read it, for the person who typed it", () => {
  const one = "00000000-0000-4000-8000-000000000001";
  for (const typed of ["Test Customer One", "90000 00001", "ring & cube", "\u0a9f\u0ac7\u0ab8\u0acd\u0a9f \u0939\u093f\u0928\u094d\u0926\u0940"]) {
    const at = { view: "list", search: typed, sealed: sealSearch(` ${typed} `, one), status: "making", page: 2 } as const;
    const address = ordersHref(at);
    assert.ok(![typed, encodeURIComponent(typed), Buffer.from(typed).toString("base64url")].some((text) => address.includes(text)), address);
    const query = Object.fromEntries(new URLSearchParams(address.split("?")[1]));
    assert.deepEqual(readOrderView(query, (sealed) => openSearch(sealed, one)), at);
    // Somebody else's link, a changed one and one written by hand show every order, and not what was typed.
    const nothing = { ...at, search: "", sealed: "" };
    assert.deepEqual(readOrderView(query, (sealed) => openSearch(sealed, "00000000-0000-4000-8000-000000000002")), nothing);
    assert.deepEqual(readOrderView({ ...query, q: `${query.q.startsWith("A") ? "B" : "A"}${query.q.slice(1)}` }, (sealed) => openSearch(sealed, one)), nothing);
    assert.deepEqual(readOrderView({ ...query, q: typed }, (sealed) => openSearch(sealed, one)), nothing);
  }
  assert.equal(sealSearch("  ", one), "");
  assert.equal(openSearch(sealSearch("x".repeat(300), one), one).length, 100);
});

const card = (orderCode: string, status: Card["status"], neededBy: string | null = null): Card => ({
  orderCode,
  status,
  productName: "Test piece",
  variantName: null,
  quantity: 1,
  customerName: "Test Customer One",
  neededBy,
  needed: { text: "", mark: null },
  delivered: "",
  assignedName: null,
  source: "website",
  open: [],
});
const board = (): Column[] => [
  { status: "new", cards: [card("A", "new", "2027-01-05"), card("B", "new", "2027-02-01"), card("C", "new")], total: 103 },
  { status: "confirmed", cards: [card("D", "confirmed", "2027-01-04"), card("E", "confirmed", "2027-01-20"), card("F", "confirmed")], total: 3 },
  { status: "making", cards: [], total: 0 },
  { status: "shipped", cards: [], total: 0 },
  { status: "delivered", cards: [card("G", "delivered")], total: 1 },
];
const codes = (columns: Column[]) => columns.map((column) => column.cards.map((one) => one.orderCode).join(""));

test("a move shows at once, in the place its date gives it", () => {
  const before = board();
  const after = arranged(before, { A: { to: "confirmed", now: "sending" }, C: { to: "delivered", now: "asking" } });
  assert.deepEqual(codes(after), ["B", "DAEF", "", "", "CG"]);
  assert.deepEqual(after.map((column) => column.total), [101, 4, 0, 0, 2]);
  assert.equal(findCard(after, "A")?.card.status, "confirmed");
  // What the server sent is never changed.
  assert.deepEqual(codes(before), ["ABC", "DEF", "", "", "G"]);
  // Without a date it goes to the end, also behind others without one.
  assert.deepEqual(codes(arranged(before, { C: { to: "confirmed", now: "sending" } }))[1], "DEFC");
});

test("a cancelled order and one that is gone leave the board, and a card that is not there does no harm", () => {
  const after = arranged(board(), { A: { to: "cancelled", now: "answered" }, D: { to: null, now: "answered" }, Z: { to: "making", now: "sending" } });
  assert.deepEqual(codes(after), ["BC", "EF", "", "", "G"]);
  assert.deepEqual(after.map((column) => column.total), [102, 2, 0, 0, 1]);
});

test("new columns from the server replace the moves it has answered, and keep what is still going on", () => {
  const moves = { A: { to: "confirmed", now: "answered" }, B: { to: "making", now: "sending" }, C: { to: "cancelled", now: "asking" } } as const;
  assert.deepEqual(Object.keys(stillGoing(moves)), ["B", "C"]);
});

test("the keyboard goes on to the next card, or to the one above the last", () => {
  const [column] = board();
  assert.equal(neighbour(column, "A"), "B");
  assert.equal(neighbour(column, "C"), "B");
  assert.equal(neighbour({ ...column, cards: [column.cards[0]] }, "A"), null);
});

test("Move to offers every other step and cancelling, and knows which of them ask for a reason", () => {
  const steps = (status: Card["status"], open: Card["open"]) => movesOf({ status, open }).map(({ to, why }) => `${to}:${why ?? ""}`);
  assert.deepEqual(steps("confirmed", ["price"]), ["new:back", "making:approval", "shipped:approval", "delivered:approval", "cancelled:cancel"]);
  assert.deepEqual(steps("confirmed", []), ["new:back", "making:", "shipped:", "delivered:", "cancelled:cancel"]);
  assert.deepEqual(steps("delivered", []), ["new:back", "confirmed:back", "making:back", "shipped:back", "cancelled:cancel"]);
});

test("the board and the page of an order hand nothing to the browser that they do not show", async () => {
  const { db, owner } = await orderStudio();
  const { code } = await placeOrder(db, { neededBy: "2027-01-04", email: "test.one@example.com", notes: "A private wish", quantity: 2, priceInr: 4500 });
  const sent = JSON.stringify(withWords(await getBoard(db, owner, {}, today), today));
  assert.match(sent, new RegExp(code));
  for (const hidden of ["9000000001", "test.one@example.com", "Test Road", "private wish", "4500", "Deep green"]) assert.ok(!sent.includes(hidden), hidden);
  // The search of the address is the one the list goes by.
  assert.equal((await listOrderPage(db, owner, { search: openSearch(sealSearch(` ${code} `, owner.id), owner.id) })).total, 1);
});

test("a delivered card says when it was delivered, also in the moment it is put there", async () => {
  const { db, owner } = await orderStudio();
  const now = new Date("2027-01-02T08:00:00Z");
  const codes = { old: "2026-12-28T20:00:00Z", fresh: "2027-01-02T05:00:00Z" };
  for (const closedAt of Object.values(codes)) {
    const { code } = await placeOrder(db, { neededBy: "2026-12-20" });
    await changeOrderStatus(db, owner, code, "delivered", "Handed over in the shop", { now: new Date(closedAt) });
  }
  const { code } = await placeOrder(db, { neededBy: "2027-01-04" });
  const columns = withWords(await getBoard(db, owner, {}, today, now), today);
  // In India the older one was closed on the 29th already.
  assert.deepEqual(columns[4].cards.map((one) => one.delivered), ["Delivered today", "Delivered 29 Dec"]);
  assert.equal(arranged(columns, { [code]: { to: "delivered", now: "sending" } })[4].cards[0].delivered, "Delivered today");
});

test("searching opens the list or the board at an address that holds nothing of what was typed", async () => {
  const { db, owner } = await orderStudio();
  Object.assign(request, { db, staff: owner });
  const { searchOrdersAction } = await import("../../src/features/orders/studio-actions");
  const search = async (fields: Record<string, string>) => (await run(() => searchOrdersAction(form(fields)))).to ?? "";
  const address = await search({ search: " Test Customer One ", view: "board", status: "making" });
  const query = new URL(address, "http://localhost").searchParams;
  assert.deepEqual([query.get("view"), query.get("status"), openSearch(query.get("q") ?? "", owner.id)], ["board", "making", "Test Customer One"]);
  assert.ok(!/test|customer/i.test(address.replace(query.get("q")!, "")));
  assert.equal(await search({ search: "  ", view: "list", status: "" }), "/studio/orders");
  assert.equal(await search({ view: "table", status: "lost" }), "/studio/orders", "what cannot be is left out");
});

test("the page of an order says what was agreed, where it came from and since when it stands there", async () => {
  const { db, owner } = await orderStudio();
  const { code } = await placeOrder(db, { quantity: 2, priceInr: 4500, notes: "A wish" }, new Date("2026-12-30T05:25:00Z"));
  await setAgreedPrice(db, owner, code, 8500, null, new Date("2027-01-01T05:00:00Z"));
  await recordApproval(db, owner, code, { items: ["design", "price"], how: "inPerson", on: "2027-01-01", seenPrice: 8500 }, new Date("2027-01-01T06:00:00Z"));
  await setAgreedPrice(db, owner, code, 9000, 8500, new Date("2027-01-01T07:00:00Z"));
  await changeOrderStatus(db, owner, code, "confirmed", "", { now: new Date("2027-01-01T20:00:00Z") });
  await addOrderNote(db, owner, code, "To be done later", "2027-02-01");
  await addOrderNote(db, owner, code, "Due now", "2027-01-01");
  await addOrderNote(db, owner, code, "No date");
  const order = (await getOrder(db, owner, code))!;

  const agreement = agreementOf(order, today);
  assert.equal(agreement.agreed, "₹9,000 for all 2 pieces");
  assert.equal(agreement.shown, "₹4,500 for one piece");
  assert.deepEqual(agreement.lines.slice(0, 2).map((line) => line.text), ["Approved 1 Jan, in person", "Not yet"]);
  assert.equal(agreement.lines.find((line) => line.item === "price")?.text, "Not yet: the price changed");

  assert.equal(plain(cameFrom(order)), "Ordered 30 Dec 2026, 10:55 am, on the website, in English.");
  assert.equal(cameFrom({ ...order, source: "manual", channel: "visit" }), "Added by hand on 30 Dec 2026. It came with a visit.");
  assert.equal(cameFrom({ ...order, source: "manual", channel: "other" }), "Added by hand on 30 Dec 2026.");
  // 8 in the evening in London is the next day in India.
  assert.equal(since(order), "since 2 Jan 2027");

  // The customer's words as they came, with the website's price for one piece.
  assert.deepEqual(briefOf(order).filter(([question]) => ["Pieces", "Price on the website", "Customer's notes"].includes(question)).map(([, answer]) => answer), ["2", "₹4,500 for one piece", "A wish"]);
  assert.deepEqual(historyRows(order.events, order).map((row) => row.text).slice(0, 2), ["New to Confirmed", "Agreed price changed from ₹8,500 to ₹9,000"]);
  // What is due to follow up comes first.
  assert.deepEqual(noteRows(order.staffNotes, today).map((note) => [note.body, note.due])[0], ["Due now", true]);
});

test("a closed order says when its photos and when all of it may go", () => {
  const order = { status: "delivered", closedAt: new Date("2026-12-03T06:00:00Z"), photos: [{ id: "1", bytes: 1 }] } as const;
  assert.equal(mayGo({ ...order, photos: [...order.photos] }, "2027-12-03", today), "Delivered on 3 Dec 2026. The photos may go from 4 Mar 2027, and the whole order may go from 4 Dec 2027. Nothing is ever deleted by itself.");
  assert.equal(mayGo({ ...order, photos: [] }, "2027-12-03", "2027-12-04"), "Delivered on 3 Dec 2026. The whole order has been due to go since 4 Dec 2027. Nothing is ever deleted by itself.");
});
