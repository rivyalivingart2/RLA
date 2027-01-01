/**
 * The three collections and the shop categories inside them.
 *
 * Everyone signed in may read them; only the owner changes them. Nothing is
 * ever deleted here, and there is no adding of collections: hiding is how a
 * category or a collection leaves the public site, together with its products.
 */
import { and, asc, count, eq, gte, lte, sql } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import type { Db } from "@/db/client";
import { categories, collections, products, type LocalizedText } from "@/db/schema";
import type { Staff } from "@/features/staff/store";
import { isUuid } from "./doc";
import { slugify } from "./types";

export type TaxonomyCategory = { id: string; slug: string; name: LocalizedText; visible: boolean; sortOrder: number; /** Products of every status. */ productCount: number };
export type TaxonomyCollection = { id: string; slug: string; name: LocalizedText; description: LocalizedText | null; visible: boolean; sortOrder: number; categories: TaxonomyCategory[] };

/** What the owner can change of a collection, and of a category. */
export type CollectionEntry = { name: LocalizedText; description: LocalizedText | null; visible: boolean };
export type CategoryEntry = { name: LocalizedText; collectionId: string; visible: boolean };

/** `unknown`: the collection or category does not exist, or the list given does not match what is there. */
export type TaxonomyChange = "done" | "forbidden" | "unknown";
/** `changed`: someone else changed it since the page was opened, so nothing was written. */
export type TaxonomySave = TaxonomyChange | "changed";

/** What keeps the products of a category off the website, whatever their own status: the category itself, or its collection. Nothing while both are shown. */
export function hiddenPlace(taxonomy: TaxonomyCollection[], categoryId: string): "category" | "collection" | undefined {
  const collection = taxonomy.find((item) => item.categories.some((category) => category.id === categoryId));
  if (collection?.categories.some((category) => category.id === categoryId && !category.visible)) return "category";
  return collection && !collection.visible ? "collection" : undefined;
}

/** Every collection in order, each with its categories in order. */
export async function listTaxonomy(db: Db, staff: Staff): Promise<TaxonomyCollection[]> {
  void staff;
  const [collectionRows, categoryRows, counts] = await db.batch([
    db.select().from(collections).orderBy(asc(collections.sortOrder), asc(collections.slug)),
    db.select().from(categories).orderBy(asc(categories.sortOrder), asc(categories.slug)),
    db.select({ categoryId: products.categoryId, total: count() }).from(products).groupBy(products.categoryId),
  ]);
  const productCount = new Map(counts.map((row) => [row.categoryId, row.total]));
  return collectionRows.map((collection) => ({
    id: collection.id,
    slug: collection.slug,
    name: collection.name,
    description: collection.description,
    visible: collection.visible,
    sortOrder: collection.sortOrder,
    categories: categoryRows
      .filter((category) => category.collectionId === collection.id)
      .map((category) => ({ id: category.id, slug: category.slug, name: category.name, visible: category.visible, sortOrder: category.sortOrder, productCount: productCount.get(category.id) ?? 0 })),
  }));
}

/* -------------------------------------------------------------------------- */
/* Names, descriptions and hiding.                                             */
/* -------------------------------------------------------------------------- */

/** True for a text column that still holds exactly this text. */
const stillHolds = (column: PgColumn, text: LocalizedText | null) => sql`${column} is not distinct from ${text && JSON.stringify(text)}::jsonb`;

/**
 * Renames, describes, hides or shows a collection. Its address never changes.
 * `before` is what the page showed when the owner began: if the collection
 * says something else by now, nothing is written.
 */
export async function saveCollection(db: Db, staff: Staff, id: string, before: CollectionEntry, input: CollectionEntry, now = new Date()): Promise<TaxonomySave> {
  if (staff.role !== "owner") return "forbidden";
  if (!isUuid(id)) return "unknown";
  const [saved] = await db
    .update(collections)
    .set({ name: input.name, description: input.description, visible: input.visible, updatedAt: now })
    .where(and(eq(collections.id, id), stillHolds(collections.name, before.name), stillHolds(collections.description, before.description), eq(collections.visible, before.visible)))
    .returning({ id: collections.id });
  if (saved) return "done";
  const [exists] = await db.select({ id: collections.id }).from(collections).where(eq(collections.id, id)).limit(1);
  return exists ? "changed" : "unknown";
}

/**
 * Renames, hides or shows a category, or moves it to another collection,
 * where it goes to the end. Its address never changes. `before` is what the
 * page showed when the owner began, as in `saveCollection`.
 */
export async function saveCategory(db: Db, staff: Staff, id: string, before: CategoryEntry, input: CategoryEntry, now = new Date()): Promise<TaxonomySave> {
  if (staff.role !== "owner") return "forbidden";
  if (!isUuid(id) || !isUuid(before.collectionId) || !isUuid(input.collectionId)) return "unknown";
  const [[category], [collection], [end]] = await db.batch([
    db.select({ id: categories.id }).from(categories).where(eq(categories.id, id)).limit(1),
    db.select({ id: collections.id }).from(collections).where(eq(collections.id, input.collectionId)).limit(1),
    endOf(db, input.collectionId),
  ]);
  if (!category || !collection) return "unknown";
  const moves = input.collectionId !== before.collectionId;
  const save = db
    .update(categories)
    .set({ name: input.name, collectionId: input.collectionId, visible: input.visible, updatedAt: now, ...(moves ? { sortOrder: end.place } : {}) })
    .where(and(eq(categories.id, id), stillHolds(categories.name, before.name), eq(categories.collectionId, before.collectionId), eq(categories.visible, before.visible)))
    .returning({ id: categories.id });
  const saved = moves ? (await db.batch([makeRoom(db, end.place), save]))[1] : await save;
  return saved.length > 0 ? "done" : "changed";
}

