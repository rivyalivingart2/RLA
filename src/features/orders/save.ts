import { randomUUID } from "node:crypto";
import { count, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { orderEvents, orderPhotos, orders, type OrderAnswer, type OrderStatus } from "@/db/schema";
import type { PreparedImage } from "@/features/media/images";
import type { Staff } from "@/features/staff/store";
import type { Locale } from "@/i18n/config";
import { storeFile } from "@/lib/storage";
import { isOrderCode, newOrderCode } from "./code";
import type { ManualOrder } from "./manual";
import type { OrderDetails } from "./schema";

export type NewOrder = OrderDetails & {
  /** Empty for a custom order. */
  productId: string | null;
  /** The product's English name, copied in so the order still reads right if the product changes. */
  productName: string;
  /** The English name of the size or option chosen (`variantId`), copied in for the same reason. */
  variantName?: string;
  /** The price of the size or option chosen, or else the product's. Empty while it is still to be quoted. */
  priceInr: number | null;
  locale: Locale;
  photos: PreparedImage[];
};

/** What an order added by hand has beside the rest. `by` is the owner who added it. */
export type AddedByHand = Pick<ManualOrder, "channel" | "consentNote" | "agreedPriceInr"> & { by: Staff };

/**
 * Saves an order, its reference photos and its first history line together:
 * either all of it is saved or none of it. Returns the new order ID.
 */
export async function saveOrder(db: Db, order: NewOrder, now = new Date()): Promise<string> {
  return save(db, order, now);
}

/** Saves an order the owner adds by hand, in the same way. Nothing for anybody else: only the owner may. */
export async function saveManualOrder(db: Db, order: Omit<NewOrder, "priceInr">, { by, ...added }: AddedByHand, now = new Date()): Promise<string | undefined> {
  // The price of the website was not shown to this customer, so it is not kept as if it had been.
  return by.role === "owner" ? save(db, { ...order, priceInr: null }, now, { by, ...added }) : undefined;
}

async function save(db: Db, order: NewOrder, now: Date, added?: AddedByHand): Promise<string> {
  const id = randomUUID();
  const orderCode = newOrderCode();
  const files = order.photos.map((photo) => ({ key: `orders/${id}/${randomUUID()}.webp`, contentType: photo.contentType, data: photo.data }));

  await db.batch([
    db.insert(orders).values({
      id,
      orderCode,
      productId: order.productId,
      productName: order.productName,
      variantId: order.variantId ?? null,
      variantName: order.variantName ?? null,
      priceInr: order.priceInr,
      quantity: order.quantity,
      answers: order.answers,
      customization: order.notes,
      neededBy: order.neededBy ?? null,
      customerName: order.name,
      phone: order.phone,
      email: order.email ?? null,
      addressLine1: order.addressLine1,
      addressLine2: order.addressLine2,
      city: order.city,
      state: order.state,
      pincode: order.pincode,
      locale: order.locale,
      ...(added ? { source: "manual", channel: added.channel, consentNote: added.consentNote, agreedPriceInr: added.agreedPriceInr } : { consentAt: now }),
      createdAt: now,
      updatedAt: now,
    }),
    db.insert(orderEvents).values({ orderId: id, type: "status", toStatus: "new", staffId: added?.by.id, createdAt: now }),
    // A moment later than the order itself, so that the history reads in this order.
    ...(added?.agreedPriceInr ? [db.insert(orderEvents).values({ orderId: id, type: "data", details: { kind: "price", from: null, to: added.agreedPriceInr }, staffId: added.by.id, createdAt: new Date(now.getTime() + 1) })] : []),
    ...files.map((file) => storeFile(db, file)),
    // A moment apart as well: they are shown in the order in which they were chosen.
    ...files.map((file, index) => db.insert(orderPhotos).values({ orderId: id, storageKey: file.key, contentType: file.contentType, bytes: file.data.length, createdAt: new Date(now.getTime() + index) })),
  ]);
  return orderCode;
}

export type OrderReceipt = {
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
  name: string;
  phone: string;
  addressLines: string[];
  photoCount: number;
  createdAt: Date;
  /** False once the order is more than a day old: the receipt then shows no personal details. */
  detailsShown: boolean;
};

/** How long a receipt shows the customer's own details. */
const receiptDetailsFor = 24 * 60 * 60 * 1000;

/**
 * The saved order behind a receipt page, or nothing when the ID is unknown. An
 * order added by hand has no receipt: nobody was given its address, and what
 * the studio wrote about it is not for a page that anyone with the link can open.
 */
export async function getOrderReceipt(db: Db, orderCode: string, now = new Date()): Promise<OrderReceipt | undefined> {
  if (!isOrderCode(orderCode)) return undefined;
  const [order] = await db.select().from(orders).where(eq(orders.orderCode, orderCode)).limit(1);
  if (!order || order.source === "manual") return undefined;
  const [photos] = await db.select({ total: count() }).from(orderPhotos).where(eq(orderPhotos.orderId, order.id));
  return {
    orderCode: order.orderCode,
    status: order.status,
    productId: order.productId,
    productName: order.productName,
    variantName: order.variantName,
    priceInr: order.priceInr,
    quantity: order.quantity,
    answers: order.answers,
    notes: order.customization,
    neededBy: order.neededBy,
    name: order.customerName,
    phone: order.phone,
    addressLines: [order.addressLine1, order.addressLine2, `${order.city}, ${order.state} ${order.pincode}`],
    photoCount: photos?.total ?? 0,
    createdAt: order.createdAt,
    detailsShown: now.getTime() - order.createdAt.getTime() <= receiptDetailsFor,
  };
}
