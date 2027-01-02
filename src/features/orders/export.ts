import { and, desc, eq, gte, inArray, lt, type SQL } from "drizzle-orm";
import { z } from "zod";
import { calendarDate } from "@/components/studio/format";
import type { Db } from "@/db/client";
import { activityLog, orders, orderStatuses, staff as staffTable, type OrderStatus } from "@/db/schema";
import type { Staff } from "@/features/staff/store";
import { logFailure } from "@/lib/log";
import { fromThisSite } from "@/lib/same-site";
import { storableText } from "@/lib/text";
import { exportHeaders } from "./export-headers";
import { todayInIndia } from "./schema";
import { channelNames, openStatuses, orderStatusDisplay } from "./status";
import { addressLinesOf } from "./studio";

/*
 * The order list as a file for a spreadsheet program (CSV). Only the owner may
 * have it, and every file is written into the activity log before it is
 * handed out. The orders are read and sent some hundred at a time, so neither
 * the server's memory nor a host's limit for one answer stands in the way.
 */

/** The most orders in one file: the newest ones. */
export const exportMost = 5000;
/** How many orders are read from the database at a time. */
const readTogether = 250;

/** `from` and `to` are the first and the last day on which the orders came in, in India (YYYY-MM-DD). Left empty, there is no limit on that side. */
export type ExportFilter = { from: string; to: string; status: OrderStatus | "open" | "" };

const day = z.union([z.literal(""), z.iso.date("Choose the dates from the calendar.")]).default("");
const filterFields = z.object({ from: day, to: day, status: z.union([z.literal(""), z.literal("open"), z.enum(orderStatuses)], "Choose a status from the list.").default("") });
const rightWay = [(filter: { from: string; to: string }) => !filter.from || !filter.to || filter.from <= filter.to, "The first date must not be after the last one."] as const;
/** The form's fields `from`, `to` and `status`. */
export const exportFilterSchema = filterFields.refine(...rightWay);
/** The same with `personal`, which a ticked box sends as "yes". */
const requestSchema = filterFields.extend({ personal: z.literal("yes").optional() }).refine(...rightWay);

/* -------------------------------------------------------------------------- */
/* One cell, one line                                                          */
/* -------------------------------------------------------------------------- */

/**
 * Writes one cell. A spreadsheet program runs what begins like a formula, also
 * when a customer typed it, so such a text gets an apostrophe in front. Quotes
 * are doubled, and line breaks stay inside the cell.
 */
