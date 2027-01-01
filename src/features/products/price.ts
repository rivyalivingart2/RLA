import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";

/** "₹4,500" in the page's language, or the "Price on request" text when no price is set. */
export function priceText(priceInr: number | undefined, locale: Locale, onRequest: string): string {
  if (!priceInr) return onRequest;
  return new Intl.NumberFormat(`${locale}-IN`, { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(priceInr);
}

/** What a product costs at least. `priceFrom` is true when that is the price of one of its sizes, and others may cost more. */
export type StartingPrice = { priceInr?: number; priceFrom: boolean };

/**
 * The price a product is listed and sorted by: its own when it has one, else
 * the lowest among the sizes and options on offer. Without either it has no
 * price yet. `variants` holds only those on offer, as the catalogue does.
 */
export function startingPrice({ priceInr, variants }: { priceInr?: number; variants: { priceInr?: number }[] }): StartingPrice {
  if (priceInr) return { priceInr, priceFrom: false };
  const prices = variants.flatMap((variant) => (variant.priceInr ? [variant.priceInr] : []));
  return prices.length > 0 ? { priceInr: Math.min(...prices), priceFrom: true } : { priceFrom: false };
}

/** A product's price line, the same on its page, on cards, in quick view and among saved pieces: "₹4,500", "From ₹2,000. Made to order." or "Price on request". */
export function priceLine({ priceInr, priceFrom }: StartingPrice, locale: Locale, t: Pick<Dictionary, "common" | "product">): string {
  const price = priceText(priceInr, locale, t.common.priceOnRequest);
  return priceInr && priceFrom ? t.product.priceFrom.replace("{price}", () => price) : price;
}

/** What one size or option costs: its own price, else the product's. Empty when neither is set. */
export const variantPrice = (variant: { priceInr?: number }, product: { priceInr?: number }): number | undefined => variant.priceInr ?? product.priceInr;
