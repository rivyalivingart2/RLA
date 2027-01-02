import { and, asc, desc, eq, inArray, isNotNull, isNull, notInArray, or, sql, type SQL } from "drizzle-orm";
import { longDate } from "@/components/studio/format";
import type { Db } from "@/db/client";
import { activityLog, orderEvents, orderNotes, orderPhotos, orders, type OrderStatus } from "@/db/schema";
import { privacyLacks, type PrivacySentence } from "@/features/content/privacy";
import type { Staff } from "@/features/staff/store";
import { logFailure } from "@/lib/log";
import { deleteFolder } from "@/lib/storage";
import { storableText } from "@/lib/text";
import { isOrderCode } from "./code";
import { stopUnless, whileStill } from "./guard";
import { normalizePhone, todayInIndia } from "./schema";
import { isOpen, openStatuses } from "./status";

/*
 * Deleting a customer's data by the rules of section 7 of the plan. Only the
 * owner may, and nothing is ever deleted by itself. An open order and a hold
 * stop it, and both are looked at again in the very transaction that deletes.
 *
 * All periods are counted in days of the calendar in India. Something is due
 * from the day after the last day it is kept (`keptUntil`), so a period has
 * always passed completely.
 */

/** How long something is kept after the order was closed, or after the last contact. */
export const keptFor = { photosDays: 90, inquiryDays: 90, orderMonths: 12 } as const;

/** What the privacy page has to say of orders that are added by hand and of what stays after a deletion, ready to be copied. The same words stand in the text that a new database starts with, db/seed/content/pages.json. */
export const orderPrivacy: readonly PrivacySentence[] = [
  {
    heading: "What we collect and why",
    instead: true,
    text: "We collect your name, phone number, delivery address, optional email, the date you need the piece, customization choices, notes and reference images to respond to your order request and manage the agreed work. We add our own notes, the agreed price and what you approved. Do not include information that the design discussion does not need.",
  },
  { heading: "What we collect and why", text: "When you order by WhatsApp, by phone or in the studio, we write the same details into the same records ourselves, with a note of how you agreed to it." },
  {
    heading: "Access, correction and deletion",
    text: "After a deletion our records on this website keep only a line in our activity log: the order’s ID, what was done with it, when and by which of us, and nothing about you. Order lists we downloaded, order cards we printed and our WhatsApp chat with you are outside these records, and we delete them by hand.",
  },
];
/** The privacy page while it says nothing of orders taken by phone or of the delivery address, to remind the owner of `orderPrivacy`; null once it names both. It stops nothing. */
export const ordersMissingInPrivacy = async (db: Db, staff: Staff) => (await privacyLacks(db, staff, "by phone")) ?? privacyLacks(db, staff, "delivery address");

/** What is deleted: the whole order with everything that belongs to it, or only the customer's reference photos. */
export type Deleted = "order" | "photos";

/** What the page on deleting shows of an order. */
type Line = {
  /** The database id, by which a ticked line is sent. */
  id: string;
  orderCode: string;
  productName: string;
  variantName: string | null;
  customerName: string;
  status: OrderStatus;
  createdAt: Date;
  closedAt: Date | null;
  /** How many photos and staff notes would go. */
  photos: number;
  notes: number;
  /** Why the order is on hold, or null. */
  holdReason: string | null;
};

export type DueLine = Line & {
  closedAt: Date;
  /** `order`: everything is due. `photos`: only the photos are, the order itself is kept longer. */
  what: Deleted;
  /**
   * Why: the photos of a closed order (90 days after closing), an inquiry that
   * never became an order (90 days after the last contact), or an order (12
   * months after closing).
   */
  why: "photos" | "inquiry" | "order";
  /** The last day it was to be kept, and the day of the last contact (YYYY-MM-DD). */
  keptUntil: string;
  lastContactOn: string;
};

