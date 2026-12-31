import "server-only";
import type { ShopLabels } from "@/components/site/shop-browser";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { priceText } from "./price";
import { getProducts } from "./queries";
import { toSummary, type ProductSummary } from "./summary";

/** Everything the shop list, a collection page and the Saved page hand to the browser. */
export async function getShopData(locale: Locale, t: Dictionary) {
  const products: ProductSummary[] = (await getProducts(locale)).map(toSummary);
  // Only real prices are sent; a product without one shows the "Price on request" label.
  const prices = Object.fromEntries(
    products.filter((product) => product.priceInr).map((product) => [product.id, priceText(product.priceInr, locale, "")]),
  );
  const labels: ShopLabels = {
    ...t.shop,
    category: t.shop.category,
    save: t.common.save,
    unsave: t.common.unsave,
    quickView: t.common.quickView,
    seeDetails: t.common.seeDetails,
    close: t.common.close,
    priceOnRequest: t.common.priceOnRequest,
    visualization: t.common.visualization,
    material: t.product.material,
    dimensions: t.product.dimensions,
    reference: t.product.reference,
  };
  return { products, prices, labels };
}
