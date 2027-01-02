import { and, asc, count, desc, eq, gte, ilike, inArray, isNotNull, isNull, lte, or, sql, type SQL } from "drizzle-orm";
import type { Db } from "@/db/client";
import {
  media,
  orderEvents,
  orderNotes,
  orderPhotos,
  orders,
  orderStatuses,
  productImages,
  reviews,
  staff as staffTable,
  type ApprovalItem,
  type ApprovalWay,
  type OrderAnswer,
  type OrderChannel,
  type OrderStatus,
} from "@/db/schema";
import { mediaPicture, type DrawnPicture } from "@/features/media/address";
import type { Staff } from "@/features/staff/store";
import { logFailure } from "@/lib/log";
import { pageOf } from "@/lib/pages";
import { readFile, type PrivateFile } from "@/lib/storage";
import { storableText } from "@/lib/text";
import { approvalStanding, openItems, type ApprovalStanding, type OrderEvent } from "./agreed";
import { sameApprovals, stopUnless, visibleTo, whileStill } from "./guard";
import type { OrderDetails } from "./schema";
import { neededMark, openStatuses, orderSteps, reasonLength, reasonNeeded } from "./status";

/* -------------------------------------------------------------------------- */
/* The list                                                                    */
/* -------------------------------------------------------------------------- */

export type OrderListItem = {
  orderCode: string;
  status: OrderStatus;
  productName: string;
  /** The size or option ordered, for a product that has them. */
  variantName: string | null;
  quantity: number;
  customerName: string;
  phone: string;
  /** Empty for an order added by hand that has no address yet. */
  city: string;
  neededBy: string | null;
  createdAt: Date;
  assignedName: string | null;
  /** `manual` is shown as "Added by hand". */
  source: "website" | "manual";
};

export type OrderFilter = { status?: OrderStatus | "open"; search?: string };

/** The orders a person may see that the search and the filter leave. */
function matching(staff: Staff, { status, search: typed }: OrderFilter): SQL | undefined {
  const search = typed?.trim();
  const like = `%${search?.replace(/[%_\\]/g, "\\$&")}%`;
  // The digits as they were typed, which may be the last ones of a number, and without the 0 that some people write in front of a whole one.
  const digits = search?.replace(/\D/g, "") ?? "";
  const phones = [...new Set([digits, digits.replace(/^0+/, "")])].filter((part) => part.length >= 4);
  return and(
    visibleTo(staff),
    status === "open" ? inArray(orders.status, [...openStatuses]) : status ? eq(orders.status, status) : undefined,
    search ? or(ilike(orders.orderCode, like), ilike(orders.customerName, like), ilike(orders.productName, like), ...phones.map((part) => ilike(orders.phone, `%${part}%`))) : undefined,
  );
}

/**
 * Runs a reading that may have a customer's name or phone number among its
 * values, because somebody searched for it. Next.js writes the error of a page
 * into the host's log with every value in it, so only a plain one goes on.
 */
async function reading<T>(read: () => Promise<T>): Promise<T> {
  try {
    return await read();
  } catch (error) {
    logFailure("The orders could not be read", error);
    throw new Error("The orders could not be read");
  }
}

const listed = (db: Db, where: SQL | undefined) =>
  db
    .select({
      orderCode: orders.orderCode,
      status: orders.status,
      productName: orders.productName,
      variantName: orders.variantName,
      quantity: orders.quantity,
      customerName: orders.customerName,
      phone: orders.phone,
      city: orders.city,
      neededBy: orders.neededBy,
      createdAt: orders.createdAt,
      assignedName: staffTable.name,
      source: orders.source,
    })
    .from(orders)
    .leftJoin(staffTable, eq(staffTable.id, orders.assignedTo))
    .where(where)
    .orderBy(desc(orders.createdAt), desc(orders.id));

/** The newest orders, at most 200, for a short list such as the dashboard's. The order list itself is `listOrderPage`. */
export async function listOrders(db: Db, staff: Staff, filter: OrderFilter = {}): Promise<OrderListItem[]> {
  return reading(() => listed(db, matching(staff, filter)).limit(200));
}

