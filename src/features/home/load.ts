import { and, asc, desc, eq, sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { categories, collections, creationImages, creations, homeSections, instagramPosts, media, products, testimonials } from "@/db/schema";
import { loadPictures } from "@/features/content/load";
import type { Locale } from "@/i18n/config";
import { arrangedSections, homeSectionDefs, savedSectionDoc, sectionFromDoc, type HomeSection } from "./sections";

type Database = PgDatabase<PgQueryResultHKT, Record<string, unknown>>;

/** The sections a visitor sees, in the order of the page, as they are published. With an empty table they are the site's own. Works with any Postgres driver. */
export async function loadHomeSections(db: Database, locale: Locale): Promise<HomeSection[]> {
  // Not the drafts that wait in Studio: see src/features/content/load.ts.
  const rows = await db.select({ key: homeSections.key, content: homeSections.content, visible: homeSections.visible, sortOrder: homeSections.sortOrder }).from(homeSections);
  const contentOf = new Map(rows.map((row) => [row.key, row.content]));
  const shown = arrangedSections(rows)
    .filter(({ key, visible }) => visible && homeSectionDefs[key].ready)
    .map(({ key }) => ({ key, doc: savedSectionDoc(key, contentOf.get(key)) }));
  const pictures = await loadPictures(db, shown.flatMap(({ doc }) => Object.values(doc.pictures).flatMap((id) => id ?? [])));
  return shown.map(({ key, doc }) => sectionFromDoc(key, doc, pictures, locale));
}

/** Which of the three parts of the website that start empty have something to show. */
export type LiveSections = { creations: boolean; testimonials: boolean; instagram: boolean };

/** Asks in one small query, which reads no texts and no drafts, because the menu of every page needs the answer. */
export async function loadLiveSections(db: Database): Promise<LiveSections> {
  const withPicture = sql`select 1 from ${creations} inner join ${creationImages} on ${creationImages.creationId} = ${creations.id} inner join ${media} on ${media.id} = ${creationImages.mediaId} where ${creations.status} = 'published' and not ${media.visualization}`;
  const [row] = await db.select({
    creations: sql<boolean>`exists (${withPicture})`,
    testimonials: sql<boolean>`exists (select 1 from ${testimonials} where ${testimonials.status} = 'published')`,
    instagram: sql<boolean>`exists (select 1 from ${instagramPosts} where ${instagramPosts.visible})`,
  }).from(sql`(select 1) as one`);
  return row;
}

/** When a product counts as a new arrival, how many are shown, and how few are too few for a section of their own. */
export const arrivalRules = { days: 120, most: 8, fewest: 2 } as const;

/**
 * The references of the new arrivals, the one published last first: products
 * that visitors can see and that were first published in the last 120 days.
 *
 * The 120 products that came with the site are not new arrivals, although
 * they were all published on the day it was set up. They were loaded together
 * by the first `npm run build`: on the live database in five statements a
 * moment apart, on a new one all at once. So the first publishing date of all
 * is the moment the site was set up, and only what was published more than an
 * hour after it counts. Hidden products count for that first date too, and a
 * product keeps its date when it is hidden and shown again.
 */
export async function loadNewArrivals(db: Database, now = new Date()): Promise<string[]> {
  const setUp = sql`(select min(first.published_at) from ${products} as first)`;
  const rows = await db
    .select({ id: products.id })
    .from(products)
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .innerJoin(collections, eq(categories.collectionId, collections.id))
    .where(
      and(
        eq(products.status, "published"),
        eq(categories.visible, true),
        eq(collections.visible, true),
        sql`${products.publishedAt} > ${setUp} + interval '1 hour'`,
        sql`${products.publishedAt} > ${now.toISOString()}::timestamptz - make_interval(days => ${arrivalRules.days}::integer)`,
      ),
    )
    .orderBy(desc(products.publishedAt), asc(products.sortOrder), asc(products.id))
    .limit(arrivalRules.most);
  return rows.map((row) => row.id);
}
