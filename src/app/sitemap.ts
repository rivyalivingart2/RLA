import type { MetadataRoute } from "next";
import { getProducts } from "@/features/products/queries";
import { siteConfig } from "@/lib/site-config";

/** Public pages and every product page. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages = ["", "/products", "/gallery", "/about", "/contact"];
  const products = (await getProducts()).map((product) => `/products/${product.slug}`);
  return [...pages, ...products].map((path) => ({ url: `${siteConfig.url}${path}` }));
}
