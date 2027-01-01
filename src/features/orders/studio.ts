import { and, asc, count, desc, eq, ilike, inArray, isNull, lte, or } from "drizzle-orm";
import type { Db } from "@/db/client";
import { orderEvents, orderNotes, orderPhotos, orders, orderStatuses, reviews, staff as staffTable, type OrderAnswer, type OrderStatus } from "@/db/schema";
import type { Staff } from "@/features/staff/store";
import { readFile, type PrivateFile } from "@/lib/storage";

/** The order of the steps an order moves through. Cancelled stands apart. */
const steps: OrderStatus[] = ["new", "confirmed", "making", "shipped", "delivered"];
const openStatuses: OrderStatus[] = ["new", "confirmed", "making", "shipped"];

/** Staff see only the orders assigned to them; the owner sees all (section 11 of the plan). */
const visibleTo = (staff: Staff) => (staff.role === "owner" ? undefined : eq(orders.assignedTo, staff.id));

export type OrderListItem = {
  orderCode: string;
  status: OrderStatus;
  productName: string;
  customerName: string;
  phone: string;
  city: string;
  neededBy: string | null;
  createdAt: Date;
  assignedName: string | null;
};

export type OrderFilter = { status?: OrderStatus | "open"; search?: string };

export async function listOrders(db: Db, staff: Staff, filter: OrderFilter = {}): Promise<OrderListItem[]> {
  const search = filter.search?.trim();
  const digits = search?.replace(/\D/g, "") ?? "";
  const like = `%${search?.replace(/[%_\\]/g, "\\$&")}%`;
  return db
    .select({
      orderCode: orders.orderCode,
      status: orders.status,
      productName: orders.productName,
      customerName: orders.customerName,
      phone: orders.phone,
      city: orders.city,
      neededBy: orders.neededBy,
      createdAt: orders.createdAt,
      assignedName: staffTable.name,
    })
    .from(orders)
    .leftJoin(staffTable, eq(staffTable.id, orders.assignedTo))
    .where(
      and(
        visibleTo(staff),
        filter.status === "open" ? inArray(orders.status, openStatuses) : filter.status ? eq(orders.status, filter.status) : undefined,
        search ? or(ilike(orders.orderCode, like), ilike(orders.customerName, like), ilike(orders.productName, like), digits.length >= 4 ? ilike(orders.phone, `%${digits}%`) : undefined) : undefined,
      ),
    )
    .orderBy(desc(orders.createdAt))
    .limit(200);
}

export type OrderDetail = {
  id: string;
  orderCode: string;
  status: OrderStatus;
  productId: string | null;
  productName: string;
  /** The size or option ordered, for a product that has them. */
  variantName: string | null;
  priceInr: number | null;
  quantity: number;
  answers: OrderAnswer[];
  notes: string;
  neededBy: string | null;
  customerName: string;
  phone: string;
  email: string | null;
  addressLines: string[];
  locale: string;
  createdAt: Date;
  closedAt: Date | null;
  assignedTo: string | null;
  assignedName: string | null;
  photos: { id: string; bytes: number }[];
  staffNotes: { id: string; body: string; by: string | null; followUpOn: string | null; followUpDoneAt: Date | null; createdAt: Date }[];
  events: { type: string; fromStatus: OrderStatus | null; toStatus: OrderStatus | null; reason: string | null; by: string | null; createdAt: Date }[];
};

