import type { MetadataRoute } from "next";
import { getProductSlugs } from "@/features/products/queries";
import { localePath, locales } from "@/i18n/config";
import { siteConfig } from "@/lib/site-config";

/** Public pages and every published product, in each language. Empty until the site is opened to search engines. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (!siteConfig.indexable) return [];
  const pages = ["/", "/shop", "/contact"];
  const products = (await getProductSlugs()).map((slug) => `/shop/${slug}`);
  return locales.flatMap((locale) =>
    [...pages, ...products].map((path) => ({ url: `${siteConfig.url}${localePath(locale, path)}` })),
  );
}
