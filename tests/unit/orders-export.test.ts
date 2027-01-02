import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { desc, eq, sql } from "drizzle-orm";
import type { Db } from "../../src/db/client";
import { activityLog, orders } from "../../src/db/schema";
import { answerExport, countForExport, csvCell, exportMost, exportOrders, type ExportFilter } from "../../src/features/orders/export";
import { exportHeaders } from "../../src/features/orders/export-headers";
import { saveManualOrder } from "../../src/features/orders/save";
import { assignOrder, setAgreedPrice } from "../../src/features/orders/studio";
import type { Staff } from "../../src/features/staff/store";
import { loginEnded } from "../../src/lib/auth/constants";
import { config } from "../../src/proxy";
import { request } from "../helpers/next-server";
import { form, loseConnection, meanwhile, orderStudio, placeOrder, serverLog, testOrder } from "../helpers/orders";

const every: ExportFilter & { personal: boolean } = { from: "", to: "", status: "", personal: false };

/** Reads a CSV file as a spreadsheet program does: cells in quotes may hold commas, line breaks and doubled quotes. */
function readCsv(text: string): string[][] {
  const rows: string[][] = [[]];
  let cell = "";
  let quoted = false;
  for (let at = 0; at < text.length; at += 1) {
    const sign = text[at];
    if (quoted) {
      if (sign !== '"') cell += sign;
      else if (text[at + 1] === '"') cell += text[(at += 1)];
      else quoted = false;
    } else if (sign === '"') quoted = true;
    else if (sign === "," || sign === "\r") {
      rows.at(-1)!.push(cell);
      cell = "";
      if (sign === "\r") at += 1;
      if (sign === "\r" && at + 1 < text.length) rows.push([]);
    } else cell += sign;
  }
  return rows;
}

/** The file as the browser receives it. */
async function fileOf(db: Db, staff: Staff, filter: Partial<typeof every> = {}, now?: Date) {
  const made = await exportOrders(db, staff, { ...every, ...filter }, now);
  assert.ok(made.ok);
  const bytes = Buffer.from(await new Response(made.body).arrayBuffer());
  const [head, ...rows] = readCsv(bytes.toString("utf8").slice(1));
  return { ...made, bytes, head, rows: rows.map((row) => Object.fromEntries(head.map((name, index) => [name, row[index]]))) };
}

test("a cell is never a formula, and quotes, commas and line breaks stay in it", () => {
  const cells: [string | number | null, string][] = [
    ["Test tray", "Test tray"],
    [4500, "4500"],
    [null, ""],
    ["One, two", '"One, two"'],
    ['A "test" tray', '"A ""test"" tray"'],
    ["First\r\nSecond\rThird\n", '"First\nSecond\nThird\n"'],
    ["=1+1", "'=1+1"],
    ['=HYPERLINK("http://example.com","x")', `"'=HYPERLINK(""http://example.com"",""x"")"`],
    ["+91", "'+91"],
    ["-5", "'-5"],
    ["@SUM(A1)", "'@SUM(A1)"],
    ["\t=1", "'\t=1"],
    ["\r=1", `"'\n=1"`],
    ["\n=1", `"'\n=1"`],
    ["  =1", "'  =1"],
    ["\0=1", "'=1"],
    ["＝1", "'＝1"],
    ["a = b", "a = b"],
    ["ગુજરાતી, हिन्दी", '"ગુજરાતી, हिन्दी"'],
  ];
  for (const [value, cell] of cells) assert.equal(csvCell(value), cell, JSON.stringify(value));
});

