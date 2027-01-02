import { and, eq, ne, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { blogPosts, homeSections } from "@/db/schema";
import { getHomeRecords, placeHomeSections } from "@/features/content/records";
import { sameMembers } from "@/features/editing/store";
import type { Staff } from "@/features/staff/store";
import type { Locale } from "@/i18n/config";
import { arrivalRules, loadLiveSections, loadNewArrivals } from "./load";
import { arrangedSections, homeSectionDefs, sectionFromDoc, type HomeSection, type HomeSectionKey } from "./sections";

/*
 * The order of the home page's sections and whether each is shown. The owner
 * changes those, and they show at once. The words and pictures of a section
 * go through a draft like every written record: src/features/content/records.ts,
 * with the kind `home` and the section's key as its id.
 */

/** One line of the list of sections, in the order of the page. */
export type StudioHomeSection = {
  key: HomeSectionKey;
  name: string;
  about: string;
  visible: boolean;
  /** The opening can be neither hidden nor moved: it is always first. */
  canHide: boolean;
  canMove: boolean;
  /** True when edits are saved that visitors do not see yet. */
  hasDraft: boolean;
  /** Who saved those edits. */
  draftBy?: string;
  /** Null while nobody has changed it. */
  updatedAt: Date | null;
  /** Why visitors do not see it yet although it is shown, when that is so. */
  waitsFor?: string;
};

/** Every section of the home page in its order. Every signed-in staff member may see the list. */
export async function listHomeSections(db: Db, staff: Staff): Promise<StudioHomeSection[]> {
  void staff;
  const [rows, arrivals, articles, live] = await Promise.all([
    db
      .select({
        key: homeSections.key,
        visible: homeSections.visible,
        sortOrder: homeSections.sortOrder,
        updatedAt: homeSections.updatedAt,
        version: homeSections.version,
        hasDraft: sql<boolean>`${homeSections.draft} is not null`,
        draftBy: sql<string | null>`${homeSections.draft}->'savedBy'->>'name'`,
      })
      .from(homeSections),
    loadNewArrivals(db),
    db.$count(blogPosts, eq(blogPosts.status, "published")),
    loadLiveSections(db),
  ]);
  const waitsFor: Partial<Record<HomeSectionKey, string>> = {
    ...(arrivals.length < arrivalRules.fewest ? { arrivals: `Visitors see it once ${arrivalRules.fewest} products were published in the last ${arrivalRules.days} days. Now there ${arrivals.length === 1 ? "is 1" : "are none"}.` } : {}),
    ...(articles === 0 ? { journal: "Visitors see it once an article is published." } : {}),
    ...(live.creations ? {} : { creations: "Visitors see it once a creation is published." }),
    ...(live.testimonials ? {} : { testimonials: "Visitors see it once a testimonial is published." }),
    ...(live.instagram ? {} : { instagram: "Visitors see it once a post is shown under Instagram." }),
  };
  return arrangedSections(rows).map(({ key, visible }) => {
    const { name, about, canHide, canMove } = homeSectionDefs[key];
    const row = rows.find((candidate) => candidate.key === key);
    return {
      key,
      name,
      about,
      visible,
      canHide,
      canMove,
      hasDraft: row?.hasDraft ?? false,
      ...(row?.draftBy ? { draftBy: row.draftBy } : {}),
      updatedAt: row && row.version > 1 ? row.updatedAt : null,
      ...(visible && waitsFor[key] ? { waitsFor: waitsFor[key] } : {}),
    };
  });
}

/**
 * Whether the owner shows this section of the home page. For the screens of
 * what stands in it, which must not promise that visitors see it there while
 * the whole section is hidden. Every signed-in staff member may know.
 */
export async function isHomeSectionShown(db: Db, staff: Staff, key: HomeSectionKey): Promise<boolean> {
  void staff;
  const [row] = await db.select({ visible: homeSections.visible }).from(homeSections).where(eq(homeSections.key, key)).limit(1);
  return !homeSectionDefs[key].canHide || (row?.visible ?? true);
}

/**
 * The whole home page for its preview: every section in its order, also the
 * hidden ones, each as its saved draft reads, or as it is published when it
 * has none. Every signed-in staff member may see it.
 */
export async function previewHomeSections(db: Db, staff: Staff, locale: Locale): Promise<(HomeSection & { visible: boolean; hasDraft: boolean })[]> {
  const [records, places] = await Promise.all([getHomeRecords(db, staff), db.select({ key: homeSections.key, visible: homeSections.visible, sortOrder: homeSections.sortOrder }).from(homeSections)]);
  return arrangedSections(places).flatMap(({ key, visible }) => {
    const record = records.find((candidate) => candidate.id === key);
    return record ? [{ ...sectionFromDoc(key, record.draft?.doc ?? record.published, record.pictures, locale), visible, hasDraft: record.draft !== undefined }] : [];
  });
}

/**
 * Puts the sections in a new order, which visitors see at once. Only the
 * owner may. `order` holds the key of every section that can be moved, first
 * to last; the opening may be in it and stays first. `unknown`: the list is
 * not the one the page has now.
 */
export async function arrangeHome(db: Db, staff: Staff, order: string[]): Promise<"done" | "forbidden" | "unknown"> {
  if (staff.role !== "owner") return "forbidden";
  const isMoved = (key: HomeSectionKey) => homeSectionDefs[key].canMove;
  const now = arrangedSections(await db.select({ key: homeSections.key, visible: homeSections.visible, sortOrder: homeSections.sortOrder }).from(homeSections)).map(({ key }) => key);
  const wanted = order.filter((key) => key !== "hero");
  if (!sameMembers(wanted, now.filter(isMoved))) return "unknown";
  const next = now.map((key) => (isMoved(key) ? wanted.shift()! : key));
  // In one statement, so two people arranging at once never leave a mix of both. The order is not part of a section's document, so its `version` stays.
  await db
    .insert(homeSections)
    .values(next.map((key, index) => ({ key, sortOrder: index * 10 })))
    .onConflictDoUpdate({ target: homeSections.key, set: { sortOrder: sql`excluded.sort_order` } });
  return "done";
}

/**
 * Shows a section to visitors or hides it, at once. Only the owner may. Like
 * hiding any record it counts as one save. `same`: it was so already.
 * `fixed`: the opening cannot be hidden.
 */
export async function showHomeSection(db: Db, staff: Staff, key: HomeSectionKey, visible: boolean, now = new Date()): Promise<"done" | "same" | "forbidden" | "fixed"> {
  if (staff.role !== "owner") return "forbidden";
  if (!homeSectionDefs[key].canHide) return "fixed";
  const [, changed] = await db.batch([
    placeHomeSections(db),
    db
      .update(homeSections)
      .set({ visible, version: sql`${homeSections.version} + 1`, updatedAt: now })
      .where(and(eq(homeSections.key, key), ne(homeSections.visible, visible)))
      .returning({ key: homeSections.key }),
  ]);
  return changed.length > 0 ? "done" : "same";
}
