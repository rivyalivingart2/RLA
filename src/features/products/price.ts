import type { Locale } from "@/i18n/config";

/** "₹4,500" in the page's language, or the "Price on request" text when no price is set. */
export function priceText(priceInr: number | undefined, locale: Locale, onRequest: string): string {
  if (!priceInr) return onRequest;
  return new Intl.NumberFormat(`${locale}-IN`, { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(priceInr);
}