test("the file reads back as the orders are, with names and addresses only when they were asked for", async () => {
  const { db, owner, helper } = await orderStudio();
  const now = new Date("2027-01-01T20:00:00Z"); // It is already 2 January in India.
  const secret = { name: "=Secret Name", phone: "919000000001", email: "secret@example.com", addressLine1: '"Secret" House, 1', notes: "Secret notes\r\nsecond line", answers: [{ question: "Name on the piece", answer: "Secret ગુજરાતી" }, { question: "Colour", answer: "Green" }] };
  const first = await placeOrder(db, { ...secret, productName: "Test tray, large", variantName: "+Wide", priceInr: 4500, quantity: 2, neededBy: "2027-02-01" }, new Date("2026-12-31T18:29:00Z"));
  await setAgreedPrice(db, owner, first.code, 8000, null);
  await assignOrder(db, owner, first.code, helper.id);
  const second = (await saveManualOrder(db, testOrder({ name: "Secret Two", phone: "442079460958", addressLine1: "", city: "", state: "", pincode: "" }), { by: owner, channel: "phone", consentNote: "Secret words", agreedPriceInr: null }, new Date("2027-01-01T18:30:00Z")))!;

  const plain = await fileOf(db, owner, {}, now);
  assert.equal(plain.name, "rivya-orders-2027-01-02.csv");
  assert.deepEqual([...plain.bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf], "the mark by which Excel knows the letters");
  assert.ok(!/secret|90000|ગુજ|0958/i.test(plain.bytes.toString("utf8")), "nothing of the customer, also not what they wrote");
  assert.deepEqual(plain.rows, [
    { "Order ID": second, "Came in": "2027-01-02 00:00", From: "Added by hand: Phone", Status: "New", Piece: "Test piece", Reference: "", "Size or option": "", Pieces: "1", "Price shown for one piece (₹)": "", "Price agreed for the whole order (₹)": "", "Date needed": "", Closed: "", "Assigned to": "" },
    { "Order ID": first.code, "Came in": "2026-12-31 23:59", From: "Website", Status: "New", Piece: "Test tray, large", Reference: "", "Size or option": "'+Wide", Pieces: "2", "Price shown for one piece (₹)": "4500", "Price agreed for the whole order (₹)": "8000", "Date needed": "2027-02-01", Closed: "", "Assigned to": "Helper" },
  ]);

  const whole = await fileOf(db, owner, { personal: true }, now);
  const [, row] = whole.rows;
  assert.deepEqual(
    [row.Customer, row.Phone, row.Email, row.Address, row.Answers, row["Customer's notes"]],
    ["'=Secret Name", "91 90000 00001", "secret@example.com", '"Secret" House, 1\nSurat, Gujarat 395007', "Name on the piece: Secret ગુજરાતી\nColour: Green", "Secret notes\nsecond line"],
  );
  assert.deepEqual([whole.rows[0].Phone, whole.rows[0].Address], ["44 2079460958", ""], "a number with a space in it is not made into 4.42E+11");

  const lines = await db.select({ summary: activityLog.summary, by: activityLog.staffName, action: activityLog.action }).from(activityLog).where(eq(activityLog.action, "order.export")).orderBy(activityLog.summary);
  assert.deepEqual(lines, [
    { summary: "Exported 2 orders (all dates, every status) with names, phones and addresses", by: "Owner", action: "order.export" },
    { summary: "Exported 2 orders (all dates, every status) without names, phones and addresses", by: "Owner", action: "order.export" },
  ]);
});

test("the dates are days in India, the first and the last one included", async () => {
  const { db, owner } = await orderStudio();
  for (const moment of ["2026-12-31T18:29:59Z", "2026-12-31T18:30:00Z", "2027-01-31T18:29:59Z", "2027-01-31T18:30:00Z"]) await placeOrder(db, {}, new Date(moment));
  const count = (filter: Partial<ExportFilter>) => countForExport(db, owner, { ...every, ...filter });
  assert.equal(await count({ from: "2027-01-01", to: "2027-01-31" }), 2);
  assert.equal(await count({ from: "2027-01-01" }), 3);
  assert.equal(await count({ to: "2027-01-31" }), 3);
  assert.equal(await count({ status: "open" }), 4);
  assert.equal(await count({ status: "cancelled" }), 0);
  const january = await fileOf(db, owner, { from: "2027-01-01", to: "2027-01-31", status: "open" });
  assert.equal(january.rows.length, 2);
  const [line] = await db.select({ summary: activityLog.summary }).from(activityLog);
  assert.equal(line.summary, "Exported 2 orders (came in from 1 Jan 2027 to 31 Jan 2027, open orders) without names, phones and addresses");
});

