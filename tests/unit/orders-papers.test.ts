import assert from "node:assert/strict";
import { afterEach, mock, test } from "node:test";
import { AppRouterContext, type AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { designsFound } from "../../src/components/studio/creations/creation-doc";
import { customOrderFields } from "../../src/features/orders/custom";
import { exportHeaders } from "../../src/features/orders/export-headers";
import { checkManualOrder, manualQuestions } from "../../src/features/orders/manual";
import { deleteOrderData, findCustomer, listDue, type CustomerLine } from "../../src/features/orders/privacy";
import { saveManualOrder } from "../../src/features/orders/save";
import { addOrderNote, changeOrderStatus, getOrder, recordApproval, setAgreedPrice, setHold } from "../../src/features/orders/studio";
import { request } from "../helpers/next-server";
import { orderStudio, placeOrder, testOrder, testPhoto } from "../helpers/orders";

/* What Studio prints, hands out and says about an order: the card, the export window, the page on customers' data and the form for an order by hand. Every customer is made up. */

const code = "RLA-7KQ4M-X2PDB";
const noRouter: AppRouterInstance = { push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} } as unknown as AppRouterInstance;
const draw = (node: ReactNode) => renderToStaticMarkup(createElement(AppRouterContext.Provider, { value: noRouter }, node)).replaceAll("&#x27;", "'").replaceAll("&quot;", '"');
const wordsOf = (node: ReactNode) => draw(node).replace(/<[^>]+>/g, "");

afterEach(() => mock.restoreAll());

/* -------------------------------------------------------------------------- */
/* The card                                                                    */
/* -------------------------------------------------------------------------- */

