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
  /** Whole rupees. Leave out when the price is still to be quoted. */
  priceInr?: number;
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
    `Price: ${order.priceInr === undefined ? "To be confirmed" : inr.format(order.priceInr)}`,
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

/** `number` is the shop's WhatsApp number with country code; anything that is not a digit is dropped. */
export function buildWhatsAppUrl(number: string, message: string): string {
  const digits = number.replace(/\D/g, "");
  if (digits.length < 10) throw new Error("WHATSAPP_NUMBER must include the country code");
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}