export const ordersPerPage = 100;
/** `total` counts every order the search and the filter leave. `page` is the page that is shown: the last one when a later one was asked for. */
export type OrderPage = { orders: OrderListItem[]; total: number; page: number; pages: number };

/** One page of the order list, newest first. */
export async function listOrderPage(db: Db, staff: Staff, { page = 1, ...filter }: OrderFilter & { page?: number } = {}): Promise<OrderPage> {
  return reading(async () => {
    const where = matching(staff, filter);
    const total = await db.$count(orders, where);
    const { skip, ...at } = pageOf(total, page, ordersPerPage);
    const rows = total === 0 ? [] : await listed(db, where).limit(ordersPerPage).offset(skip);
    return { orders: rows, total, ...at };
  });
}

/* -------------------------------------------------------------------------- */
/* The board                                                                   */
/* -------------------------------------------------------------------------- */

/** Delivered orders leave the board this long after they were closed. */
export const deliveredShownDays = 30;
/** The most cards in one column. The rest is in the list. */
export const cardsPerColumn = 100;

export type BoardCard = {
  orderCode: string;
  status: OrderStatus;
  productName: string;
  variantName: string | null;
  quantity: number;
  customerName: string;
  neededBy: string | null;
  /** When it was delivered. Null while it is open. */
  closedAt: Date | null;
  /** Needed within 7 days, or should have been there already. */
  mark: "past" | "soon" | null;
  assignedName: string | null;
  source: "website" | "manual";
  /** What the customer has not approved yet. `reasonNeeded(from, to, open)` says with it whether a move asks for a reason. Always empty once the order is delivered. */
  open: ApprovalItem[];
};
/** `total` counts all orders of the column, also those that are not shown. */
export type BoardColumn = { status: (typeof orderSteps)[number]; cards: BoardCard[]; total: number };

/**
 * The board: a column for each step, with what is needed first on top. The
 * delivered orders are those of the last 30 days, the latest first. Cancelled
 * orders are in the list only. The search counts here as it does there; the
 * status filter does not, because the columns are the statuses. `today` is the
 * date in India.
 */
export async function getBoard(db: Db, staff: Staff, { search }: Pick<OrderFilter, "search">, today: string, now = new Date()): Promise<BoardColumn[]> {
  const closedSince = new Date(now.getTime() - deliveredShownDays * 24 * 60 * 60 * 1000);
  const first = sql`case when ${orders.status} = 'delivered' then ${orders.closedAt} end desc nulls last, ${orders.neededBy} asc nulls last, ${orders.createdAt} asc, ${orders.id} asc`;
  const cards = db
    .select({
      id: orders.id,
      orderCode: orders.orderCode,
      status: orders.status,
      productName: orders.productName,
      variantName: orders.variantName,
      quantity: orders.quantity,
      customerName: orders.customerName,
      neededBy: orders.neededBy,
      closedAt: orders.closedAt,
      assignedName: staffTable.name,
      source: orders.source,
      agreedPriceInr: orders.agreedPriceInr,
      total: sql<number>`(count(*) over (partition by ${orders.status}))::integer`.as("total"),
      place: sql<number>`(row_number() over (partition by ${orders.status} order by ${first}))::integer`.as("place"),
    })
    .from(orders)
    .leftJoin(staffTable, eq(staffTable.id, orders.assignedTo))
    .where(and(matching(staff, { search }), or(inArray(orders.status, [...openStatuses]), and(eq(orders.status, "delivered"), gte(orders.closedAt, closedSince)))))
    .as("cards");
  const rows = await reading(() => db.select().from(cards).where(lte(cards.place, cardsPerColumn)).orderBy(cards.place));
  const events = await approvalEvents(db, rows.filter((row) => row.status !== "delivered").map((row) => row.id));
  return orderSteps.map((status) => {
    const inColumn = rows.filter((row) => row.status === status);
    return {
      status,
      total: inColumn[0]?.total ?? 0,
      cards: inColumn.map(({ id, agreedPriceInr, total: _total, place: _place, ...card }) => {
        void [_total, _place];
        return { ...card, mark: neededMark(card, today), open: status === "delivered" ? [] : openItems(approvalStanding(events.get(id) ?? [], agreedPriceInr)) };
      }),
    };
  });
}