test("a file holds the newest 5,000 orders at most, and the log says that it was cut", async () => {
  const { db, owner } = await orderStudio();
  await db.execute(sql`
    insert into ${orders} (order_code, product_name, customer_name, phone, address_line1, city, state, pincode, customization, created_at)
    select 'RLA-AAAAA-' || lpad(n::text, 5, '0'), 'Test piece', 'Test Customer ' || n, '919000000001', '1 Test Road', 'Surat', 'Gujarat', '395007', repeat('Test words. ', 100), '2026-01-01T00:00:00Z'::timestamptz + n * interval '1 minute'
    from generate_series(1, ${exportMost + 3}::integer) as n`);
  assert.equal(await countForExport(db, owner, every), exportMost + 3);
  const file = await fileOf(db, owner, { personal: true });
  assert.deepEqual([file.rows.length, file.total, file.rows[0]["Order ID"], file.rows.at(-1)?.["Order ID"]], [exportMost, exportMost + 3, "RLA-AAAAA-05003", "RLA-AAAAA-00004"]);
  assert.equal(new Set(file.rows.map((row) => row["Order ID"])).size, exportMost);
  assert.ok(file.bytes.length > 6_000_000, "larger than a host lets a function answer in one piece, which is why it is sent in parts");
  const [line] = await db.select({ summary: activityLog.summary }).from(activityLog);
  assert.equal(line.summary, "Exported the newest 5,000 of 5,003 orders (all dates, every status) with names, phones and addresses");

  // Sent in parts, each read only when the one before it is on its way.
  const made = await exportOrders(db, owner, { ...every, personal: true });
  assert.ok(made.ok);
  const reader = made.body.getReader();
  await reader.read();
  const { value } = await reader.read();
  assert.ok(value && value.length < 500_000);
  // What is deleted while the file is on its way is not in it any more, also when that is all of a part.
  await db.delete(orders).where(sql`${orders.createdAt} > '2026-01-01T00:00:00Z'::timestamptz + interval '4000 minutes'`);
  let left = Buffer.from("");
  for (;;) {
    const part = await reader.read();
    if (part.done) break;
    left = Buffer.concat([left, part.value]);
  }
  assert.equal(readCsv(left.toString("utf8")).length, 4000 - 3);
});