export type CustomerLine = Line & {
  phone: string;
  email: string | null;
  /** What was searched for stands in the order itself. Otherwise it was found because it has the same phone number or email address as one that does. */
  direct: boolean;
  /** Why it cannot be deleted now: it is not finished, or it is on hold. */
  stopped: "open" | "held" | null;
  /** The last day it would be kept without a request (YYYY-MM-DD). Null while it is open. */
  keptUntil: string | null;
};

/* -------------------------------------------------------------------------- */
/* The periods, in the database                                                */
/* -------------------------------------------------------------------------- */

const inIndia = (moment: SQL) => sql`(${moment} at time zone 'Asia/Kolkata')::date`;
/** One of these in the history shows that the inquiry became an order. */
const agreedStatuses = sql.raw(["confirmed", "making", "shipped", "delivered"].map((status) => `'${status}'`).join(", "));
const neverConfirmed = sql`(${orders.status} = 'cancelled' and not exists (select 1 from ${orderEvents} where ${orderEvents.orderId} = ${orders.id} and (${orderEvents.toStatus} in (${agreedStatuses}) or ${orderEvents.fromStatus} in (${agreedStatuses}))))`;
/** The latest of closing, a note and a change of the status, the price, an approval or the address. Assigning the order, a hold and deleting the photos are the studio's own tidying, and no contact with the customer. */
const lastContact = sql`greatest(${orders.closedAt},
  (select max(${orderNotes.createdAt}) from ${orderNotes} where ${orderNotes.orderId} = ${orders.id}),
  (select max(${orderEvents.createdAt}) from ${orderEvents} where ${orderEvents.orderId} = ${orders.id} and ${orderEvents.type} <> 'assignment' and coalesce(${orderEvents.details}->>'kind', '') not in ('hold', 'photos')))`;
const photosKeptUntil = sql`(${inIndia(sql`${orders.closedAt}`)} + ${sql.raw(String(keptFor.photosDays))})`;
const orderKeptUntil = sql`(case when ${neverConfirmed} then ${inIndia(lastContact)} + ${sql.raw(String(keptFor.inquiryDays))} else (${inIndia(sql`${orders.closedAt}`)} + interval '${sql.raw(String(keptFor.orderMonths))} months')::date end)`;
// Wrapped once more on purpose: of a column named directly in the list of a select, Drizzle leaves the table's name out, and "id" would then be the photo's.
const photoCount = sql<number>`${sql`(select count(*)::integer from ${orderPhotos} where ${orderPhotos.orderId} = ${orders.id})`}`;
const noteCount = sql<number>`${sql`(select count(*)::integer from ${orderNotes} where ${orderNotes.orderId} = ${orders.id})`}`;
const hasPhotos = sql`exists (select 1 from ${orderPhotos} where ${orderPhotos.orderId} = ${orders.id})`;

const isFinished = notInArray(orders.status, [...openStatuses]);
/** True of an order whose period has passed on the day `today`. */
const isDue = (what: Deleted, today: string) => sql`${what === "order" ? orderKeptUntil : photosKeptUntil} < ${today}::date`;

const lineColumns = {
  id: orders.id,
  orderCode: orders.orderCode,
  productName: orders.productName,
  variantName: orders.variantName,
  customerName: orders.customerName,
  status: orders.status,
  createdAt: orders.createdAt,
  closedAt: orders.closedAt,
  photos: photoCount,
  notes: noteCount,
  holdReason: orders.holdReason,
};

/** The most lines the page shows at once. What is over comes up once these are done. */
export const dueShown = 200;

/**
 * What is due to be deleted today, what has waited longest first. An order
 * comes once: when all of it is due, its photos are not listed on their own.
 * `held` is what would be due if it were not on hold; it cannot be deleted.
 * `more` is true when there is more than one page can show. Nothing for
 * anybody but the owner.
 */