/** The lines of the history that say what is approved (`approvalStanding`), for each of these orders. */
async function approvalEvents(db: Db, orderIds: string[]): Promise<Map<string, Pick<OrderEvent, "details" | "by" | "createdAt">[]>> {
  if (orderIds.length === 0) return new Map();
  const rows = await db
    .select({ orderId: orderEvents.orderId, details: orderEvents.details, createdAt: orderEvents.createdAt })
    .from(orderEvents)
    .where(and(inArray(orderEvents.orderId, orderIds), isNotNull(orderEvents.details)));
  return Map.groupBy(rows.map((row) => ({ ...row, by: null })), (row) => row.orderId);
}

/* -------------------------------------------------------------------------- */
/* One order                                                                   */
/* -------------------------------------------------------------------------- */

export type OrderDetail = {
  id: string;
  orderCode: string;
  status: OrderStatus;
  productId: string | null;
  productName: string;
  /** The size or option ordered, for a product that has them. */
  variantName: string | null;
  /** For ONE piece, as the website showed it when the order came in. Null while it was to be confirmed, and for an order added by hand. */
  priceInr: number | null;
  /** For the WHOLE order, as agreed with the customer. `priceWords` in agreed.ts puts both in words. */
  agreedPriceInr: number | null;
  quantity: number;
  answers: OrderAnswer[];
  notes: string;
  neededBy: string | null;
  customerName: string;
  /** Digits only, with the country's number in front. */
  phone: string;
  email: string | null;
  /** Empty while there is no address yet. */
  addressLines: string[];
  /** True for an order added by hand without an address: the owner may fill it in, once (`completeAddress`). */
  addressMissing: boolean;
  locale: string;
  source: "website" | "manual";
  /** Only for an order added by hand: how it came, and how the customer agreed to their details being kept. */
  channel: OrderChannel | null;
  consentNote: string | null;
  /** Why nothing of this order may be deleted, in the owner's words. Null when there is no hold. */
  holdReason: string | null;
  createdAt: Date;
  closedAt: Date | null;
  assignedTo: string | null;
  assignedName: string | null;
  photos: { id: string; bytes: number }[];
  staffNotes: { id: string; body: string; by: string | null; followUpOn: string | null; followUpDoneAt: Date | null; createdAt: Date }[];
  /** What the customer approved and what not, one line for each item. */
  approvals: ApprovalStanding[];
  /** Newest first. `historyLine` in agreed.ts puts each in words. */
  events: OrderEvent[];
};

/** The address as it is written on a parcel, line by line. Empty when none was given. */
export const addressLinesOf = (order: { addressLine1: string; addressLine2: string; city: string; state: string; pincode: string }): string[] =>
  [order.addressLine1, order.addressLine2, [[order.city, order.state].filter(Boolean).join(", "), order.pincode].filter(Boolean).join(" ")].filter(Boolean);