test("the answer says how many orders are in the file and how many fit, and exactly 5,000 are a whole file", async () => {
  const { db, owner } = await orderStudio();
  await db.execute(sql`
    insert into ${orders} (order_code, product_name, customer_name, phone, address_line1, city, state, pincode, created_at)
    select 'RLA-AAAAA-' || lpad(n::text, 5, '0'), 'Test piece', 'Test Customer', '919000000001', '1 Test Road', 'Surat', 'Gujarat', '395007', '2026-01-01T00:00:00Z'::timestamptz + n * interval '1 minute'
    from generate_series(1, ${exportMost}::integer) as n`);
  const said = async () => {
    const answer = await answerExport(db, owner, requestFor({}));
    await answer.body?.cancel();
    return [exportHeaders.rows, exportHeaders.total].map((header) => Number(answer.headers.get(header)));
  };
  const last = async () => (await db.select({ summary: activityLog.summary }).from(activityLog).orderBy(desc(activityLog.createdAt)).limit(1))[0].summary;
  assert.deepEqual(await said(), [exportMost, exportMost]);
  assert.match(await last(), /^Exported 5,000 orders \(/);
  await placeOrder(db);
  assert.deepEqual(await said(), [exportMost, exportMost + 1]);
  assert.match(await last(), /^Exported the newest 5,000 of 5,001 orders \(/);
});

test("without its line in the activity log there is no file", async () => {
  const { db, owner, helper } = await orderStudio();
  await placeOrder(db, { name: "Secret Name" });
  assert.deepEqual(await exportOrders(db, helper, every), { ok: false, reason: "forbidden" });
  assert.equal(await countForExport(db, helper, every), 0);
  assert.deepEqual(await exportOrders(db, owner, { ...every, status: "shipped" }), { ok: false, reason: "empty" });
  assert.equal(await db.$count(activityLog), 0, "where there is no file there is no line");

  const ask = () => answerExport(db, owner, requestFor({ personal: "yes" }));
  for (const arrives of [false, true]) {
    loseConnection("activity_log", { arrives });
    let answer: Response | undefined;
    const told = await serverLog(async () => (answer = await ask()));
    assert.equal(answer?.status, 503);
    assert.match(((await answer?.json()) as { error: string }).error, /^The file was not made/);
    assert.ok(/could not be exported/.test(told) && !told.includes("Secret"), told);
  }

  // The line is there before the first byte is handed out.
  const before = await db.$count(activityLog);
  const answer = await ask();
  assert.equal(await db.$count(activityLog), before + 1);
  assert.match(await answer.text(), /Secret Name/);

  // The connection breaks half-way: the file ends with an error, never as if it were whole.
  const broken = await ask();
  loseConnection("needed_by", { arrives: false });
  const told = await serverLog(() => assert.rejects(broken.text()));
  assert.ok(/broken off/.test(told) && !told.includes("Secret"), told);
});

const site = "https://rivya.example";
function requestFor(fields: Record<string, string>, headers: Record<string, string> = {}) {
  return new Request(`${site}/studio/files/orders-export`, { method: "POST", body: form(fields), headers: { host: "rivya.example", origin: site, "sec-fetch-site": "same-origin", ...headers } });
}

test("only the owner gets the file, and only a page of this site may ask", async () => {
  const { db, owner, helper } = await orderStudio();
  const { code } = await placeOrder(db, { name: "Secret Name" });
  const answer = await answerExport(db, owner, requestFor({ from: "", to: "", status: "" }), new Date("2027-01-02T06:00:00Z"));
  assert.deepEqual([answer.status, answer.headers.get("content-type"), answer.headers.get("content-disposition"), answer.headers.get("cache-control")], [200, "text/csv; charset=utf-8", 'attachment; filename="rivya-orders-2027-01-02.csv"', "private, no-store"]);
  const text = await answer.text();
  assert.ok(text.includes(code) && !text.includes("Secret"), "without the tick there are no names");

  const refused = async (staff: Staff, asked: Request) => {
    const response = await answerExport(db, staff, asked);
    const body = (await response.json()) as { ok: boolean; error: string };
    assert.equal(body.ok, false);
    return [response.status, body.error];
  };
  const lines = await db.$count(activityLog);
  assert.deepEqual(await refused(helper, requestFor({})), [403, "Only the owner can download the orders."]);
  const foreign = [403, "This did not come from Studio."];
  const elsewhere: Record<string, string>[] = [{ origin: "https://other.example" }, { origin: "null" }, { "sec-fetch-site": "cross-site" }, { "sec-fetch-site": "same-site" }, { origin: "" }];
  for (const headers of elsewhere) assert.deepEqual(await refused(owner, requestFor({}, headers)), foreign, JSON.stringify(headers));
  assert.deepEqual(await refused(owner, requestFor({ from: "2027-01-02", to: "2027-01-01" })), [400, "The first date must not be after the last one."]);
  assert.deepEqual(await refused(owner, requestFor({ from: "yesterday" })), [400, "Choose the dates from the calendar."]);
  assert.deepEqual(await refused(owner, requestFor({ status: "lost" })), [400, "Choose a status from the list."]);
  assert.equal((await refused(owner, new Request(`${site}/studio/files/orders-export`, { method: "POST", body: "{}", headers: { host: "rivya.example", origin: site, "content-type": "application/json" } })))[0], 400);
  assert.equal((await refused(owner, requestFor({ status: "shipped" })))[0], 404);
  assert.equal(await db.$count(activityLog), lines);
});

test("without a login the address answers itself, so the window is told that the login has ended", async () => {
  // The proxy would answer with the login page, which a download takes for the file.
  const [pattern] = config.matcher;
  const passes = (path: string) => !new RegExp(`^${pattern}$`).test(path);
  assert.equal(passes("/studio/files/orders-export"), true);
  for (const path of ["/studio/files/orders-export-all", "/studio/files/orders-export/x", "/studio/files/order/1", "/studio/orders"]) assert.equal(passes(path), false, path);

  const { db, owner } = await orderStudio();
  await placeOrder(db);
  Object.assign(request, { db, staff: undefined });
  registerHooks({ resolve: (specifier, context, next) => next(specifier === "@/lib/auth/session" ? new URL("../helpers/orders.ts", import.meta.url).href : specifier, context) });
  const { POST } = await import("../../src/app/studio/files/orders-export/route");
  const none = await POST(requestFor({}));
  assert.deepEqual([none.status, await none.json()], [401, { ok: false, error: loginEnded }]);
  request.staff = owner;
  assert.equal((await POST(requestFor({}))).status, 200);
});

test("an order that comes in between the counting and the file changes neither", async () => {
  const { db, owner } = await orderStudio();
  const old = await placeOrder(db, {}, new Date("2027-01-01T06:00:00Z"));
  const made = await exportOrders(db, owner, every);
  assert.ok(made.ok);
  await placeOrder(db);
  const rows = readCsv((await new Response(made.body).text()).replace(/^\uFEFF/, "")).slice(1);
  assert.deepEqual(rows.map((row) => row[0]), [old.code]);
  const [line] = await db.select({ summary: activityLog.summary }).from(activityLog).orderBy(desc(activityLog.createdAt)).limit(1);
  assert.match(line.summary, /^Exported 1 order \(/);
  // And one that is deleted between them is not in the file.
  const other = await exportOrders(db, owner, every);
  assert.ok(other.ok);
  meanwhile("needed_by", () => db.delete(orders).where(eq(orders.id, old.id)));
  assert.ok(!(await new Response(other.body).text()).includes(old.code));
});
