/**
 * Builds the WhatsApp message for a saved order.
 *
 * Uses a normal wa.me chat link, which is free. The order is already in the
 * database when this runs; the link opens WhatsApp on the customer's phone
 * with the message typed in, and they press Send.
 *
 * No imports, so this file can be unit-tested on its own.
 */

export type OrderSummary = {
  orderCode: string;
  productName: string;
  /** The size or option ordered, for a product that has them. */
  variantName?: string;
  /** Whole rupees. Leave out when the price is still to be quoted. */
  priceInr?: number;
  /** How many, when more than one. */
  quantity?: number;
  /** The product's own questions and the customer's answers. */
  answers?: { question: string; answer: string }[];
  customization?: string;
  /** YYYY-MM-DD */
  neededBy?: string;
  customerName: string;
  phone: string;
  addressLines: string[];
  photoCount: number;
  /** Link to this order in Studio, where the photos can be seen. */
  studioUrl?: string;
};

const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

const longDate = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

export function buildOrderMessage(order: OrderSummary): string {
  const lines = [
    `*New order ${order.orderCode}*`,
    "",
    `Product: ${order.productName}`,
    ...(order.variantName ? [`Size or option: ${order.variantName}`] : []),
    `Price: ${order.priceInr === undefined ? "To be confirmed" : inr.format(order.priceInr)}`,
    ...(order.quantity && order.quantity > 1 ? [`Quantity: ${order.quantity}`] : []),
    ...(order.answers ?? []).map(({ question, answer }) => `${question}: ${answer}`),
    `Customization: ${order.customization?.trim() || "None"}`,
    `Needed by: ${order.neededBy ? longDate.format(new Date(`${order.neededBy}T00:00:00Z`)) : "No date given"}`,
    "",
    `Name: ${order.customerName}`,
    `Phone: ${order.phone}`,
    `Address: ${order.addressLines.filter(Boolean).join(", ")}`,
    "",
    `Photos attached to the order: ${order.photoCount}`,
  ];
  if (order.studioUrl) lines.push(`Open in Studio: ${order.studioUrl}`);
  return lines.join("\n");
}

/**
 * A short form of the message for a very long order. Some phones cut a long
 * chat link, so the link then carries only what identifies the order; the
 * full text is saved in Studio and can be copied from the receipt.
 */
export function buildShortOrderMessage(order: OrderSummary): string {
  const lines = [`*New order ${order.orderCode}*`, "", `Product: ${order.productName}`, `Name: ${order.customerName}`, `Phone: ${order.phone}`, "", "The full details are saved with the order."];
  if (order.studioUrl) lines.push(`Open in Studio: ${order.studioUrl}`);
  return lines.join("\n");
}

/** The longest message put straight into a chat link. */
export const longestLinkedMessage = 1500;

/** `number` is the shop's WhatsApp number with country code; anything that is not a digit is dropped. */
export function buildWhatsAppUrl(number: string, message: string): string {
  const digits = number.replace(/\D/g, "");
  if (digits.length < 10) throw new Error("WHATSAPP_NUMBER must include the country code");
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}