test("the card names nobody and no price until the customer's details are ticked, and never the price", async () => {
  const { orderCardOf } = await import("../../src/components/studio/orders/card/card-doc");
  const { CardSheet } = await import("../../src/components/studio/orders/card/card-sheet");
  const { CardScreen } = await import("../../src/components/studio/orders/card/card-screen");
  const { db, owner } = await orderStudio();
  const placed = await placeOrder(db, { quantity: 2, variantName: "A3", priceInr: 4500, neededBy: "2027-01-09", notes: "Please keep the gold thread in sight.", email: "test.one@example.com", photos: [await testPhoto(), await testPhoto()] });
  await setAgreedPrice(db, owner, placed.code, 8500, null);
  await recordApproval(db, owner, placed.code, { items: ["design", "size"], how: "phone", on: "2027-01-01", seenPrice: null });
  await addOrderNote(db, owner, placed.code, "Only for Studio");
  const order = (await getOrder(db, owner, placed.code))!;
  const card = orderCardOf(order, { src: "/media/generated/test.webp", focalX: 50, focalY: 50, alt: "A test picture", visualization: true }, new Date("2027-01-02T08:35:00Z"));

  const sheet = (personal: boolean, photos: string[]) => draw(createElement(CardSheet, { card, personal, photos }));
  const plain = sheet(false, []);
  for (const secret of ["Test Customer One", "90000", "1 Test Road", "Surat", "395007", "test.one@example.com", "₹", "4,500", "8,500", "/studio/files/order/", "Only for Studio"]) assert.ok(!plain.includes(secret), secret);
  for (const shown of [placed.code, "Needed by 9 January 2027", "Test piece", "A3", "2 pieces", "Design visualization", "Colour direction", "Deep green", "Please keep the gold thread in sight.", "Approved by the customer:</strong> design and size", "Not approved yet:</strong> spelling, colours, price and start date", "As it stood on 2 January 2027, 2:05 pm. Status then: New."]) assert.ok(plain.includes(shown), shown);

  const full = sheet(true, card.photos);
  for (const shown of ["Test Customer One", "+91 90000 00001", "1 Test Road", "Surat, Gujarat 395007", ...order.photos.map(({ id }) => `/studio/files/order/${id}`)]) assert.ok(full.includes(shown), shown);
  assert.ok(!/₹|4,500|8,500/.test(full), "the price is on neither");

  // The page itself opens with both ticks off.
  const screen = draw(createElement(CardScreen, { card }));
  assert.ok(!screen.includes("checked=") && !screen.includes("Test Customer One") && !screen.includes("/studio/files/order/"));
  assert.match(screen, /With the reference photos \(2\)/);
  assert.ok(!/size:/.test(screen), "the choice of A4 or A5 is left to the print window");

  // On the first day the order ID alone leads to the customer's details, so the screen says it while they are not ticked.
  const made = (source: "website" | "manual", now: string) => orderCardOf({ ...order, source, createdAt: new Date("2027-01-01T06:00:00Z") }, undefined, new Date(now));
  const fresh = made("website", "2027-01-02T06:00:00Z");
  assert.match(fresh.receipt.replaceAll("\u00a0", " "), /^Until 2 Jan 2027, 11:30 am the order ID on this card opens the customer's receipt/);
  assert.ok(draw(createElement(CardScreen, { card: fresh })).includes("Keep the card in the studio until then."));
  assert.deepEqual([made("website", "2027-01-02T06:00:01Z").receipt, made("manual", "2027-01-01T07:00:00Z").receipt], ["", ""]);

  const bare = orderCardOf({ ...order, neededBy: null, photos: [], answers: [], notes: "", addressLines: [] }, undefined, new Date());
  const empty = draw(createElement(CardSheet, { card: bare, personal: true, photos: [] }));
  assert.ok(empty.includes("No date given") && empty.includes("No address yet") && !empty.includes("What the customer asked for") && !empty.includes("Design visualization"));
  assert.doesNotMatch(draw(createElement(CardScreen, { card: bare })), /reference photos/);
  assert.match(draw(createElement(CardSheet, { card: { ...card, picture: { ...card.picture!, visualization: false } }, personal: false, photos: [] })), /Photo of a real finished piece/);
});

/* -------------------------------------------------------------------------- */
/* The page of an order                                                        */
/* -------------------------------------------------------------------------- */

test("the page of an order says when it was saved at the first try, and after a deletion why and by whom", async () => {
  const { db, owner } = await orderStudio();
  Object.assign(request, { db, staff: owner });
  const { default: OrderPage } = await import("../../src/app/studio/(panel)/orders/[orderCode]/page");
  const page = async (orderCode: string, query: Record<string, string> = {}) => draw((await OrderPage({ params: Promise.resolve({ orderCode }), searchParams: Promise.resolve(query) })) as ReactNode);
  const added = (await saveManualOrder(db, testOrder(), { by: owner, channel: "phone", consentNote: "Agreed in the test", agreedPriceInr: null }))!;
  const said = "This order was saved at the first try, so nothing was added twice.";
  assert.ok((await page(added, { saved: "before" })).includes(said));
  assert.ok(!(await page(added)).includes(said));

  const { code: gone, id } = await placeOrder(db);
  await changeOrderStatus(db, owner, gone, "cancelled", "A test reason");
  assert.ok((await page(gone)).includes("Nothing is ever deleted by itself."), "a closed order says how long it is kept");
  assert.ok((await deleteOrderData(db, owner, id, "order", { by: "request", askedOn: "2027-01-01" })).ok);
  const left = await page(gone);
  assert.ok(left.includes(`Deleted all data of order ${gone}: the customer asked for it on 1 January 2027. By Owner.`) && left.includes(`Nothing of this order is left in Studio. Only the activity log still names ${gone}.`), left);
});

/* -------------------------------------------------------------------------- */
/* The export window                                                           */
/* -------------------------------------------------------------------------- */

test("the file of the order list is fetched, and every way it can fail is said in a sentence", async () => {
  const { fetchOrderFile, onItsWay } = await import("../../src/components/studio/orders/export/order-file");
  const sent: FormData[] = [];
  const answers = (answer: () => Response) =>
    mock.method(globalThis, "fetch", async (_address: string, init: RequestInit) => {
      sent.push(init.body as FormData);
      return answer();
    });
  const choice = { from: "2027-01-01", to: "", status: "open", personal: false };
  const csv = { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="rivya-orders-2027-01-02.csv"' };
  const failed = async () => {
    const result = await fetchOrderFile(choice);
    return result.ok ? "ok" : result.error;
  };

  answers(() => new Response("Order ID\r\n", { headers: csv }));
  const file = await fetchOrderFile(choice);
  assert.ok(file.ok);
  assert.deepEqual([file.name, await file.file.text()], ["rivya-orders-2027-01-02.csv", "Order ID\r\n"]);
  // What the window says goes by the file, because its own count may have failed.
  assert.equal(onItsWay(file), "The file is on its way to your downloads.");
  answers(() => new Response("Order ID\r\n", { headers: { ...csv, [exportHeaders.rows]: "5000", [exportHeaders.total]: "5200" } }));
  const cut = await fetchOrderFile(choice);
  assert.ok(cut.ok);
  assert.equal(onItsWay(cut), "The file with the newest 5,000 of 5,200 orders is on its way to your downloads. The older ones are not in it: choose a shorter time to get them.");
  assert.equal(onItsWay({ rows: 1, total: 1 }), "The file with 1 order is on its way to your downloads.");
  assert.deepEqual([...sent[0]], [["from", "2027-01-01"], ["to", ""], ["status", "open"]], "without the tick nothing is said of personal details");
  await fetchOrderFile({ ...choice, personal: true });
  assert.equal(sent.at(-1)?.get("personal"), "yes");

  answers(() => Response.json({ ok: false, error: "No order came in." }, { status: 404 }));
  assert.equal(await failed(), "No order came in.");
  answers(() => new Response("<h1>Log in</h1>", { headers: { "Content-Type": "text/html" } }));
  assert.match(await failed(), /^The file could not be made/, "a page of the host is not taken for the file");
  answers(() => new Response(new ReadableStream({ pull: (controller) => controller.error(new Error("broken")) }), { headers: csv }));
  assert.match(await failed(), /^The file broke off on the way, so nothing was saved/);
  answers(() => {
    throw new TypeError("Failed to fetch");
  });
  assert.match(await failed(), /^The file did not arrive/);
});

/* -------------------------------------------------------------------------- */
/* Customers' data                                                             */
/* -------------------------------------------------------------------------- */

test("every line that is due says why and what goes, and the question names each order", async () => {
  const { dueRow, keptLong } = await import("../../src/components/studio/orders/privacy/due-rows");
  const { deletionQuestion, withWholeIds } = await import("../../src/components/studio/orders/privacy/privacy-words");
  const { DuePart } = await import("../../src/components/studio/orders/privacy/due-part");
  const { default: PrivacyPage } = await import("../../src/app/studio/(panel)/orders/privacy/page");
  const { db, owner } = await orderStudio();
  const now = new Date("2027-01-02T05:00:00Z");
  const closed = async (change: Parameters<typeof placeOrder>[1], on: string, steps: ("confirmed" | "delivered" | "cancelled")[]) => {
    const order = await placeOrder(db, change, new Date(`${on}T04:00:00Z`));
    for (const [index, to] of steps.entries()) await changeOrderStatus(db, owner, order.code, to, "A test reason", { now: new Date(`${on}T0${5 + index}:00:00Z`) });
    return order;
  };
  const photo = await testPhoto();
  const photos = await closed({ name: "Test Customer One", variantName: "A3", photos: [photo, photo] }, "2026-10-03", ["confirmed", "delivered"]);
  const inquiry = await closed({ name: "Test Customer Two", photos: [photo] }, "2026-10-01", ["cancelled"]);
  const whole = await closed({ name: "Test Customer Three" }, "2025-12-01", ["confirmed", "delivered"]);
  const held = await closed({ name: "Test Customer Four" }, "2025-11-01", ["confirmed", "cancelled"]);
  await setHold(db, owner, held.code, "A test complaint", new Date("2026-12-01T05:00:00Z"));

  const list = await listDue(db, owner, now);
  const due = list.due.map((line) => dueRow(line, "2027-01-02"));
  const row = (id: string) => due.find((line) => line.id === id)!;
  assert.deepEqual([row(photos.id).what, row(photos.id).why, row(photos.id).goes, row(photos.id).piece], ["photos", "Delivered on 3 Oct 2026, 91 days ago. Photos are kept for 90 days.", "Goes: 2 photos.", "Test piece, A3"]);
  assert.deepEqual([row(inquiry.id).what, row(inquiry.id).why, row(inquiry.id).goes], ["order", "Cancelled and never confirmed. Last contact on 1 Oct 2026, 93 days ago. Such inquiries are kept for 90 days.", "Goes: the whole order, with 1 photo."]);
  assert.deepEqual([row(whole.id).why, row(whole.id).goes], ["Delivered on 1 Dec 2025, more than 12 months ago.", "Goes: the whole order."]);

  const page = draw(createElement(DuePart, { due, held: list.held.map((line) => dueRow(line, "2027-01-02")), more: false, keptLong }));
  assert.equal(page.match(/type="checkbox"/g)?.length, 3, "what is on hold has no tick");
  assert.ok(!page.includes("checked=") && page.includes("On hold: A test complaint") && page.includes("Only the photos (1)") && page.includes("The whole order (2)"));
  assert.equal(page.match(/Tick an order first/g)?.length, 2);
  assert.match(draw(createElement(DuePart, { due: [], held: [], more: false, keptLong })), /Nothing is due\. Studio looks again each time you open this page\./);

  // What a deletion cannot reach stands under both parts of the page.
  Object.assign(request, { db, staff: owner });
  for (const query of [{}, { view: "asked" }]) assert.match(draw((await PrivacyPage({ params: Promise.resolve({}), searchParams: Promise.resolve(query) })) as ReactNode), /What is not deleted here.*Studio cannot reach your WhatsApp chats, printed order cards and order lists you downloaded\./);

  const one = deletionQuestion("order", [row(whole.id)]);
  assert.equal(one.title, "Delete 1 whole order for good?");
  assert.equal(wordsOf(one.text), `${whole.code} (Test Customer Three, Test piece) goes with everything about it: name, phone, email, address, answers, notes, photos and history. Only the activity log keeps the order ID, the reason and your name. This cannot be undone.`);
  assert.deepEqual([one.cancel, one.confirm, one.danger], ["Keep it", "Delete for good", true]);
  const answer = `Deleted for good: the data of orders ${code} and RLA-3ZXCV-B7NMK.`;
  assert.equal(wordsOf(withWholeIds(answer)), answer, "the server's words as they are");
  assert.equal(draw(withWholeIds(answer)).match(/<span class="whitespace-nowrap">RLA-[^<]{11}<\/span>/g)?.length, 2, "no order ID is broken over two lines");

  const two = deletionQuestion("photos", [row(photos.id), row(inquiry.id)], "2026-12-30");
  assert.equal(two.title, "Delete the photos of 2 orders for good?");
  assert.match(wordsOf(two.text), new RegExp(`^${photos.code} \\(Test Customer One, Test piece, A3\\) and ${inquiry.code} \\(Test Customer Two, Test piece\\): 3 reference photos go\\. The orders stay\\. The customer asked for it on 30 Dec 2026\\..*save it first\\.$`));
});

test("a customer who asks: what cannot go has no tick and says what to do first, and the search never reaches an address", async () => {
  const { canGo, finishBy, standsNow } = await import("../../src/components/studio/orders/privacy/privacy-words");
  const { AskedPart } = await import("../../src/components/studio/orders/privacy/asked-part");
  const { db, owner } = await orderStudio();
  const open = await placeOrder(db);
  const held = await placeOrder(db);
  const gone = await placeOrder(db, { photos: [await testPhoto()] });
  for (const order of [held, gone]) await changeOrderStatus(db, owner, order.code, "cancelled", "A test reason", { now: new Date("2026-12-30T05:00:00Z") });
  await setHold(db, owner, held.code, "A test complaint");
  const lines = (await findCustomer(db, owner, "90000 00001"))!;
  const line = (id: string): CustomerLine => lines.find((one) => one.id === id)!;
  assert.equal(standsNow(line(open.id)), "New. An open order is never deleted. Deliver or cancel it first.");
  assert.equal(standsNow(line(held.id)), "On hold: A test complaint. Lift the hold on the order's own page first.");
  assert.equal(standsNow(line(gone.id)), "Cancelled on 30 Dec 2026.");
  assert.deepEqual([open, held, gone].map(({ id }) => [canGo(line(id), "order"), canGo(line(id), "photos")]), [[false, false], [false, false], [true, true]]);
  assert.equal(canGo({ ...line(gone.id), photos: 0 }, "photos"), false, "there is nothing to delete");
  assert.equal(finishBy("2027-01-02"), "1 Feb 2027");

  const page = draw(createElement(AskedPart, { order: code, today: "2027-01-02" }));
  assert.ok(page.includes(`value="${code}"`), "opened from an order, its ID is filled in");
  assert.doesNotMatch(page, /<input[^>]* name=/, "a field without a name is never put into an address by the browser");
});

/* -------------------------------------------------------------------------- */
/* An order by hand                                                            */
/* -------------------------------------------------------------------------- */

test("the form for an order by hand sends what the server reads, and names what needs another look in its own order", async () => {
  const { NewOrder } = await import("../../src/components/studio/orders/manual/new-order");
  const { onceFor, priceRead, problemList } = await import("../../src/components/studio/orders/manual/manual-doc");
  const customFields = manualQuestions(customOrderFields());
  const pieces = [
    { id: "DP001", product: "test-piece", name: "Test Piece", price: "Price on request" },
    { id: "DP014", product: "test-cube", name: "Test Ring Cube", price: "₹4,500" },
  ];
  const orderId = "00000000-0000-4000-8000-0000000000ff";
  const page = draw(createElement(NewOrder, { pieces, customFields, today: "2027-01-02", orderId }));
  assert.ok(page.includes(`name="orderId" value="${orderId}"`), "the one-time id of this visit goes with the form");
  assert.deepEqual([onceFor(orderId, 1), onceFor(orderId, 0x10000 - 1)].map((id) => id.slice(-5)), ["00100", "000fe"], "the next empty form has another one");
  const names = new Set([...page.matchAll(/ name="([^"]+)"/g)].map(([, name]) => name));
  for (const name of ["name", "phone", "email", "channel", "consentNote", "product", "quantity", "agreedPrice", "neededBy", "notes", "addressLine1", "addressLine2", "city", "state", "pincode"]) assert.ok(names.has(name), name);
  assert.ok([...page.matchAll(/<input[^>]* name="channel"[^>]*>/g)].every(([input]) => !input.includes("checked=")), "how the order came is not chosen beforehand");
  assert.ok(!/autocomplete="(name|tel|email|address)/i.test(page), "the browser does not keep customers' details");

  // Every field the rules can refuse has a name of its own in the list, in the order of the form.
  const wrong = { email: "x", neededBy: "2020-01-01", city: "Surat", quantity: "0", agreedPrice: "1.5", notes: "x".repeat(1300), "answer.kind": "made-up", addressLine2: "x".repeat(201), product: "" };
  const checked = checkManualOrder(wrong, { custom: true, fields: customFields, variants: [] }, "2027-01-02");
  assert.ok(!checked.ok);
  const list = problemList({ ...checked.problems, product: "Choose the piece." }, customFields, true);
  assert.deepEqual(list.map(({ label }) => label), ["Name", "Phone", "Email", "How the order came", "How the customer agreed", "The piece", "Kind of piece", "Describe the piece", "Number of pieces", "Agreed price", "Needed by", "Notes", "Address", "Area or landmark", "PIN code", "State"]);
  assert.deepEqual(problemList({ "answer.new": "Please fill this in." }, [], false), [{ name: "answer.new", text: "Please fill this in." }]);

  assert.deepEqual(designsFound(pieces, "cube dp014").map(({ product }) => product), ["test-cube"]);
  assert.equal(priceRead("15,000", "2"), "That is ₹15,000 for all 2 pieces.");
  assert.equal(priceRead("15,000", ""), "That is ₹15,000.");
  assert.equal(priceRead("150.50", "1"), undefined);
});
