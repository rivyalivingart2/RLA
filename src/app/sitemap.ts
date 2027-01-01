import type { MetadataRoute } from "next";
import { getFaqs, getPages, getPostList } from "@/features/content/queries";
import { getCollectionSlugs, getProductSlugs } from "@/features/products/queries";
import { localePath, locales } from "@/i18n/config";
import { siteConfig } from "@/lib/site-config";

/** Public pages and every published product, in each language. Empty until the site is opened to search engines. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (!siteConfig.indexable) return [];
  // Only published content is listed: by launch, drafts are no longer visible, so these lists hold none.
  const pages = [
    "/",
    "/shop",
    "/contact",
    // Only the collections that have something to show: the page of a hidden collection does not open.
    ...(await getCollectionSlugs()).map((slug) => `/shop/collection/${slug}`),
    ...(await getPages()).map((page) => (page.kind === "policy" ? `/policies/${page.slug}` : `/${page.slug}`)),
  ];
  const faqs = (await getFaqs()).map((faq) => `/faq/${faq.slug}`);
  const posts = (await getPostList()).map((post) => `/journal/${post.slug}`);
  if (faqs.length > 0) pages.push("/faq", ...faqs);
  if (posts.length > 0) pages.push("/journal", ...posts);
  const products = (await getProductSlugs()).map((slug) => `/shop/${slug}`);
  return locales.flatMap((locale) =>
    [...pages, ...products].map((path) => ({ url: `${siteConfig.url}${localePath(locale, path)}` })),
  );
}