export async function listDue(db: Db, staff: Staff, now = new Date()): Promise<{ due: DueLine[]; held: DueLine[]; more: boolean }> {
  if (staff.role !== "owner") return { due: [], held: [], more: false };
  const today = todayInIndia(now);
  const whole = isDue("order", today);
  const rows = await db
    .select({
      ...lineColumns,
      whole: sql<boolean>`${whole}`,
      inquiry: sql<boolean>`${neverConfirmed}`,
      keptUntil: sql<string>`(case when ${whole} then ${orderKeptUntil} else ${photosKeptUntil} end)::text`.as("kept_until"),
      lastContactOn: sql<string>`${inIndia(lastContact)}::text`,
    })
    .from(orders)
    .where(and(isFinished, isNotNull(orders.closedAt), or(whole, and(isDue("photos", today), hasPhotos))))
    .orderBy(sql`kept_until asc`, asc(orders.orderCode))
    .limit(dueShown + 1);
  const lines = rows.slice(0, dueShown).map(({ whole: all, inquiry, closedAt, ...line }): DueLine => ({ ...line, closedAt: closedAt!, what: all ? "order" : "photos", why: all ? (inquiry ? "inquiry" : "order") : "photos" }));
  return { due: lines.filter((line) => line.holdReason === null), held: lines.filter((line) => line.holdReason !== null), more: rows.length > dueShown };
}

/** The last day one order is kept (YYYY-MM-DD), for its own page. Null while it is open, and for anybody but the owner. It is looked for by its ID alone: what fails on a page is written into the host's log with every value in it. */
export async function orderKept(db: Db, staff: Staff, orderCode: string): Promise<string | null> {
  if (staff.role !== "owner") return null;
  const [order] = await db.select({ keptUntil: sql<string | null>`${orderKeptUntil}::text` }).from(orders).where(and(eq(orders.orderCode, orderCode), isFinished)).limit(1);
  return order?.keptUntil ?? null;
}

/* -------------------------------------------------------------------------- */
/* A customer asked                                                            */
/* -------------------------------------------------------------------------- */

/** Digits written in Hindi or Gujarati, as some phones type them, in their usual form. */
const plainDigits = (text: string) => text.replace(/[\u0966-\u096f\u0ae6-\u0aef]/g, (digit) => String(digit.charCodeAt(0) - (digit < "\u0a00" ? 0x0966 : 0x0ae6)));

/**
 * What was typed to find a customer: an order ID, an email address or a whole
 * phone number in any way of writing it. `end` is the number without what
 * stands for the country, because "+91 (0) 98765 43210", "0091 98765 43210"
 * and "98765 43210" are the same phone.
 */
export function readCustomerSearch(typed: string): { by: "code"; code: string } | { by: "email"; email: string } | { by: "phone"; end: string } | undefined {
  const text = plainDigits(storableText(typed)).trim();
  const code = text.toUpperCase().replace(/\s+/g, "");
  if (isOrderCode(code)) return { by: "code", code };
  if (/^[^\s@]+@[^\s@]+$/.test(text)) return { by: "email", email: text.toLowerCase() };
  if (/^[+\d\s().\-/]+$/.test(text) && normalizePhone(text).length >= 10) return { by: "phone", end: normalizePhone(text).slice(-10) };
  return undefined;
}

const phoneEnd = sql`right(${orders.phone}, 10)`;
const email = sql`lower(${orders.email})`;

/** The most orders shown of one customer. */
const customerShown = 200;

/**
 * Every order of the person who asked, the newest first, with what would be
 * deleted and what stops it. Orders with the same phone number or the same
 * email address count as the same person's; the owner looks at the names
 * before ticking any. Undefined when what was typed is not an order ID, an
 * email address or a whole phone number. Empty for anybody but the owner.
 */
