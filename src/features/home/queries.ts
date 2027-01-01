import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { getDb } from "@/db/client";
import { getProducts } from "@/features/products/queries";
import type { Product } from "@/features/products/types";
import type { Locale } from "@/i18n/config";
import { arrivalRules, loadHomeSections, loadLiveSections, loadNewArrivals, type LiveSections } from "./load";
import { arrangedSections, homeSectionDefs, savedSectionDoc, sectionFromDoc, type HomeSection } from "./sections";

/**
 * The sections of the home page in their order, with their words in one
 * language and the pictures the owner chose. Without a database, or with
 * nothing saved, they read as in the site's own texts.
 *
 * A section that waits for something to show (New arrivals, the journal, the
 * creations, the testimonials, Instagram) is in the list whenever it is not
 * hidden: the page leaves it out while its own query has nothing for it.
 */
export async function getHomeSections(locale: Locale): Promise<HomeSection[]> {
  "use cache";
  cacheLife("days");
  cacheTag("pages");

  if (process.env.DATABASE_URL) return loadHomeSections(getDb(), locale);
  return arrangedSections([])
    .filter(({ key }) => homeSectionDefs[key].ready)
    .map(({ key }) => sectionFromDoc(key, savedSectionDoc(key, {}), {}, locale));
}

/**
 * Whether there is a published creation, a published testimonial and an
 * Instagram post that is shown: for the menus, the footer and the sitemap,
 * which leave out what is empty. Without a database there is none of them.
 */
export async function getLiveSections(): Promise<LiveSections> {
  "use cache";
  cacheLife("days");
  cacheTag("creations");
  cacheTag("testimonials");
  cacheTag("instagram");
  return process.env.DATABASE_URL ? loadLiveSections(getDb()) : { creations: false, testimonials: false, instagram: false };
}

/** The new arrivals, the one published last first, 8 at most. Empty while there are fewer than 2, and the section is then left out. */
export async function getNewArrivals(locale: Locale): Promise<Product[]> {
  const [ids, products] = [await getArrivalIds(), await getProducts(locale)];
  const arrivals = ids.flatMap((id) => products.find((product) => product.id === id) ?? []);
  return arrivals.length < arrivalRules.fewest ? [] : arrivals;
}

async function getArrivalIds(): Promise<string[]> {
  "use cache";
  cacheLife("days");
  cacheTag("catalogue");
  return process.env.DATABASE_URL ? loadNewArrivals(getDb()) : [];
}