/** One order with its photos, notes and history, or nothing if it does not exist or this person may not see it. */
export async function getOrder(db: Db, staff: Staff, orderCode: string): Promise<OrderDetail | undefined> {
  const [order] = await db.select().from(orders).where(and(eq(orders.orderCode, orderCode), visibleTo(staff))).limit(1);
  if (!order) return undefined;
  const [photos, notes, events, assigned] = await Promise.all([
    db.select({ id: orderPhotos.id, bytes: orderPhotos.bytes }).from(orderPhotos).where(eq(orderPhotos.orderId, order.id)).orderBy(asc(orderPhotos.createdAt), asc(orderPhotos.id)),
    db
      .select({ id: orderNotes.id, body: orderNotes.body, by: staffTable.name, followUpOn: orderNotes.followUpOn, followUpDoneAt: orderNotes.followUpDoneAt, createdAt: orderNotes.createdAt })
      .from(orderNotes)
      .leftJoin(staffTable, eq(staffTable.id, orderNotes.staffId))
      .where(eq(orderNotes.orderId, order.id))
      .orderBy(desc(orderNotes.createdAt)),
    db
      .select({ type: orderEvents.type, fromStatus: orderEvents.fromStatus, toStatus: orderEvents.toStatus, reason: orderEvents.reason, details: orderEvents.details, by: staffTable.name, createdAt: orderEvents.createdAt })
      .from(orderEvents)
      .leftJoin(staffTable, eq(staffTable.id, orderEvents.staffId))
      .where(eq(orderEvents.orderId, order.id))
      .orderBy(desc(orderEvents.createdAt)),
    order.assignedTo ? db.select({ name: staffTable.name }).from(staffTable).where(eq(staffTable.id, order.assignedTo)).limit(1) : Promise.resolve([]),
  ]);
  return {
    id: order.id,
    orderCode: order.orderCode,
    status: order.status,
    productId: order.productId,
    productName: order.productName,
    variantName: order.variantName,
    priceInr: order.priceInr,
    agreedPriceInr: order.agreedPriceInr,
    quantity: order.quantity,
    answers: Array.isArray(order.answers) ? order.answers : [],
    notes: order.customization,
    neededBy: order.neededBy,
    customerName: order.customerName,
    phone: order.phone,
    email: order.email,
    addressLines: addressLinesOf(order),
    addressMissing: order.source === "manual" && !order.addressLine1,
    locale: order.locale,
    source: order.source,
    channel: order.channel,
    consentNote: order.consentNote,
    holdReason: order.holdReason,
    createdAt: order.createdAt,
    closedAt: order.closedAt,
    assignedTo: order.assignedTo,
    assignedName: assigned[0]?.name ?? null,
    photos,
    staffNotes: notes,
    approvals: approvalStanding(events, order.agreedPriceInr),
    events,
  };
}

/** The main picture of the piece an order is for, also of a piece that is not in the shop any more. Nothing for a custom piece. With `visualization` it carries the caption "Design visualization". */
export async function orderPicture(db: Db, staff: Staff, orderCode: string): Promise<(DrawnPicture & { alt: string; visualization: boolean }) | undefined> {
  const [row] = await db
    .select({ media })
    .from(orders)
    .innerJoin(productImages, eq(productImages.productId, orders.productId))
    .innerJoin(media, eq(media.id, productImages.mediaId))
    .where(and(eq(orders.orderCode, orderCode), visibleTo(staff), eq(media.kind, "image")))
    .orderBy(asc(productImages.sortOrder), asc(productImages.id))
    .limit(1);
  const picture = row && mediaPicture(row.media);
  return picture ? { ...picture, alt: row.media.alt.en, visualization: row.media.visualization } : undefined;
}

/** Where an order stands now, and who moved it there, for the person whose move came second. */
export async function lastMove(db: Db, staff: Staff, orderCode: string): Promise<{ status: OrderStatus; by: string | null; at: Date | null } | undefined> {
  const [row] = await db
    .select({ status: orders.status, by: staffTable.name, at: orderEvents.createdAt })
    .from(orders)
    .leftJoin(orderEvents, and(eq(orderEvents.orderId, orders.id), eq(orderEvents.type, "status")))
    .leftJoin(staffTable, eq(staffTable.id, orderEvents.staffId))
    .where(and(eq(orders.orderCode, orderCode), visibleTo(staff)))
    .orderBy(sql`${orderEvents.createdAt} desc nulls last`)
    .limit(1);
  return row;
}

/* -------------------------------------------------------------------------- */
/* Changes. Each says what the person saw, and is refused when that is no      */
/* longer so: see guard.ts.                                                    */
/* -------------------------------------------------------------------------- */