export async function findCustomer(db: Db, staff: Staff, typed: string): Promise<CustomerLine[] | undefined> {
  const search = readCustomerSearch(typed);
  if (!search) return undefined;
  if (staff.role !== "owner") return [];
  const asked = search.by === "code" ? eq(orders.orderCode, search.code) : search.by === "email" ? sql`${email} = ${search.email}` : sql`${phoneEnd} = ${search.end}`;

  // From one order to the others with the same number or address, until no new one comes up.
  const found = new Map<string, { phone: string; email: string | null }>();
  let where: SQL | undefined = asked;
  for (let round = 0; round < 10 && found.size < customerShown; round += 1) {
    const before = found.size;
    const rows = await db.select({ id: orders.id, phone: sql<string>`${phoneEnd}`, email: sql<string | null>`${email}` }).from(orders).where(where).orderBy(desc(orders.createdAt)).limit(customerShown);
    for (const { id, ...person } of rows) found.set(id, person);
    if (found.size === before) break;
    const people = [...found.values()];
    const emails = [...new Set(people.flatMap((person) => (person.email ? [person.email] : [])))];
    where = or(inArray(phoneEnd, [...new Set(people.map((person) => person.phone))]), emails.length > 0 ? inArray(email, emails) : undefined);
  }
  if (found.size === 0) return [];

  const rows = await db
    .select({ ...lineColumns, phone: orders.phone, email: orders.email, direct: sql<boolean>`coalesce(${asked}, false)`, keptUntil: sql<string | null>`${orderKeptUntil}::text` })
    .from(orders)
    .where(inArray(orders.id, [...found.keys()]))
    .orderBy(desc(orders.createdAt));
  return rows.map((row) => ({ ...row, keptUntil: isOpen(row.status) ? null : row.keptUntil, stopped: isOpen(row.status) ? "open" : row.holdReason !== null ? "held" : null }));
}

/* -------------------------------------------------------------------------- */
/* Deleting                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * Why something is deleted: its period has passed (looked at again when it is
 * deleted), or the customer asked for it on the day `askedOn` (YYYY-MM-DD),
 * and then it need not be due.
 */
export type DeletionReason = { by: "period" } | { by: "request"; askedOn: string };

/**
 * - `open`: the order is not finished
 * - `held`: it is on hold, perhaps since a moment ago
 * - `notDue`: the period has not passed (any more): there was a new note, or the order was taken up again
 * - `gone`: it is deleted already, or has no photos any more
 */
export type DeletionRefusal = "forbidden" | "open" | "held" | "notDue" | "gone";

/**
 * Deletes one order with its photos, notes and history, or only its photos.
 * Everything happens in one transaction: the order is held, that it is closed,
 * not on hold and really due is looked at again, the line for the activity
 * log is written, and only then is anything deleted. The line has the order
 * ID, the reason and the owner's name, and nothing of the customer. If it
 * cannot be written, nothing is deleted.
 */
