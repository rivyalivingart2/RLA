/**
 * The three collections and the shop categories inside them.
 *
 * Everyone signed in may read them; only the owner changes them. Nothing is
 * ever deleted here, and there is no adding of collections: hiding is how a
 * category or a collection leaves the public site, together with its products.
 */
import { and, asc, count, eq, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { categories, collections, products, type LocalizedText } from "@/db/schema";
import type { Staff } from "@/features/staff/store";
import { isUuid } from "./doc";
import { slugify } from "./types";

export type TaxonomyCategory = { id: string; slug: string; name: LocalizedText; visible: boolean; sortOrder: number; /** Products of every status. */ productCount: number };
export type TaxonomyCollection = { id: string; slug: string; name: LocalizedText; description: LocalizedText | null; visible: boolean; sortOrder: number; categories: TaxonomyCategory[] };

/** `unknown`: the collection or category does not exist, or the list given does not match what is there. */
export type TaxonomyChange = "done" | "forbidden" | "unknown";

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

/** Renames, describes, hides or shows a collection. Its address never changes. */
export async function saveCollection(db: Db, staff: Staff, id: string, input: { name: LocalizedText; description: LocalizedText | null; visible: boolean }, now = new Date()): Promise<TaxonomyChange> {
  if (staff.role !== "owner") return "forbidden";
  if (!isUuid(id)) return "unknown";
  const saved = await db
    .update(collections)
    .set({ name: input.name, description: input.description, visible: input.visible, updatedAt: now })
    .where(eq(collections.id, id))
    .returning({ id: collections.id });
  return saved.length > 0 ? "done" : "unknown";
}

const lastPlace = (db: Db, collectionId: string) => db.select({ sortOrder: sql<number | null>`max(${categories.sortOrder})` }).from(categories).where(eq(categories.collectionId, collectionId));

/**
 * Renames, hides or shows a category, or moves it to another collection,
 * where it goes to the end. Its address never changes.
 */
export async function saveCategory(db: Db, staff: Staff, id: string, input: { name: LocalizedText; collectionId: string; visible: boolean }, now = new Date()): Promise<TaxonomyChange> {
  if (staff.role !== "owner") return "forbidden";
  if (!isUuid(id) || !isUuid(input.collectionId)) return "unknown";
  const [[category], [collection], [last]] = await db.batch([
    db.select({ collectionId: categories.collectionId }).from(categories).where(eq(categories.id, id)).limit(1),
    db.select({ id: collections.id }).from(collections).where(eq(collections.id, input.collectionId)).limit(1),
    lastPlace(db, input.collectionId),
  ]);
  if (!category || !collection) return "unknown";
  const moved = category.collectionId !== input.collectionId;
  await db
    .update(categories)
    .set({ name: input.name, collectionId: input.collectionId, visible: input.visible, updatedAt: now, ...(moved ? { sortOrder: (last?.sortOrder ?? -1) + 1 } : {}) })
    .where(eq(categories.id, id));
  return "done";
}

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
  const [[collection], [last]] = await db.batch([
    db.select({ id: collections.id }).from(collections).where(eq(collections.id, input.collectionId)).limit(1),
    lastPlace(db, input.collectionId),
  ]);
  if (!collection) return { ok: false, reason: "unknown" };
  const [added] = await db
    .insert(categories)
    .values({ collectionId: input.collectionId, slug, name: input.name, sortOrder: (last?.sortOrder ?? -1) + 1 })
    .onConflictDoNothing({ target: categories.slug })
    .returning({ id: categories.id });
  return added ? { ok: true, id: added.id } : { ok: false, reason: "taken" };
}

/** True when `ordered` names exactly the things in `current`, each once. */
const sameSet = (ordered: string[], current: string[]) => ordered.length === current.length && new Set(ordered).size === ordered.length && ordered.every((id) => current.includes(id));

/** Puts a collection's categories in the order given. The list must name every category of the collection. */
export async function reorderCategories(db: Db, staff: Staff, collectionId: string, orderedIds: string[], now = new Date()): Promise<TaxonomyChange> {
  if (staff.role !== "owner") return "forbidden";
  if (!isUuid(collectionId)) return "unknown";
  const current = await db.select({ id: categories.id }).from(categories).where(eq(categories.collectionId, collectionId));
  if (!sameSet(orderedIds, current.map((row) => row.id))) return "unknown";
  const [first, ...rest] = orderedIds.map((id, index) => db.update(categories).set({ sortOrder: index, updatedAt: now }).where(and(eq(categories.id, id), eq(categories.collectionId, collectionId))));
  if (first) await db.batch([first, ...rest]);
  return "done";
}

/** Puts the collections in the order given. The list must name every collection. */
export async function reorderCollections(db: Db, staff: Staff, orderedIds: string[], now = new Date()): Promise<TaxonomyChange> {
  if (staff.role !== "owner") return "forbidden";
  const current = await db.select({ id: collections.id }).from(collections);
  if (!sameSet(orderedIds, current.map((row) => row.id))) return "unknown";
  const [first, ...rest] = orderedIds.map((id, index) => db.update(collections).set({ sortOrder: index, updatedAt: now }).where(eq(collections.id, id)));
  if (first) await db.batch([first, ...rest]);
  return "done";
}
