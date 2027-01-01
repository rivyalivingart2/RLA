import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { getDb } from "@/db/client";
import type { LocalizedText } from "@/db/schema";
import type { Locale } from "@/i18n/config";
import { pick } from "@/i18n/localized";
import snapshot from "../../../db/seed/catalogue.json";
import { findProduct, loadCatalogue, loadCollectionDescriptions, loadMovedAddresses, type MovedAddress } from "./catalogue";
import { collectionsOf } from "./listing";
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

/**
 * One published product with its text in every language, for saving an order
 * or a review against it. Also found by an address it had before: a form may
 * have been open since then.
 */
export async function getCatalogueProduct(slug: string): Promise<CatalogueProduct | undefined> {
  return findProduct(await getCatalogue(), await getMovedAddresses(), slug);
}

/** The addresses of all products, for the sitemap and for building the pages ahead of time. */
export async function getProductSlugs(): Promise<string[]> {
  return (await getCatalogue()).map((product) => product.slug);
}

/** The addresses of the collections that have a product to show, for the sitemap. A hidden collection has none. */
export async function getCollectionSlugs(): Promise<string[]> {
  return collectionsOf(await getCatalogue()).map((collection) => collection.slug);
}

/** What the owner wrote in Studio about each collection, in every language. Empty without a database. */
async function getCollectionTexts(): Promise<Record<string, LocalizedText>> {
  "use cache";
  cacheLife("hours");
  cacheTag("catalogue");

  return process.env.DATABASE_URL ? loadCollectionDescriptions(getDb()) : {};
}

/**
 * The owner's description of each collection in one language, by the
 * collection's address. A collection without one is not in the list: the
 * pages then show the site's own short text for it.
 */
export async function getCollectionDescriptions(locale: Locale): Promise<Record<string, string>> {
  const texts = Object.entries(await getCollectionTexts()).map(([slug, text]) => [slug, pick(text, locale)]);
  return Object.fromEntries(texts.filter(([, text]) => text));
}

/** Every product address that was changed in Studio, with the address it leads to now. Empty without a database. */
async function getMovedAddresses(): Promise<Record<string, MovedAddress>> {
  "use cache";
  cacheLife("hours");
  cacheTag("catalogue");

  return process.env.DATABASE_URL ? loadMovedAddresses(getDb()) : {};
}

/**
 * Where a product address that no longer opens leads now, if the product was
 * given a new address in Studio: "/shop/new-name", without the language part.
 * Ask only after the catalogue has no product at that address.
 */
export async function getMovedProduct(slug: string): Promise<MovedAddress | undefined> {
  const moved = (await getMovedAddresses())[`/shop/${slug}`];
  // Never send a visitor round in a circle: the new address must be another one.
  return moved && moved.to !== `/shop/${slug}` ? moved : undefined;
}