export function csvCell(value: string | number | null): string {
  if (value === null) return "";
  if (typeof value === "number") return String(value);
  const text = storableText(value).replace(/\r\n?/g, "\n");
  const harmless = /^\s*[=+\-@\uff1d\uff0b\uff0d\uff20]|^[\t\n]/.test(text) ? `'${text}` : text;
  return /[",\n]/.test(harmless) ? `"${harmless.replaceAll('"', '""')}"` : harmless;
}

const csvLine = (cells: (string | number | null)[]) => `${cells.map(csvCell).join(",")}\r\n`;

/** "1 Jan 2027, 10:55" would be read as a date in some programs only; "2027-01-01 10:55" is in all of them, and sorts. */
const momentFormat = new Intl.DateTimeFormat("sv-SE", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Kolkata" });
const moment = (value: Date | null) => (value ? momentFormat.format(value) : "");
/** With a space in it, a phone number stays as it is. Written in one piece a spreadsheet program makes 9.19877E+11 of it. */
const phoneText = (phone: string) => (/^91\d{10}$/.test(phone) ? `91 ${phone.slice(2, 7)} ${phone.slice(7)}` : `${phone.slice(0, 2)} ${phone.slice(2)}`);

/** What a row is made of. `personal` columns are there only when they were asked for: also the answers and the notes, in which customers write names, dates and dedications. */
type Row = typeof orders.$inferSelect & { assignedName: string | null };
const columns: { name: string; personal?: true; value: (row: Row) => string | number | null }[] = [
  { name: "Order ID", value: (row) => row.orderCode },
  { name: "Came in", value: (row) => moment(row.createdAt) },
  { name: "From", value: (row) => (row.source === "website" ? "Website" : `Added by hand${row.channel ? `: ${channelNames[row.channel]}` : ""}`) },
  { name: "Status", value: (row) => orderStatusDisplay[row.status].label },
  { name: "Piece", value: (row) => row.productName },
  { name: "Reference", value: (row) => row.productId },
  { name: "Size or option", value: (row) => row.variantName },
  { name: "Pieces", value: (row) => row.quantity },
  { name: "Price shown for one piece (₹)", value: (row) => row.priceInr },
  { name: "Price agreed for the whole order (₹)", value: (row) => row.agreedPriceInr },
  { name: "Date needed", value: (row) => row.neededBy },
  { name: "Closed", value: (row) => moment(row.closedAt) },
  { name: "Assigned to", value: (row) => row.assignedName },
  { name: "Customer", personal: true, value: (row) => row.customerName },
  { name: "Phone", personal: true, value: (row) => phoneText(row.phone) },
  { name: "Email", personal: true, value: (row) => row.email },
  { name: "Address", personal: true, value: (row) => addressLinesOf(row).join("\n") },
  { name: "Answers", personal: true, value: (row) => (Array.isArray(row.answers) ? row.answers.map(({ question, answer }) => `${question}: ${answer}`).join("\n") : "") },
  { name: "Customer's notes", personal: true, value: (row) => row.customization },
];

/* -------------------------------------------------------------------------- */
/* The export                                                                  */
/* -------------------------------------------------------------------------- */

/** Midnight in India at the beginning of a day. */
const startOf = (date: string) => new Date(`${date}T00:00:00+05:30`);
const afterDay = (date: string) => new Date(startOf(date).getTime() + 24 * 60 * 60 * 1000);

const chosen = ({ from, to, status }: ExportFilter): SQL | undefined =>
  and(
    from ? gte(orders.createdAt, startOf(from)) : undefined,
    to ? lt(orders.createdAt, afterDay(to)) : undefined,
    status === "open" ? inArray(orders.status, [...openStatuses]) : status ? eq(orders.status, status) : undefined,
  );

/** How many orders a choice leaves, for the window before the download. More than `exportMost` are cut to the newest. Only the owner may know. */
export async function countForExport(db: Db, staff: Staff, filter: ExportFilter): Promise<number> {
  return staff.role === "owner" ? db.$count(orders, chosen(filter)) : 0;
}

/** The choice in words, for the activity log. */
function inWords({ from, to, status }: ExportFilter): string {
  const dates = from && to ? `came in from ${calendarDate(from)} to ${calendarDate(to)}` : from ? `came in since ${calendarDate(from)}` : to ? `came in up to ${calendarDate(to)}` : "all dates";
  return `${dates}, ${status === "open" ? "open orders" : status ? `status ${orderStatusDisplay[status].label}` : "every status"}`;
}

const number = (value: number) => value.toLocaleString("en-IN");

/**
 * Makes the file. First it is settled which orders are in it, then the line is
 * written into the activity log, and only then is the file handed out, order
 * by order. An order whose data is deleted while the file is on its way is
 * left out. Nothing (`empty`) when the choice leaves no order. `rows` is how
 * many orders the file begins with, `total` how many the choice leaves: more
 * than `rows` when the file holds only the newest. Throws when the line could
 * not be written: then there is no file either.
 */
export async function exportOrders(
  db: Db,
  staff: Staff,
  filter: ExportFilter & { personal: boolean },
  now = new Date(),
): Promise<{ ok: true; name: string; rows: number; total: number; body: ReadableStream<Uint8Array> } | { ok: false; reason: "forbidden" | "empty" }> {
  if (staff.role !== "owner") return { ok: false, reason: "forbidden" };
  const [counted, found] = await Promise.all([
    countForExport(db, staff, filter),
    db.select({ id: orders.id }).from(orders).where(chosen(filter)).orderBy(desc(orders.createdAt), desc(orders.id)).limit(exportMost),
  ]);
  if (found.length === 0) return { ok: false, reason: "empty" };
  const rows = found.length;
  // An order that came in between the two questions is not counted as missing from a file that is not full.
  const total = rows < exportMost ? rows : Math.max(counted, rows);
  // The file is a copy of customers' data that nobody can take back, so without this line there is none.
  await db.insert(activityLog).values({
    staffId: staff.id,
    staffName: staff.name,
    action: "order.export",
    summary: `Exported ${total > rows ? `the newest ${number(rows)} of ${number(total)} orders` : rows === 1 ? "1 order" : `${number(rows)} orders`} (${inWords(filter)}) ${filter.personal ? "with" : "without"} names, phones and addresses`,
    entityType: "order",
    createdAt: now,
  });

  const shown = columns.filter((column) => filter.personal || !column.personal);
  const text = new TextEncoder();
  let next = -1;
  const source: UnderlyingDefaultSource<Uint8Array> = {
    async pull(controller) {
      if (next < 0) {
        next = 0;
        // The mark in front tells Excel that the file holds more than English letters.
        return controller.enqueue(text.encode(`\uFEFF${csvLine(shown.map((column) => column.name))}`));
      }
      try {
        let lines = "";
        // Goes on by itself when all of the next orders were deleted meanwhile.
        while (next < rows && !lines) {
          const ids = found.slice(next, next + readTogether).map((row) => row.id);
          next += readTogether;
          const read = await db
            .select({ order: orders, assignedName: staffTable.name })
            .from(orders)
            .leftJoin(staffTable, eq(staffTable.id, orders.assignedTo))
            .where(inArray(orders.id, ids))
            .orderBy(desc(orders.createdAt), desc(orders.id));
          lines = read.map(({ order, assignedName }) => csvLine(shown.map((column) => column.value({ ...order, assignedName })))).join("");
        }
        if (lines) controller.enqueue(text.encode(lines));
        if (next >= rows) controller.close();
      } catch (error) {
        logFailure("An export of orders was broken off", error);
        controller.error(new Error("The export was broken off"));
      }
    },
  };
  // 0: nothing is read before what came before it is on its way, as the browser may be gone by then.
  return { ok: true, name: `rivya-orders-${todayInIndia(now)}.csv`, rows, total, body: new ReadableStream(source, { highWaterMark: 0 }) };
}

/* -------------------------------------------------------------------------- */
/* The request                                                                 */
/* -------------------------------------------------------------------------- */

const noStore = { "Cache-Control": "private, no-store" };
/** A refusal, as `{ ok: false, error }` with a sentence for the screen. */
export const refuseExport = (status: number, error: string) => Response.json({ ok: false, error }, { status, headers: noStore });

/**
 * Answers a request for the file: a form with `from`, `to`, `status` and
 * `personal` ("yes"), sent by a page of this site. The caller has checked the
 * login. Answers the file with its two numbers (`exportHeaders`), or a status
 * and a sentence: 403 for anybody but the owner and for another site, 400 for a
 * choice that cannot be read, 404 when there is no such order, 503 when the
 * database or the activity log failed.
 */
export async function answerExport(db: Db, staff: Staff, request: Request, now = new Date()): Promise<Response> {
  if (staff.role !== "owner") return refuseExport(403, "Only the owner can download the orders.");
  if (!fromThisSite(request)) return refuseExport(403, "This did not come from Studio.");
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return refuseExport(400, "That could not be sent. Reload the page and try again.");
  }
  const parsed = requestSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return refuseExport(400, parsed.error.issues[0]?.message ?? "Please check the dates.");
  const { personal, ...filter } = parsed.data;
  try {
    const file = await exportOrders(db, staff, { ...filter, personal: personal === "yes" }, now);
    if (!file.ok) return file.reason === "empty" ? refuseExport(404, "No order came in within these dates and with this status, so there is nothing to download.") : refuseExport(403, "Only the owner can download the orders.");
    return new Response(file.body, {
      headers: { ...noStore, "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${file.name}"`, [exportHeaders.rows]: String(file.rows), [exportHeaders.total]: String(file.total), "X-Content-Type-Options": "nosniff" },
    });
  } catch (error) {
    logFailure("The orders could not be exported", error);
    return refuseExport(503, "The file was not made, because the download could not be written into the activity log. Please try again in a minute.");
  }
}