/** The order a change is about, if this person may see it. */
async function read(db: Db, staff: Staff, orderCode: string) {
  const [order] = await db
    .select({ id: orders.id, status: orders.status, priceInr: orders.priceInr, agreedPriceInr: orders.agreedPriceInr, assignedTo: orders.assignedTo, holdReason: orders.holdReason, source: orders.source, addressLine1: orders.addressLine1 })
    .from(orders)
    .where(and(eq(orders.orderCode, orderCode), visibleTo(staff)))
    .limit(1);
  return order;
}

const ofOrder = (staff: Staff, id: string) => and(eq(orders.id, id), visibleTo(staff));
const priceIs = (price: number | null) => sql`${orders.agreedPriceInr} is not distinct from ${price}::integer`;
/** What to answer when a change was stopped: the order is another one by now, or it is not there for this person any more. */
const stopped = async (db: Db, staff: Staff, orderCode: string): Promise<"changed" | "unknown"> => ((await read(db, staff, orderCode)) ? "changed" : "unknown");
/** A reason or a note of one line, as it is kept. */
const oneLine = (text: string) => storableText(text).replace(/\s+/g, " ").trim();

/**
 * - `reasonNeeded`: cancelling, taking up again and moving back ask for a reason
 * - `approvalNeeded`: work would begin while the customer has not approved everything
 * - `same`: it has that status already
 * - `moved`: it is no longer where the person saw it (`from`)
 */
export type StatusChange = "done" | "reasonNeeded" | "approvalNeeded" | "same" | "moved" | "unknown";

/**
 * Moves an order to another status and writes the change, who made it and why
 * into its history. `from` is the status the person's screen showed: when
 * somebody else moved the order since, nothing happens. Without it the status
 * of this moment counts. The customer's original brief is never touched.
 */
export async function changeOrderStatus(db: Db, staff: Staff, orderCode: string, to: OrderStatus, reason: string, { from, now = new Date() }: { from?: OrderStatus; now?: Date } = {}): Promise<StatusChange> {
  if (!orderStatuses.includes(to)) return "unknown";
  const why = oneLine(reason);
  const written = why.length >= reasonLength.min;
  let seen = from;
  // Somebody may come in between the reading and the writing. It is then read again, so that the answer is true of what is there.
  for (let tries = 0; tries < 3; tries += 1) {
    const order = await read(db, staff, orderCode);
    if (!order) return "unknown";
    if (order.status === to) return "same";
    seen ??= order.status;
    if (order.status !== seen) return "moved";
    // What is approved matters only to a move without a reason.
    const events = written ? undefined : ((await approvalEvents(db, [order.id])).get(order.id) ?? []);
    const needed = reasonNeeded(order.status, to, events ? openItems(approvalStanding(events, order.agreedPriceInr)) : []);
    if (needed && !written) return needed === "approval" ? "approvalNeeded" : "reasonNeeded";
    const done = await whileStill(db, and(ofOrder(staff, order.id), eq(orders.status, order.status), events && priceIs(order.agreedPriceInr)), [
      ...(events ? [stopUnless(db, sameApprovals(order.id, events.length))] : []),
      db.update(orders).set({ status: to, closedAt: to === "delivered" || to === "cancelled" ? now : null, updatedAt: now }).where(eq(orders.id, order.id)),
      db.insert(orderEvents).values({ orderId: order.id, type: "status", fromStatus: order.status, toStatus: to, reason: why || null, staffId: staff.id, createdAt: now }),
    ]);
    if (done) return "done";
  }
  return "moved";
}

/** `same`: nothing was left to change. `changed`: somebody else changed it since the person saw it. */
export type OrderChange = "done" | "same" | "changed" | "unknown";

/** Writes down the price agreed for the whole order, in whole rupees, or takes it out (null). `seen` is the agreed price the screen showed. The owner may, and the staff member the order is assigned to. */
export async function setAgreedPrice(db: Db, staff: Staff, orderCode: string, price: number | null, seen: number | null, now = new Date()): Promise<OrderChange> {
  const order = await read(db, staff, orderCode);
  if (!order) return "unknown";
  if (order.agreedPriceInr === price) return "same";
  if (order.agreedPriceInr !== seen) return "changed";
  const done = await whileStill(db, and(ofOrder(staff, order.id), priceIs(seen)), [
    db.update(orders).set({ agreedPriceInr: price, updatedAt: now }).where(eq(orders.id, order.id)),
    db.insert(orderEvents).values({ orderId: order.id, type: "data", details: { kind: "price", from: seen, to: price }, staffId: staff.id, createdAt: now }),
  ]);
  return done ? "done" : stopped(db, staff, orderCode);
}