export async function deleteOrderData(db: Db, staff: Staff, id: string, what: Deleted, reason: DeletionReason, now = new Date()): Promise<{ ok: true; orderCode: string } | { ok: false; why: DeletionRefusal; orderCode?: string }> {
  if (staff.role !== "owner") return { ok: false, why: "forbidden" };
  const today = todayInIndia(now);
  const [order] = await db
    .select({ orderCode: orders.orderCode, status: orders.status, holdReason: orders.holdReason, photos: photoCount, due: sql<boolean | null>`${isDue(what, today)}`, inquiry: sql<boolean>`${neverConfirmed}` })
    .from(orders)
    .where(eq(orders.id, id))
    .limit(1);
  const refuse = (why: DeletionRefusal) => ({ ok: false as const, why, ...(order ? { orderCode: order.orderCode } : {}) });
  if (!order) return refuse("gone");
  if (isOpen(order.status)) return refuse("open");
  if (order.holdReason !== null) return refuse("held");
  if (reason.by === "period" && !order.due) return refuse("notDue");
  if (what === "photos" && order.photos === 0) return refuse("gone");

  const { orderCode } = order;
  const why = () => {
    if (reason.by === "request") return `the customer asked for it on ${longDate(reason.askedOn)}`;
    if (what === "photos") return `more than ${keptFor.photosDays} days since it was closed`;
    return order.inquiry ? `it never became an order, and the last contact was more than ${keptFor.inquiryDays} days ago` : `more than ${keptFor.orderMonths} months since it was closed`;
  };
  const line = { staffId: staff.id, staffName: staff.name, entityType: "order", entityId: orderCode, createdAt: now };
  const folder = `orders/${id}/`;
  const done = await whileStill(db, and(eq(orders.id, id), isFinished, isNull(orders.holdReason)), [
    // The notes and the history are counted once the order is held: nobody can add to them from then on.
    ...(reason.by === "period" ? [stopUnless(db, sql`(select ${isDue(what, today)} from ${orders} where ${orders.id} = ${id})`)] : []),
    ...(what === "order"
      ? [
          db.insert(activityLog).values({ ...line, action: "order.delete", summary: `Deleted all data of order ${orderCode}: ${why()}` }),
          deleteFolder(db, folder),
          // Its photos, notes and history go with it.
          db.delete(orders).where(eq(orders.id, id)),
        ]
      : [
          stopUnless(db, sql`exists (select 1 from ${orderPhotos} where ${orderPhotos.orderId} = ${id})`),
          db.insert(activityLog).values({ ...line, action: "order.photos", summary: `Deleted the photos of order ${orderCode}: ${why()}` }),
          db.insert(orderEvents).values({ orderId: id, type: "data", details: { kind: "photos", deleted: order.photos }, staffId: staff.id, createdAt: now }),
          deleteFolder(db, folder),
          db.delete(orderPhotos).where(eq(orderPhotos.orderId, id)),
        ]),
  ]);
  if (done) return { ok: true, orderCode };
  // Something came in between. What it was is read anew, so that the answer names it.
  const [left] = await db.select({ status: orders.status, holdReason: orders.holdReason, photos: photoCount }).from(orders).where(eq(orders.id, id)).limit(1);
  if (!left || (what === "photos" && left.photos === 0)) return refuse("gone");
  return refuse(isOpen(left.status) ? "open" : left.holdReason !== null ? "held" : "notDue");
}

/** The most that one press deletes. */
export const deletedAtOnce = 50;
/** How many orders are deleted at the same time. Each has a transaction of its own, so one that is stopped does not stop the others. */
const together = 5;

export type DeletionResult = {
  /** The order IDs of what is deleted now. */
  deleted: { id: string; orderCode: string }[];
  refused: { id: string; orderCode?: string; why: DeletionRefusal }[];
  /** The answer of the database was lost: it may be deleted all the same. */
  uncertain: { id: string }[];
};

/** Deletes everything that was ticked, each on its own. */
export async function deleteTicked(db: Db, staff: Staff, ticked: { id: string; what: Deleted }[], reason: DeletionReason, now = new Date()): Promise<DeletionResult> {
  const result: DeletionResult = { deleted: [], refused: [], uncertain: [] };
  const list = ticked.slice(0, deletedAtOnce);
  for (let next = 0; next < list.length; next += together) {
    await Promise.all(
      list.slice(next, next + together).map(async ({ id, what }) => {
        try {
          const answer = await deleteOrderData(db, staff, id, what, reason, now);
          if (answer.ok) result.deleted.push({ id, orderCode: answer.orderCode });
          else result.refused.push({ id, orderCode: answer.orderCode, why: answer.why });
        } catch (error) {
          logFailure("The data of an order could not be deleted", error);
          result.uncertain.push({ id });
        }
      }),
    );
  }
  return result;
}

/** When the data of an order was deleted, by whom, and the line of the activity log that says why ("Deleted all data of order RLA-...: the customer asked for it on 1 January 2027"), for the owner who opens a link to it. Nothing when there was no such order, or it is still there. */
export async function deletedOrder(db: Db, staff: Staff, orderCode: string): Promise<{ deletedAt: Date; by: string; summary: string } | undefined> {
  if (staff.role !== "owner" || !isOrderCode(orderCode)) return undefined;
  const [line] = await db
    .select({ deletedAt: activityLog.createdAt, by: activityLog.staffName, summary: activityLog.summary })
    .from(activityLog)
    .where(and(eq(activityLog.action, "order.delete"), eq(activityLog.entityType, "order"), eq(activityLog.entityId, orderCode)))
    .orderBy(desc(activityLog.createdAt))
    .limit(1);
  return line;
}
