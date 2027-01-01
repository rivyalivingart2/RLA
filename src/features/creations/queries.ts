import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { getDb } from "@/db/client";
import type { MovedAddress } from "@/features/products/catalogue";
import { slugPattern } from "@/features/products/doc";
import type { Locale } from "@/i18n/config";
import { creationLimits } from "./doc";
import { loadCreation, loadCreationList, loadMovedCreations } from "./load";
import { summaryIn, type Creation, type CreationSummary, type ListedCreation } from "./types";

/*
 * The creations a visitor may see: the published ones, and nothing else, also
 * while the site is private. Without a database there are none. Every change
 * in Studio clears the tag at once, so a copy may be kept for a day.
 */

async function readList(): Promise<ListedCreation[]> {
  "use cache";
  cacheLife("days");
  cacheTag("creations");
  return process.env.DATABASE_URL ? loadCreationList(getDb()) : [];
}

/** The published creations in the order of the website, without their stories. `homeCreations` (types.ts) picks those for the home page. */
export async function getCreations(locale: Locale): Promise<CreationSummary[]> {
  return (await readList()).map((creation) => summaryIn(creation, locale));
}

/** One published creation with its story and pictures, in every language. Only this one is read from the database. */
export async function getCreation(slug: string): Promise<Creation | undefined> {
  // What cannot be an address is no creation. The database is not asked, and a visitor's nonsense is not kept.
  return slug.length <= creationLimits.slug && slugPattern.test(slug) ? readCreation(slug) : undefined;
}

async function readCreation(slug: string): Promise<Creation | undefined> {
  "use cache";
  cacheLife("days");
  cacheTag("creations");
  // It names the product it was made from, and the link goes when that product is hidden.
  cacheTag("catalogue");
  return process.env.DATABASE_URL ? loadCreation(getDb(), slug) : undefined;
}

/** Every address of a creation that was changed in Studio, with the address it leads to now. */
async function getMovedCreations(): Promise<Record<string, MovedAddress>> {
  "use cache";
  cacheLife("days");
  cacheTag("creations");
  return process.env.DATABASE_URL ? loadMovedCreations(getDb()) : {};
}

/** Where an address that no longer opens leads now: "/creations/new-name", without the language part. Ask only after `getCreation` has found nothing there. */
export async function getMovedCreation(slug: string): Promise<MovedAddress | undefined> {
  const moved = (await getMovedCreations())[`/creations/${slug}`];
  // Never send a visitor round in a circle: the new address must be another one.
  return moved && moved.to !== `/creations/${slug}` ? moved : undefined;
}