/** What the customer approved, how, and on which day (YYYY-MM-DD). `seenPrice` is the agreed price the screen showed: the customer approves that price and no other. `startOn` is the day agreed for the start of the work, if it is known; it counts only with the start date. */
export type NewApproval = { items: ApprovalItem[]; how: ApprovalWay; on: string; seenPrice: number | null; startOn?: string };

/**
 * Writes down that the customer approved something, and answers with the items
 * that were written down. What is approved already stays as the first person
 * wrote it, and is left out of the answer; `same` when nothing else is left.
 * `noPrice`: the price was ticked, but there is none yet, neither agreed nor
 * from the website. `changed`: the price was ticked and is another one by now,
 * or somebody recorded or took back an approval in this very moment.
 */
export async function recordApproval(db: Db, staff: Staff, orderCode: string, { items, how, on, seenPrice, startOn }: NewApproval, now = new Date()): Promise<ApprovalItem[] | "same" | "noPrice" | "changed" | "unknown"> {
  const order = await read(db, staff, orderCode);
  if (!order) return "unknown";
  if (items.includes("price") && order.agreedPriceInr !== seenPrice) return "changed";
  const events = (await approvalEvents(db, [order.id])).get(order.id) ?? [];
  const open = openItems(approvalStanding(events, order.agreedPriceInr));
  const fresh = [...new Set(items)].filter((item) => open.includes(item));
  if (fresh.length === 0) return "same";
  const withPrice = fresh.includes("price");
  if (withPrice && seenPrice === null && order.priceInr === null) return "noPrice";
  const details = { kind: "approved" as const, items: fresh, how, on, ...(withPrice ? { priceInr: seenPrice } : {}), ...(startOn && fresh.includes("startDate") ? { startOn } : {}) };
  const done = await whileStill(db, and(ofOrder(staff, order.id), withPrice ? priceIs(seenPrice) : undefined), [
    stopUnless(db, sameApprovals(order.id, events.length)),
    db.insert(orderEvents).values({ orderId: order.id, type: "approval", details, staffId: staff.id, createdAt: now }),
  ]);
  return done ? fresh : stopped(db, staff, orderCode);
}

/** Opens approved items again, with a written reason: for a wrong tick, or when the customer changed their mind. `same` when none of them is approved. */
export async function reopenApproval(db: Db, staff: Staff, orderCode: string, items: ApprovalItem[], reason: string, now = new Date()): Promise<OrderChange> {
  const order = await read(db, staff, orderCode);
  if (!order) return "unknown";
  const events = (await approvalEvents(db, [order.id])).get(order.id) ?? [];
  const open = openItems(approvalStanding(events, order.agreedPriceInr));
  const approved = [...new Set(items)].filter((item) => !open.includes(item));
  if (approved.length === 0) return "same";
  const done = await whileStill(db, ofOrder(staff, order.id), [
    stopUnless(db, sameApprovals(order.id, events.length)),
    db.insert(orderEvents).values({ orderId: order.id, type: "approval", details: { kind: "reopened", items: approved }, reason: oneLine(reason), staffId: staff.id, createdAt: now }),
  ]);
  return done ? "done" : stopped(db, staff, orderCode);
}

/**
 * Puts an order on hold: nothing of it is deleted until the hold is lifted.
 * Only the owner may, with a written reason. `changed` when it is on hold
 * already.
 */