/* -------------------------------------------------------------------------- */
/* Order, and new categories.                                                  */
/* -------------------------------------------------------------------------- */

/*
 * The shop also lists categories without their collections, in its filters
 * and on the home page. So a category's number counts through the whole shop,
 * and what follows keeps the numbers in the order this screen shows:
 * collection after collection, each with its categories.
 */

/** The number a category gets at the end of a collection: after all of that collection and of those before it. */
const endOf = (db: Db, collectionId: string) =>
  db
    .select({ place: sql<number>`coalesce(max(${categories.sortOrder}) + 1, 0)`.mapWith(Number) })
    .from(categories)
    .innerJoin(collections, eq(categories.collectionId, collections.id))
    .where(lte(collections.sortOrder, sql`(select ${collections.sortOrder} from ${collections} where ${collections.id} = ${collectionId})`));

/** Moves every category from this number on one further, so that a category can be put there. */
const makeRoom = (db: Db, place: number) => db.update(categories).set({ sortOrder: sql`${categories.sortOrder} + 1` }).where(gte(categories.sortOrder, place));

/**
 * Adds a category at the end of a collection. Its address is made from the
 * English name and never changes afterwards. `taken`: another category
 * already has that address. `unknown`: no such collection, or the name has
 * no letter or number to make an address from.
 */
export async function addCategory(db: Db, staff: Staff, input: { name: LocalizedText; collectionId: string }): Promise<{ ok: true; id: string } | { ok: false; reason: "forbidden" | "unknown" | "taken" }> {
  if (staff.role !== "owner") return { ok: false, reason: "forbidden" };
  const slug = slugify(input.name.en);
  if (!slug || !isUuid(input.collectionId)) return { ok: false, reason: "unknown" };
  const [[collection], [taken], [end]] = await db.batch([
    db.select({ id: collections.id }).from(collections).where(eq(collections.id, input.collectionId)).limit(1),
    db.select({ id: categories.id }).from(categories).where(eq(categories.slug, slug)).limit(1),
    endOf(db, input.collectionId),
  ]);
  if (!collection) return { ok: false, reason: "unknown" };
  if (taken) return { ok: false, reason: "taken" };
  const [, [added]] = await db.batch([
    makeRoom(db, end.place),
    db
      .insert(categories)
      .values({ collectionId: input.collectionId, slug, name: input.name, sortOrder: end.place })
      .onConflictDoNothing({ target: categories.slug })
      .returning({ id: categories.id }),
  ]);
  return added ? { ok: true, id: added.id } : { ok: false, reason: "taken" };
}

/** True when `ordered` names exactly the things in `current`, each once. */
const sameSet = (ordered: string[], current: string[]) => ordered.length === current.length && new Set(ordered).size === ordered.length && ordered.every((id) => current.includes(id));

/** The collections and the categories as this screen lists them now. */
async function currentOrder(db: Db) {
  const [collectionRows, categoryRows] = await db.batch([
    db.select({ id: collections.id }).from(collections).orderBy(asc(collections.sortOrder), asc(collections.slug)),
    db.select({ id: categories.id, collectionId: categories.collectionId }).from(categories).orderBy(asc(categories.sortOrder), asc(categories.slug)),
  ]);
  return { collectionIds: collectionRows.map((row) => row.id), categoriesOf: (collectionId: string) => categoryRows.filter((row) => row.collectionId === collectionId).map((row) => row.id) };
}

/** Gives categories their numbers, in the order of the list. */
const numberCategories = (db: Db, ids: string[], now: Date) => ids.map((id, index) => db.update(categories).set({ sortOrder: index, updatedAt: now }).where(eq(categories.id, id)));

/** Puts a collection's categories in the order given. The list must name every category of the collection. */
export async function reorderCategories(db: Db, staff: Staff, collectionId: string, orderedIds: string[], now = new Date()): Promise<TaxonomyChange> {
  if (staff.role !== "owner") return "forbidden";
  if (!isUuid(collectionId)) return "unknown";
  const { collectionIds, categoriesOf } = await currentOrder(db);
  if (!sameSet(orderedIds, categoriesOf(collectionId))) return "unknown";
  const [first, ...rest] = numberCategories(db, collectionIds.flatMap((id) => (id === collectionId ? orderedIds : categoriesOf(id))), now);
  if (first) await db.batch([first, ...rest]);
  return "done";
}

/** Puts the collections in the order given, their categories with them. The list must name every collection. */
export async function reorderCollections(db: Db, staff: Staff, orderedIds: string[], now = new Date()): Promise<TaxonomyChange> {
  if (staff.role !== "owner") return "forbidden";
  const { collectionIds, categoriesOf } = await currentOrder(db);
  if (!sameSet(orderedIds, collectionIds)) return "unknown";
  const [first, ...rest] = orderedIds.map((id, index) => db.update(collections).set({ sortOrder: index, updatedAt: now }).where(eq(collections.id, id)));
  if (first) await db.batch([first, ...rest, ...numberCategories(db, orderedIds.flatMap(categoriesOf), now)]);
  return "done";
}
