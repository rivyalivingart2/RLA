import { randomUUID } from "node:crypto";
import { count, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { orderEvents, orderPhotos, orders, type OrderAnswer, type OrderStatus } from "@/db/schema";
import type { PreparedImage } from "@/features/media/images";
import type { Locale } from "@/i18n/config";
import { storeFile } from "@/lib/storage";
import { isOrderCode, newOrderCode } from "./code";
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

/**
 * Saves an order, its reference photos and its first history line together:
 * either all of it is saved or none of it. Returns the new order ID.
 */
export async function saveOrder(db: Db, order: NewOrder, now = new Date()): Promise<string> {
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
      consentAt: now,
      locale: order.locale,
    }),
    db.insert(orderEvents).values({ orderId: id, type: "status", toStatus: "new" }),
    ...files.map((file) => storeFile(db, file)),
    ...files.map((file) => db.insert(orderPhotos).values({ orderId: id, storageKey: file.key, contentType: file.contentType, bytes: file.data.length })),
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

/** The saved order behind a receipt page, or nothing when the ID is unknown. */
export async function getOrderReceipt(db: Db, orderCode: string, now = new Date()): Promise<OrderReceipt | undefined> {
  if (!isOrderCode(orderCode)) return undefined;
  const [order] = await db.select().from(orders).where(eq(orders.orderCode, orderCode)).limit(1);
  if (!order) return undefined;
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