export async function setHold(db: Db, staff: Staff, orderCode: string, reason: string, now = new Date()): Promise<Exclude<OrderChange, "same"> | "forbidden"> {
  if (staff.role !== "owner") return "forbidden";
  const order = await read(db, staff, orderCode);
  if (!order) return "unknown";
  const why = oneLine(reason);
  const done = await whileStill(db, and(ofOrder(staff, order.id), isNull(orders.holdReason)), [
    db.update(orders).set({ holdReason: why, updatedAt: now }).where(eq(orders.id, order.id)),
    db.insert(orderEvents).values({ orderId: order.id, type: "data", details: { kind: "hold", set: true }, reason: why, staffId: staff.id, createdAt: now }),
  ]);
  return done ? "done" : stopped(db, staff, orderCode);
}

/** Lifts a hold, with a written reason. Only the owner may. `seen` is the reason of the hold that the screen showed, so that nobody lifts another one. `same` when there is no hold. */
export async function liftHold(db: Db, staff: Staff, orderCode: string, reason: string, seen: string, now = new Date()): Promise<OrderChange | "forbidden"> {
  if (staff.role !== "owner") return "forbidden";
  const order = await read(db, staff, orderCode);
  if (!order) return "unknown";
  if (order.holdReason === null) return "same";
  const done = await whileStill(db, and(ofOrder(staff, order.id), eq(orders.holdReason, oneLine(seen))), [
    db.update(orders).set({ holdReason: null, updatedAt: now }).where(eq(orders.id, order.id)),
    db.insert(orderEvents).values({ orderId: order.id, type: "data", details: { kind: "hold", set: false }, reason: oneLine(reason), staffId: staff.id, createdAt: now }),
  ]);
  return done ? "done" : stopped(db, staff, orderCode);
}

/**
 * Fills in the address of an order that was added by hand without one. It can
 * be done once, and only by the owner, who adds such orders. `same` when the
 * order has an address. The history says that it was done, never the address.
 */
export async function completeAddress(db: Db, staff: Staff, orderCode: string, address: Pick<OrderDetails, "addressLine1" | "addressLine2" | "city" | "state" | "pincode">, now = new Date()): Promise<Exclude<OrderChange, "changed"> | "forbidden"> {
  if (staff.role !== "owner") return "forbidden";
  const order = await read(db, staff, orderCode);
  if (!order) return "unknown";
  const { addressLine1, addressLine2, city, state, pincode } = address;
  const done = await whileStill(db, and(ofOrder(staff, order.id), eq(orders.source, "manual"), eq(orders.addressLine1, "")), [
    db.update(orders).set({ addressLine1, addressLine2, city, state, pincode, updatedAt: now }).where(eq(orders.id, order.id)),
    db.insert(orderEvents).values({ orderId: order.id, type: "data", details: { kind: "address" }, staffId: staff.id, createdAt: now }),
  ]);
  return done ? "done" : (await stopped(db, staff, orderCode)) === "unknown" ? "unknown" : "same";
}

/**
 * Gives an order to a staff member, or to no one (null). Only the owner may.
 * `from` is the person the screen showed: when somebody else assigned the
 * order since, nothing happens. `person`: there is no such account, or it is
 * switched off.
 */
export async function assignOrder(db: Db, owner: Staff, orderCode: string, staffId: string | null, { from, now = new Date() }: { from?: string | null; now?: Date } = {}): Promise<OrderChange | "person" | "forbidden"> {
  if (owner.role !== "owner") return "forbidden";
  const order = await read(db, owner, orderCode);
  if (!order) return "unknown";
  if (order.assignedTo === staffId) return "same";
  if (from !== undefined && order.assignedTo !== from) return "changed";
  let name = "no one";
  if (staffId) {
    const [person] = await db.select({ name: staffTable.name }).from(staffTable).where(and(eq(staffTable.id, staffId), eq(staffTable.active, true))).limit(1);
    if (!person) return "person";
    name = person.name;
  }
  const done = await whileStill(db, and(ofOrder(owner, order.id), sql`${orders.assignedTo} is not distinct from ${order.assignedTo}::uuid`), [
    db.update(orders).set({ assignedTo: staffId, updatedAt: now }).where(eq(orders.id, order.id)),
    db.insert(orderEvents).values({ orderId: order.id, type: "assignment", reason: `Assigned to ${name}`, staffId: owner.id, createdAt: now }),
  ]);
  return done ? "done" : stopped(db, owner, orderCode);
}

