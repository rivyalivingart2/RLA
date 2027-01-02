import { and, asc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/db/client";
import { categories, collections, creationImages, creations, products, type ContentStatus } from "@/db/schema";
import { privacyLacks } from "@/features/content/privacy";
import { listColumns, type StudioRecord } from "@/features/content/records";
import { isUuid } from "@/features/products/doc";
import type { Staff } from "@/features/staff/store";
import { creationOrder, loadCreationPictures, loadMadeFrom } from "./load";
import type { Creation, CreationPicture } from "./types";

/*
 * What only the Studio screens of creations need. Drafts, publishing, hiding,
 * the order and deleting go through src/features/content/records.ts, with the
 * kind `creation`.
 */

/** One line of the list. What was never published is shown as its draft has it. */
export type StudioCreationRow = {
  id: string;
  /** What the actions are sent for a ticked row. */
  slug: string;
  title: string;
  status: ContentStatus;
  /** Counts every save. The list sends it back with what is ticked. */
  version: number;
  /** True when edits are saved that visitors do not see yet. */
  hasDraft: boolean;
  /** Who saved those edits. */
  draftBy?: string;
  publishedAt: Date | null;
  updatedAt: Date;
  /** The day it was finished (YYYY-MM-DD). */
  completedOn: string | null;
  featured: boolean;
  /** Its first picture. Left out while it has none. */
  cover?: CreationPicture;
};

/** The day in a waiting draft. Anything that is no day reads as none: one draft that cannot be read must not close the list, which is the way to hide the others. */
const dayOf = z.iso.date().nullable().catch(null);

/**
 * Every creation, those still being written among them. The published ones
 * stand in the order of the website, which is also the order that
 * `arrangeRecords` changes. Every signed-in staff member may see the list.
 */
export async function listCreations(db: Db, staff: Staff): Promise<StudioCreationRow[]> {
  void staff;
  const { columns, draftText } = listColumns("creation");
  const rows = await db
    .select({
      ...columns,
      title: sql<string>`${creations.title}->>'en'`,
      completedOn: creations.completedOn,
      featured: creations.featured,
      coverId: sql<string | null>`(select shown.media_id::text from ${creationImages} as shown where shown.creation_id = "creations"."id" order by shown.sort_order, shown.id limit 1)`,
      draftTitle: draftText("title"),
      draftCompletedOn: sql<string | null>`${creations.draft}->'doc'->>'completedOn'`,
      draftFeatured: sql<string | null>`${creations.draft}->'doc'->>'featured'`,
      draftCoverId: sql<string | null>`${creations.draft}->'doc'->'pictures'->>0`,
    })
    .from(creations)
    .orderBy(...creationOrder);
  const shown = rows.map(({ draftTitle, draftCompletedOn, draftFeatured, draftCoverId, draftBy, ...row }) => {
    const asDrafted = row.publishedAt === null && row.hasDraft ? { title: draftTitle ?? row.title, completedOn: dayOf.parse(draftCompletedOn), featured: draftFeatured === "true", coverId: draftCoverId } : {};
    return { ...row, ...asDrafted, ...(draftBy ? { draftBy } : {}) };
  });
  const library = await loadCreationPictures(db, shown.flatMap(({ coverId }) => (coverId && isUuid(coverId) ? [coverId] : [])));
  return shown.map(({ coverId, ...row }) => {
    const cover = library[coverId ?? ""];
    return { ...row, ...(cover ? { cover } : {}) };
  });
}

/** The privacy page while it does not say yet that a customer's words and photographs are shown with their permission, to remind the owner of `consentPrivacy` (consent.ts); null once it does. For creations and testimonials alike. It stops nothing. */
export const consentMissingInPrivacy = (db: Db, staff: Staff) => privacyLacks(db, staff, "permission");

/** A design a creation can be linked to. `onWebsite` is false for one visitors cannot open now: the link is then left out until they can. */
export type Design = { id: string; name: string; onWebsite: boolean };

/** Every product, by its reference, to choose from. Every signed-in staff member may see it. */
export async function listDesigns(db: Db, staff: Staff): Promise<Design[]> {
  void staff;
  return db
    .select({ id: products.id, name: sql<string>`${products.name}->>'en'`, onWebsite: sql<boolean>`(${and(eq(products.status, "published"), eq(categories.visible, true), eq(collections.visible, true))})` })
    .from(products)
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .innerJoin(collections, eq(categories.collectionId, collections.id))
    .orderBy(asc(products.id));
}

/**
 * A creation as its page would show it with the draft published, for the
 * preview. Pictures that cannot be published are in it as well, each with
 * `visualization` set; those that have left the library are not. Every
 * signed-in staff member may see it.
 */
export async function previewCreation(db: Db, staff: Staff, record: StudioRecord<"creation">): Promise<Creation> {
  void staff;
  const { slug, title, story, pictures, completedOn, productId } = record.draft?.doc ?? record.published;
  const madeFrom = productId ? await loadMadeFrom(db, productId) : undefined;
  return {
    slug,
    title,
    ...(story.en ? { story } : {}),
    pictures: pictures.flatMap((id) => record.pictures[id] ?? []),
    ...(completedOn ? { completedOn } : {}),
    ...(madeFrom ? { madeFrom } : {}),
    ...(record.publishedAt ? { publishedAt: record.publishedAt.toISOString() } : {}),
  };
}
