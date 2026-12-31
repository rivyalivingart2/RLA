import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { getDb } from "@/db/client";
import type { Locale } from "@/i18n/config";
import snapshot from "../../../db/seed/catalogue.json";
import { loadCatalogue } from "./catalogue";
import { catalogueFromSeed, localizeProduct, type CatalogueProduct, type Product } from "./types";

/**
 * Every published product, in catalogue order, with text in all languages.
 *
 * Reads this site's own database when DATABASE_URL is set. Without it (for
 * example on a computer with no .env.local) it shows the starting catalogue
 * in db/seed/catalogue.json.
 */
async function getCatalogue(): Promise<CatalogueProduct[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("catalogue");

  if (!process.env.DATABASE_URL) {
    console.warn("DATABASE_URL is not set: showing the starting catalogue from db/seed.");
    return catalogueFromSeed(snapshot);
  }
  return loadCatalogue(getDb());
}

/** Every published product in one language. */
export async function getProducts(locale: Locale): Promise<Product[]> {
  return (await getCatalogue()).map((product) => localizeProduct(product, locale));
}

export async function getProductBySlug(slug: string, locale: Locale): Promise<Product | undefined> {
  const product = (await getCatalogue()).find((item) => item.slug === slug);
  return product ? localizeProduct(product, locale) : undefined;
}

/** One published product with its text in every language, for saving an order against it. */
export async function getCatalogueProduct(slug: string): Promise<CatalogueProduct | undefined> {
  return (await getCatalogue()).find((item) => item.slug === slug);
}

/** The addresses of all products, for the sitemap and for building the pages ahead of time. */
export async function getProductSlugs(): Promise<string[]> {
  return (await getCatalogue()).map((product) => product.slug);
}