/** Adds a staff note to an order, with an optional date to follow up on. */
export async function addOrderNote(db: Db, staff: Staff, orderCode: string, body: string, followUpOn?: string): Promise<boolean> {
  const order = await read(db, staff, orderCode);
  if (!order) return false;
  return whileStill(db, ofOrder(staff, order.id), [db.insert(orderNotes).values({ orderId: order.id, staffId: staff.id, body: storableText(body).trim(), followUpOn: followUpOn || null })]);
}

/** Marks a follow-up as done. The first press counts: a second one changes nothing. False when there is no such note, or its order is not this person's any more. */
export async function finishFollowUp(db: Db, staff: Staff, noteId: string, now = new Date()): Promise<boolean> {
  const [note] = await db
    .select({ orderId: orderNotes.orderId })
    .from(orderNotes)
    .innerJoin(orders, eq(orders.id, orderNotes.orderId))
    .where(and(eq(orderNotes.id, noteId), visibleTo(staff)))
    .limit(1);
  if (!note) return false;
  return whileStill(db, ofOrder(staff, note.orderId), [db.update(orderNotes).set({ followUpDoneAt: now }).where(and(eq(orderNotes.id, noteId), isNull(orderNotes.followUpDoneAt)))]);
}

/* -------------------------------------------------------------------------- */
/* Photos and the dashboard                                                    */
/* -------------------------------------------------------------------------- */

/** A reference photo, only for someone who may see its order. */
export async function orderPhotoFile(db: Db, staff: Staff, photoId: string): Promise<PrivateFile | undefined> {
  if (!/^[0-9a-f-]{36}$/.test(photoId)) return undefined;
  const [photo] = await db
    .select({ key: orderPhotos.storageKey })
    .from(orderPhotos)
    .innerJoin(orders, eq(orders.id, orderPhotos.orderId))
    .where(and(eq(orderPhotos.id, photoId), visibleTo(staff)))
    .limit(1);
  return photo ? readFile(db, photo.key) : undefined;
}

export type StudioCounts = { newOrders: number; openOrders: number; followUpsDue: number; pendingReviews: number };

/** The numbers on the dashboard: what is waiting for someone to act. `today` is YYYY-MM-DD in India. */
export async function studioCounts(db: Db, staff: Staff, today: string): Promise<StudioCounts> {
  const [[fresh], [open], [due], [pending]] = await Promise.all([
    db.select({ total: count() }).from(orders).where(and(visibleTo(staff), eq(orders.status, "new"))),
    db.select({ total: count() }).from(orders).where(and(visibleTo(staff), inArray(orders.status, [...openStatuses]))),
    db
      .select({ total: count() })
      .from(orderNotes)
      .innerJoin(orders, eq(orders.id, orderNotes.orderId))
      .where(and(visibleTo(staff), lte(orderNotes.followUpOn, today), isNull(orderNotes.followUpDoneAt))),
    staff.role === "owner" ? db.select({ total: count() }).from(reviews).where(eq(reviews.status, "pending")) : Promise.resolve([{ total: 0 }]),
  ]);
  return { newOrders: fresh?.total ?? 0, openOrders: open?.total ?? 0, followUpsDue: due?.total ?? 0, pendingReviews: pending?.total ?? 0 };
}

/** Follow-ups that are due, oldest first, for the dashboard. */
export async function dueFollowUps(db: Db, staff: Staff, today: string) {
  return db
    .select({ noteId: orderNotes.id, body: orderNotes.body, followUpOn: orderNotes.followUpOn, orderCode: orders.orderCode, customerName: orders.customerName })
    .from(orderNotes)
    .innerJoin(orders, eq(orders.id, orderNotes.orderId))
    .where(and(visibleTo(staff), lte(orderNotes.followUpOn, today), isNull(orderNotes.followUpDoneAt)))
    .orderBy(asc(orderNotes.followUpOn))
    .limit(20);
}
