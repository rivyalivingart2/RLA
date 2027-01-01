import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { getDb } from "@/db/client";
import { getProducts } from "@/features/products/queries";
import type { Product } from "@/features/products/types";
import type { Locale } from "@/i18n/config";
import { arrivalRules, loadHomeSections, loadNewArrivals } from "./load";
import { arrangedSections, homeSectionDefs, savedSectionDoc, sectionFromDoc, type HomeSection } from "./sections";

/**
 * The sections of the home page in their order, with their words in one
 * language and the pictures the owner chose. Without a database, or with
 * nothing saved, they read as in the site's own texts.
 *
 * "New arrivals" and "From the journal" are in the list whenever they are not
 * hidden: the page leaves them out while `getNewArrivals` or `getLatestPosts`
 * (src/features/content/queries.ts) has nothing for them.
 */
export async function getHomeSections(locale: Locale): Promise<HomeSection[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("pages");

  if (process.env.DATABASE_URL) return loadHomeSections(getDb(), locale);
  return arrangedSections([])
    .filter(({ key }) => homeSectionDefs[key].ready)
    .map(({ key }) => sectionFromDoc(key, savedSectionDoc(key, {}), {}, locale));
}

/** The new arrivals, the one published last first, 8 at most. Empty while there are fewer than 2, and the section is then left out. */
export async function getNewArrivals(locale: Locale): Promise<Product[]> {
  const [ids, products] = [await getArrivalIds(), await getProducts(locale)];
  const arrivals = ids.flatMap((id) => products.find((product) => product.id === id) ?? []);
  return arrivals.length < arrivalRules.fewest ? [] : arrivals;
}

async function getArrivalIds(): Promise<string[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("catalogue");
  return process.env.DATABASE_URL ? loadNewArrivals(getDb()) : [];
}