/** One order with its photos, notes and history, or nothing if it does not exist or this person may not see it. */
export async function getOrder(db: Db, staff: Staff, orderCode: string): Promise<OrderDetail | undefined> {
  const [order] = await db.select().from(orders).where(and(eq(orders.orderCode, orderCode), visibleTo(staff))).limit(1);
  if (!order) return undefined;
  const [photos, notes, events, assigned] = await Promise.all([
    db.select({ id: orderPhotos.id, bytes: orderPhotos.bytes }).from(orderPhotos).where(eq(orderPhotos.orderId, order.id)).orderBy(asc(orderPhotos.createdAt)),
    db
      .select({ id: orderNotes.id, body: orderNotes.body, by: staffTable.name, followUpOn: orderNotes.followUpOn, followUpDoneAt: orderNotes.followUpDoneAt, createdAt: orderNotes.createdAt })
      .from(orderNotes)
      .leftJoin(staffTable, eq(staffTable.id, orderNotes.staffId))
      .where(eq(orderNotes.orderId, order.id))
      .orderBy(desc(orderNotes.createdAt)),
    db
      .select({ type: orderEvents.type, fromStatus: orderEvents.fromStatus, toStatus: orderEvents.toStatus, reason: orderEvents.reason, by: staffTable.name, createdAt: orderEvents.createdAt })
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
    quantity: order.quantity,
    answers: Array.isArray(order.answers) ? order.answers : [],
    notes: order.customization,
    neededBy: order.neededBy,
    customerName: order.customerName,
    phone: order.phone,
    email: order.email,
    addressLines: [order.addressLine1, order.addressLine2, `${order.city}, ${order.state} ${order.pincode}`].filter(Boolean),
    locale: order.locale,
    createdAt: order.createdAt,
    closedAt: order.closedAt,
    assignedTo: order.assignedTo,
    assignedName: assigned[0]?.name ?? null,
    photos,
    staffNotes: notes,
    events,
  };
}

/** True when a change of status must come with a written reason: cancelling, or moving an order back. */
export function needsReason(from: OrderStatus, to: OrderStatus): boolean {
  if (to === "cancelled" || from === "cancelled") return true;
  return steps.indexOf(to) < steps.indexOf(from);
}

export type StatusChange = "done" | "reasonNeeded" | "same" | "unknown";

/**
 * Moves an order to another status and writes the change, who made it and
 * why into its history. The customer's original brief is never touched.
 */
export async function changeOrderStatus(db: Db, staff: Staff, orderCode: string, to: OrderStatus, reason: string, now = new Date()): Promise<StatusChange> {
  if (!orderStatuses.includes(to)) return "unknown";
  const [order] = await db.select({ id: orders.id, status: orders.status }).from(orders).where(and(eq(orders.orderCode, orderCode), visibleTo(staff))).limit(1);
  if (!order) return "unknown";
  if (order.status === to) return "same";
  const why = reason.trim();
  if (needsReason(order.status, to) && why.length < 3) return "reasonNeeded";
  await db.batch([
    db.update(orders).set({ status: to, closedAt: to === "delivered" || to === "cancelled" ? now : null, updatedAt: now }).where(eq(orders.id, order.id)),
    db.insert(orderEvents).values({ orderId: order.id, type: "status", fromStatus: order.status, toStatus: to, reason: why || null, staffId: staff.id, createdAt: now }),
  ]);
  return "done";
}

/** Adds a staff note to an order, with an optional date to follow up on. */
export async function addOrderNote(db: Db, staff: Staff, orderCode: string, body: string, followUpOn?: string): Promise<boolean> {
  const [order] = await db.select({ id: orders.id }).from(orders).where(and(eq(orders.orderCode, orderCode), visibleTo(staff))).limit(1);
  if (!order) return false;
  await db.insert(orderNotes).values({ orderId: order.id, staffId: staff.id, body: body.trim(), followUpOn: followUpOn || null });
  return true;
}

export async function finishFollowUp(db: Db, staff: Staff, noteId: string, now = new Date()): Promise<boolean> {
  const [note] = await db
    .select({ id: orderNotes.id })
    .from(orderNotes)
    .innerJoin(orders, eq(orders.id, orderNotes.orderId))
    .where(and(eq(orderNotes.id, noteId), visibleTo(staff)))
    .limit(1);
  if (!note) return false;
  await db.update(orderNotes).set({ followUpDoneAt: now }).where(eq(orderNotes.id, noteId));
  return true;
}

/** Gives an order to a staff member, or to no one. Only the owner calls this. */
export async function assignOrder(db: Db, owner: Staff, orderCode: string, staffId: string | null, now = new Date()): Promise<boolean> {
  const [order] = await db.select({ id: orders.id }).from(orders).where(eq(orders.orderCode, orderCode)).limit(1);
  if (!order) return false;
  let name = "no one";
  if (staffId) {
    const [person] = await db.select({ name: staffTable.name }).from(staffTable).where(and(eq(staffTable.id, staffId), eq(staffTable.active, true))).limit(1);
    if (!person) return false;
    name = person.name;
  }
  await db.batch([
    db.update(orders).set({ assignedTo: staffId, updatedAt: now }).where(eq(orders.id, order.id)),
    db.insert(orderEvents).values({ orderId: order.id, type: "assignment", reason: `Assigned to ${name}`, staffId: owner.id, createdAt: now }),
  ]);
  return true;
}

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
    db.select({ total: count() }).from(orders).where(and(visibleTo(staff), inArray(orders.status, openStatuses))),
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

