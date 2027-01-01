import { and, asc, desc, eq, inArray, like, sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { categories, collections, creationImages, creations, media, products, redirects } from "@/db/schema";
import type { MovedAddress } from "@/features/products/catalogue";
import { creationPicture, type Creation, type CreationPictures, type ListedCreation, type MadeFrom } from "./types";

type Database = PgDatabase<PgQueryResultHKT, Record<string, unknown>>;

/*
 * Reads the published creations from the database. Only those: a draft, and
 * one that is hidden, may lack the customer's permission, so they are not
 * read at all, whether the site is private or not. Works with any Postgres
 * driver. Every query names its columns: see src/features/content/load.ts.
 *
 * A published creation never holds a design visualization (`publishRecord`
 * and `updateMedia` see to it). Should the database say otherwise, such a
 * picture is left out here as well.
 */

/** The library's pictures and films with these ids, for a creation that shows them. One that is not in the library any more, or that cannot be shown, is left out. */
export async function loadCreationPictures(db: Database, ids: string[]): Promise<CreationPictures> {
  if (ids.length === 0) return {};
  const rows = await db.select().from(media).where(inArray(media.id, [...new Set(ids)]));
  return Object.fromEntries(
    rows.flatMap((row) => {
      const picture = creationPicture(row);
      return picture ? [[row.id, picture]] : [];
    }),
  );
}

/**
 * The order of the website: what the owner has not moved yet stands first,
 * the newest piece on top, then what was moved, as it was arranged. A piece
 * is as new as the day it was finished, or else the day it was published.
 */
export const creationOrder = [
  asc(creations.sortOrder),
  sql`coalesce(${creations.completedOn}, (${creations.publishedAt} at time zone 'Asia/Kolkata')::date) desc nulls first`,
  sql`${creations.publishedAt} desc nulls first`,
  desc(creations.createdAt),
  asc(creations.id),
];

/** The published creations in the order of the website, each with its first picture and without its story. */
export async function loadCreationList(db: Database): Promise<ListedCreation[]> {
  const first = sql`(select shown.id from ${creationImages} as shown inner join ${media} as item on item.id = shown.media_id where shown.creation_id = ${creations.id} and not item.visualization order by shown.sort_order, shown.id limit 1)`;
  const rows = await db
    .select({ slug: creations.slug, title: creations.title, completedOn: creations.completedOn, featured: creations.featured, media })
    .from(creations)
    .innerJoin(creationImages, eq(creationImages.id, first))
    .innerJoin(media, eq(media.id, creationImages.mediaId))
    .where(eq(creations.status, "published"))
    .orderBy(...creationOrder);
  return rows.flatMap(({ media: row, completedOn, ...creation }) => {
    const item = creationPicture(row);
    return item?.picture ? [{ ...creation, ...(completedOn ? { completedOn } : {}), cover: { ...item, picture: item.picture } }] : [];
  });
}

/** One published creation with its story, its pictures and the design it was made from, or nothing when there is none at this address. */
export async function loadCreation(db: Database, slug: string): Promise<Creation | undefined> {
  const columns = { slug: creations.slug, title: creations.title, story: creations.story, completedOn: creations.completedOn, productId: creations.productId, publishedAt: creations.publishedAt };
  const isShown = and(eq(creations.slug, slug), eq(creations.status, "published"));
  const [[row], items] = await Promise.all([
    db.select(columns).from(creations).where(isShown).limit(1),
    db
      .select({ media })
      .from(creationImages)
      .innerJoin(creations, eq(creations.id, creationImages.creationId))
      .innerJoin(media, eq(media.id, creationImages.mediaId))
      .where(and(isShown, eq(media.visualization, false)))
      .orderBy(asc(creationImages.sortOrder), asc(creationImages.id)),
  ]);
  const pictures = items.flatMap((item) => creationPicture(item.media) ?? []);
  if (!row || pictures.length === 0) return undefined;
  const { productId, story, completedOn, publishedAt, ...creation } = row;
  const madeFrom = productId ? await loadMadeFrom(db, productId) : undefined;
  return {
    ...creation,
    ...(story?.en ? { story } : {}),
    pictures,
    ...(completedOn ? { completedOn } : {}),
    ...(madeFrom ? { madeFrom } : {}),
    ...(publishedAt ? { publishedAt: publishedAt.toISOString() } : {}),
  };
}

/** The product a creation links to, as long as the shop shows it: it, its category and its collection. */
export async function loadMadeFrom(db: Database, productId: string): Promise<MadeFrom | undefined> {
  const [product] = await db
    .select({ id: products.id, slug: products.slug, name: products.name })
    .from(products)
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .innerJoin(collections, eq(categories.collectionId, collections.id))
    .where(and(eq(products.id, productId), eq(products.status, "published"), eq(categories.visible, true), eq(collections.visible, true)))
    .limit(1);
  return product;
}

/** Where each address of a creation that is no longer used leads now, without the language part, as `loadMovedPosts` does for articles. */
export async function loadMovedCreations(db: Database): Promise<Record<string, MovedAddress>> {
  const rows = await db.select().from(redirects).where(like(redirects.fromPath, "/creations/%"));
  return Object.fromEntries(rows.map((row) => [row.fromPath, { to: row.toPath, permanent: row.permanent }]));
}
