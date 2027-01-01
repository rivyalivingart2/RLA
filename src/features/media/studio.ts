import { and, asc, count, desc, eq, ilike, isNotNull, isNull, not, or, sql, type SQL } from "drizzle-orm";
import type { Db } from "@/db/client";
import { activityLog, blogPosts, collections, creationImages, creations, homeSections, type LocalizedText, media, pages, productImages, products, revisions, staff as staffTable, testimonials } from "@/db/schema";
import { infoPages } from "@/features/content/info-pages";
import { lastChangeBy, readsAs } from "@/features/editing/store";
import { homeSectionDefs } from "@/features/home/sections";
import { logActivity, type Staff } from "@/features/staff/store";
import { isUuid } from "@/features/products/doc";
import { deleteFolder, libraryStorageCapBytes, storedBytes, wasStopped } from "@/lib/storage";
import { mediaSrc, mediaSrcSet, mediaVideoSrc } from "./address";
import type { MediaKind, MediaSeen } from "./rules";

/* -------------------------------------------------------------------------- */
/* What the screens are given.                                                 */
/* -------------------------------------------------------------------------- */

/** A picture of the library for the picture picker, or a film where those are asked for. `src` is null for one that has no picture to show. */
export type StudioMedia = Pick<MediaItem, "id" | "kind" | "src" | "srcSet" | "alt" | "caption" | "width" | "height" | "visualization" | "focalX" | "focalY" | "videoSrc">;

/** One picture or video of the library. */
export type MediaItem = {
  id: string;
  kind: MediaKind;
  /** The picture, or a video's still. Null for a video without one. */
  src: string | null;
  srcSet?: string;
  /** The address a video is played from. */
  videoSrc?: string;
  alt: LocalizedText;
  caption: LocalizedText | null;
  visualization: boolean;
  width: number | null;
  height: number | null;
  /** What its copies, or the video itself, take up. Not known for the site's own files. */
  bytes: number | null;
  contentType: string;
  /** The point that stays in view when it is cropped, in percent. */
  focalX: number;
  focalY: number;
  /** `upload`: added here. `site`: one of the website's own files, which cannot be deleted here. */
  source: "upload" | "site";
  createdAt: Date;
  /** Who added it. Null for the site's own files. */
  createdByName: string | null;
  /** In how many places it is used. */
  useCount: number;
};

/**
 * `post`, `page`: an article (also its cover) or a page with the picture in
 * its text. `home`: a section of the home page, by its key. `layout`: a fixed
 * picture of an information page, which has its own description and crop there
 * and cannot be changed in Studio (src/features/content/info-pages.ts).
 */
export type MediaPlace = "product" | "collection" | "creation" | "post" | "testimonial" | "page" | "home" | "layout";
/** One place where a picture is used. `href` is its page in Studio, when there is one. `draftOnly`: visitors have never been shown it there, because only a saved draft uses it, or something that was never published. */
export type MediaUse = { type: MediaPlace; id: string; label: string; href: string | null; draftOnly: boolean };

/** One item for its own page. */
export type MediaDetail = MediaItem & {
  usedIn: MediaUse[];
  /** Whether this person may change its description, caption and point to keep in view: the owner always, staff only while nothing that was published uses it. */
  canEdit: boolean;
  /** What has an earlier published version that shows it. Such a version can be brought back with the picture only as long as it is in the library. */
  earlierIn: { type: "product" | "post" | "page" | "home" | "creation" | "testimonial"; id: string; label: string }[];
};

export type MediaFilters = { search?: string; kind?: MediaKind; source?: "upload" | "site"; use?: "used" | "unused"; visualization?: boolean; page?: number; perPage?: number };

/** The most pictures one search of the picker returns. */
export const mediaSearchLimit = 60;
/** How many items the library shows on a page. */
export const mediaPerPage = 48;

/** Where an upload's files are kept. Nothing outside this folder is ever shown as the item, or removed with it. */
export const mediaFolder = (id: string) => `media/${id}/`;

/* -------------------------------------------------------------------------- */
/* Where pictures are used.                                                    */
/* -------------------------------------------------------------------------- */

/** The ids of the pictures in a written text, in any language and however deep they stand. Nothing when there is no text. */
const picturesIn = (texts: SQL) => sql`jsonb_path_query(${texts}, '$.** ? (@.type == "picture").attrs.mediaId') as picture`;
/** One of those ids as text. */
const pictureId = sql`lower(picture #>> '{}')`;

/**
 * Every place that uses a picture or video of the library, one row each:
 * media_id, type, id, label (in English), draft_only. A new place that can
 * hold one goes in this list and nowhere else: the counts, the filters, "Used
 * in" and the check before deleting all read it. Staff may change an item only
 * where the last column is true: in a saved draft, and in something that was
 * never published. What the owner has hidden, or returned to draft,
 * counts as published. One press shows it again as it was, without a draft or
 * a preview in between, and that would publish words the owner never saw. If
 * the place is shown to visitors, its cached tag goes in `pictureTags` as well.
 */
function mediaUses(): SQL {
  const pagePictures = Object.entries(infoPages).flatMap(([slug, page]) => page.images.map((image) => sql`(${slug}, ${image.src})`));
  const sections = Object.values(homeSectionDefs).flatMap(({ key, name, pictures }) => (pictures.length > 0 ? [sql`(${key}, ${name})`] : []));
  // What was never published is called what its draft calls it, as in its list in Studio.
  const productName = sql`case when ${products.publishedAt} is null then coalesce(nullif(${products.draft}->'doc'->'name'->>'en', ''), ${products.name}->>'en') else ${products.name}->>'en' end`;
  const postTitle = sql`case when ${blogPosts.publishedAt} is null then coalesce(nullif(${blogPosts.draft}->'doc'->'title'->>'en', ''), ${blogPosts.title}->>'en') else ${blogPosts.title}->>'en' end`;
  const creationTitle = sql`case when ${creations.publishedAt} is null then coalesce(nullif(${creations.draft}->'doc'->'title'->>'en', ''), ${creations.title}->>'en') else ${creations.title}->>'en' end`;
  const customerName = sql`case when ${testimonials.publishedAt} is null then coalesce(nullif(${testimonials.draft}->'doc'->>'authorName', ''), ${testimonials.authorName}) else ${testimonials.authorName} end`;
  const pageTitle = sql`coalesce(nullif(${pages.title}->>'en', ''), ${pages.slug})`;
  const draftImages = sql`${products.draft}->'doc'->'images'`;
  const draftCover = sql`${blogPosts.draft}->'doc'->>'coverId'`;
  const draftPhoto = sql`${testimonials.draft}->'doc'->>'photoId'`;
  const isString = sql`jsonb_typeof(picture) = 'string'`;
  const neverPublished = (table: typeof blogPosts | typeof pages | typeof creations | typeof testimonials) => sql`(${table.publishedAt} is null and ${table.status} <> 'published')`;
  return sql`
    select media_id, type, id, label, bool_and(draft) as draft_only from (
      select ${productImages.mediaId}::text as media_id, 'product' as type, ${products.id} as id, ${productName} as label, false as draft
        from ${productImages} inner join ${products} on ${products.id} = ${productImages.productId}
      union select lower(image->>'mediaId'), 'product', ${products.id}, ${productName}, true
        from ${products}, jsonb_array_elements(case when jsonb_typeof(${draftImages}) = 'array' then ${draftImages} else '[]'::jsonb end) as image
        where image->>'mediaId' is not null
      union select ${collections.imageId}::text, 'collection', ${collections.id}::text, ${collections.name}->>'en', false from ${collections} where ${collections.imageId} is not null
      union select ${creationImages.mediaId}::text, 'creation', ${creations.id}::text, ${creationTitle}, ${neverPublished(creations)}
        from ${creationImages} inner join ${creations} on ${creations.id} = ${creationImages.creationId}
      union select ${pictureId}, 'creation', ${creations.id}::text, ${creationTitle}, true from ${creations}, jsonb_path_query(${creations.draft}->'doc', '$.pictures[*]') as picture where ${isString}
      union select ${testimonials.photoId}::text, 'testimonial', ${testimonials.id}::text, ${customerName}, ${neverPublished(testimonials)} from ${testimonials} where ${testimonials.photoId} is not null
      union select lower(${draftPhoto}), 'testimonial', ${testimonials.id}::text, ${customerName}, true from ${testimonials} where ${draftPhoto} is not null
      union select ${blogPosts.coverId}::text, 'post', ${blogPosts.id}::text, ${postTitle}, ${neverPublished(blogPosts)} from ${blogPosts} where ${blogPosts.coverId} is not null
      union select lower(${draftCover}), 'post', ${blogPosts.id}::text, ${postTitle}, true from ${blogPosts} where ${draftCover} is not null
      union select ${pictureId}, 'post', ${blogPosts.id}::text, ${postTitle}, ${neverPublished(blogPosts)} from ${blogPosts}, ${picturesIn(sql`${blogPosts.body}`)}
      union select ${pictureId}, 'post', ${blogPosts.id}::text, ${postTitle}, true from ${blogPosts}, ${picturesIn(sql`${blogPosts.draft}->'doc'->'body'`)}
      union select ${media.id}::text, 'layout', fixed.slug, coalesce(nullif(${pages.title}->>'en', ''), fixed.slug), false
        from (values ${sql.join(pagePictures, sql`, `)}) as fixed (slug, url) inner join ${media} on ${media.url} = fixed.url left join ${pages} on ${pages.slug} = fixed.slug
      union select ${pictureId}, 'page', ${pages.slug}, ${pageTitle}, ${neverPublished(pages)} from ${pages}, ${picturesIn(sql`${pages.body}`)}
      union select ${pictureId}, 'page', ${pages.slug}, ${pageTitle}, true from ${pages}, ${picturesIn(sql`${pages.draft}->'doc'->'body'`)}
      union select ${pictureId}, 'home', section.key, section.name, false
        from (values ${sql.join(sections, sql`, `)}) as section (key, name) inner join ${homeSections} on ${homeSections.key} = section.key, jsonb_path_query(${homeSections.content}, '$.pictures.*') as picture where ${isString}
      union select ${pictureId}, 'home', section.key, section.name, true
        from (values ${sql.join(sections, sql`, `)}) as section (key, name) inner join ${homeSections} on ${homeSections.key} = section.key, jsonb_path_query(${homeSections.draft}->'doc', '$.pictures.*') as picture where ${isString}
    ) as every_use group by media_id, type, id, label`;
}

/** The cached parts of the public site that show library pictures with their description, caption or point to keep in view. */
export const pictureTags = ["catalogue", "journal", "pages", "creations", "testimonials"] as const;

/** The Studio page of a place, where there is one. */
const studioPage: Record<MediaPlace, (id: string) => string | null> = {
  product: (id) => `/studio/products/${encodeURIComponent(id)}`,
  collection: () => "/studio/products/categories",
  creation: (id) => `/studio/creations/${encodeURIComponent(id)}`,
  post: (id) => `/studio/pages/journal/${encodeURIComponent(id)}`,
  testimonial: (id) => `/studio/testimonials/${encodeURIComponent(id)}`,
  page: (id) => `/studio/pages/page/${encodeURIComponent(id)}`,
  home: (id) => `/studio/pages/home/${encodeURIComponent(id)}`,
  layout: () => null,
};

/* -------------------------------------------------------------------------- */
/* Reading                                                                     */
/* -------------------------------------------------------------------------- */

/** Makes typed text safe inside a LIKE pattern, where % and _ have a meaning. */
const likeText = (text: string) => text.replace(/[\\%_]/g, "\\$&");

/** Matches what was typed: every word must be in the description or caption (in any language) or the file address. */
function matching(search: string | undefined): SQL[] {
  const words = (search ?? "").trim().split(/\s+/).filter(Boolean).slice(0, 8);
  const text = sql`concat_ws(' ', ${media.alt}->>'en', ${media.alt}->>'hi', ${media.alt}->>'gu', ${media.caption}->>'en', ${media.caption}->>'hi', ${media.caption}->>'gu', ${media.url})`;
  return words.map((word) => ilike(text, `%${likeText(word)}%`));
}

const newestFirst = [desc(media.createdAt), asc(media.url), asc(media.id)];

/** A whole number from `low` to `high`, or `otherwise` for anything that is not a number. */
const within = (value: number | undefined, low: number, high: number, otherwise: number) => (typeof value === "number" && Number.isFinite(value) ? Math.min(Math.max(Math.trunc(value), low), high) : otherwise);

export type MediaSearch = {
  /** Only what matches every word of it. */
  search?: string;
  limit?: number;
  /** Films as well. Only a creation has a place for them. */
  films?: boolean;
  /** What shows a real finished piece first, for a place where a design visualization cannot stand. Those follow, so that the window can say why they cannot be chosen. */
  realFirst?: boolean;
};

/** The library's pictures for the picker, newest first. Every signed-in staff member may look through the library. */
export async function searchMedia(db: Db, staff: Staff, { search, limit, films = false, realFirst = false }: MediaSearch = {}): Promise<StudioMedia[]> {
  void staff;
  const rows = await db
    .select()
    .from(media)
    .where(and(films ? undefined : eq(media.kind, "image"), ...matching(search)))
    .orderBy(...(realFirst ? [asc(media.visualization)] : []), ...newestFirst)
    .limit(within(limit, 1, mediaSearchLimit, mediaSearchLimit));
  return rows.map((row) => {
    const videoSrc = mediaVideoSrc(row);
    const { id, kind, alt, caption, width, height, visualization, focalX, focalY } = row;
    return { id, kind, src: mediaSrc(row), srcSet: mediaSrcSet(row), ...(videoSrc ? { videoSrc } : {}), alt, caption, width, height, visualization, focalX, focalY };
  });
}

/** How often each picture is used, counted once for a whole list. A picture that is used nowhere has no row. */
const countedUses = (db: Db) =>
  db
    .select({ mediaId: sql<string>`media_id`.as("used_id"), total: sql<number>`count(*)::integer`.as("used_total") })
    .from(sql`(${mediaUses()}) as places`)
    .groupBy(sql`media_id`)
    .as("uses");

function toItem(row: typeof media.$inferSelect, createdByName: string | null, useCount: number): MediaItem {
  const videoSrc = mediaVideoSrc(row);
  return {
    id: row.id,
    kind: row.kind,
    src: mediaSrc(row),
    srcSet: mediaSrcSet(row),
    ...(videoSrc ? { videoSrc } : {}),
    alt: row.alt,
    caption: row.caption,
    visualization: row.visualization,
    width: row.width,
    height: row.height,
    bytes: row.bytes,
    contentType: row.contentType,
    focalX: row.focalX,
    focalY: row.focalY,
    source: row.storageKey === null ? "site" : "upload",
    createdAt: row.createdAt,
    createdByName,
    useCount,
  };
}

/** One page of the library, newest first, and how many items match on all pages together. Every signed-in staff member may see it. */
export async function listMedia(db: Db, staff: Staff, filters: MediaFilters = {}): Promise<{ items: MediaItem[]; total: number }> {
  void staff;
  const perPage = within(filters.perPage, 1, 100, mediaPerPage);
  const page = within(filters.page, 1, 100_000, 1);
  const uses = countedUses(db);
  const useCount = sql<number>`coalesce(${uses.total}, 0)`;
  const where = and(
    ...matching(filters.search),
    filters.kind && eq(media.kind, filters.kind),
    filters.source && (filters.source === "site" ? isNull(media.storageKey) : isNotNull(media.storageKey)),
    filters.use && (filters.use === "used" ? isNotNull(uses.total) : isNull(uses.total)),
    filters.visualization === undefined ? undefined : eq(media.visualization, filters.visualization),
  );
  const ofItem = eq(uses.mediaId, sql`${media.id}::text`);
  const [rows, [found]] = await db.batch([
    db
      .select({ row: media, createdByName: staffTable.name, useCount })
      .from(media)
      .leftJoin(staffTable, eq(media.createdBy, staffTable.id))
      .leftJoin(uses, ofItem)
      .where(where)
      .orderBy(...newestFirst)
      .limit(perPage)
      .offset((page - 1) * perPage),
    db.select({ total: count() }).from(media).leftJoin(uses, ofItem).where(where),
  ]);
  return { items: rows.map(({ row, createdByName, useCount: total }) => toItem(row, createdByName, total)), total: found?.total ?? 0 };
}

/** One item with the places that use it, or nothing when it is not in the library. Every signed-in staff member may see it. */
export async function getMedia(db: Db, staff: Staff, id: string): Promise<MediaDetail | undefined> {
  if (!isUuid(id)) return undefined;
  const [[found], places, earlier] = await db.batch([
    db.select({ row: media, createdByName: staffTable.name }).from(media).leftJoin(staffTable, eq(media.createdBy, staffTable.id)).where(eq(media.id, id)).limit(1),
    db
      .select({ type: sql<MediaPlace>`type`, id: sql<string>`id`, label: sql<string | null>`label`, draftOnly: sql<boolean>`draft_only` })
      .from(sql`(${mediaUses()}) as places`)
      .where(sql`media_id = ${id.toLowerCase()}`)
      .orderBy(sql`type, label, id`),
    // A version names a picture in a place of its own in each kind of document, and an id stands for nothing else.
    db
      .selectDistinct({ type: revisions.entityType, id: revisions.entityId, label: sql<string | null>`coalesce(coalesce(${products.name}, ${blogPosts.title}, ${pages.title}, ${creations.title})->>'en', ${testimonials.authorName})`.as("label") })
      .from(revisions)
      .leftJoin(products, and(eq(revisions.entityType, "product"), eq(products.id, revisions.entityId)))
      .leftJoin(blogPosts, and(eq(revisions.entityType, "post"), eq(sql`${blogPosts.id}::text`, revisions.entityId)))
      .leftJoin(pages, and(eq(revisions.entityType, "page"), eq(sql`${pages.id}::text`, revisions.entityId)))
      .leftJoin(creations, and(eq(revisions.entityType, "creation"), eq(sql`${creations.id}::text`, revisions.entityId)))
      .leftJoin(testimonials, and(eq(revisions.entityType, "testimonial"), eq(sql`${testimonials.id}::text`, revisions.entityId)))
      .where(ilike(sql`${revisions.snapshot}::text`, `%"${id}"%`))
      .orderBy(asc(revisions.entityType), asc(revisions.entityId)),
  ]);
  if (!found) return undefined;
  const usedIn = places.map((place): MediaUse => ({ type: place.type, id: place.id, label: place.label || place.id, href: studioPage[place.type](place.id), draftOnly: place.draftOnly }));
  return { ...toItem(found.row, found.createdByName, usedIn.length), usedIn, canEdit: staff.role === "owner" || usedIn.every((use) => use.draftOnly), earlierIn: earlier.map(({ type, id: record, label }) => ({ type: type as MediaDetail["earlierIn"][number]["type"], id: record, label: label || record })) };
}

/**
 * The pictures and films that would be used nowhere once this creation or
 * testimonial is deleted for good: those of it, of its draft and of its
 * history that no other place uses. They stay in the library, so Studio
 * offers the owner a way to each. `alt` is its English description.
 */
export async function onlyUsedBy(db: Db, staff: Staff, type: "creation" | "testimonial", id: string): Promise<{ id: string; alt: string }[]> {
  void staff;
  if (!isUuid(id)) return [];
  const here = sql`(type = ${type} and id = ${id.toLowerCase()})`;
  const inHistory = sql`exists (select 1 from ${revisions} where ${revisions.entityType} = ${type} and ${revisions.entityId} = ${id.toLowerCase()} and position('"' || ${media.id}::text || '"' in ${revisions.snapshot}::text) > 0)`;
  return db
    .select({ id: media.id, alt: sql<string>`${media.alt}->>'en'` })
    .from(media)
    .where(
      and(
        isNotNull(media.storageKey),
        or(sql`${media.id}::text in (select media_id from (${mediaUses()}) as places where ${here})`, inHistory),
        sql`${media.id}::text not in (select media_id from (${mediaUses()}) as places where not ${here} and media_id is not null)`,
      ),
    )
    .orderBy(...newestFirst);
}

/**
 * How much room there is for uploads and how much of it is used, in bytes: by
 * uploads, by customers' photos, and by uploads that are still on their way.
 * Customers may go on past it, so more than all of it can be used.
 */
export async function storageUse(db: Db, staff: Staff): Promise<{ usedBytes: number; capBytes: number }> {
  void staff;
  return { usedBytes: await storedBytes(db), capBytes: libraryStorageCapBytes };
}

/* -------------------------------------------------------------------------- */
/* Changing                                                                    */
/* -------------------------------------------------------------------------- */

export type MediaDetails = { alt: LocalizedText; caption: LocalizedText | null; focalX: number; focalY: number; visualization?: boolean };
export type UpdateMediaResult =
  | { ok: true }
  | { ok: false; reason: "unknown" | "forbidden" | "onWebsite" }
  /** It cannot be called a design visualization, because these published creations and testimonials show it as real. */
  | { ok: false; reason: "shownAsReal"; places: { type: "creation" | "testimonial"; label: string }[] }
  /** Someone else saved first: who, and when (ISO time). */
  | { ok: false; reason: "conflict"; by: string; at: string };

/** True in the database while an item still says this. */
const says = (item: Pick<MediaSeen, "alt" | "caption" | "visualization">) => and(readsAs(media.alt, item.alt), readsAs(media.caption, item.caption), eq(media.visualization, item.visualization));
const stands = (item: MediaSeen) => and(says(item), eq(media.focalX, item.focalX), eq(media.focalY, item.focalY));

/** True in the database while nothing that was published uses the item. */
const offWebsite = (): SQL => sql`not exists (select 1 from (${mediaUses()}) as places where media_id = ${media.id}::text and not draft_only)`;

/** Every picture that a creation or a testimonial shows visitors as real now: media_id, type, label. */
const shownAsReal = sql`
  select ${creationImages.mediaId} as media_id, 'creation' as type, ${creations.title}->>'en' as label from ${creationImages} inner join ${creations} on ${creations.id} = ${creationImages.creationId} where ${creations.status} = 'published'
  union all select ${testimonials.photoId}, 'testimonial', ${testimonials.authorName} from ${testimonials} where ${testimonials.status} = 'published' and ${testimonials.photoId} is not null`;

/** Writes the activity line of a change to an item. Every change has one, because it is how the next person is told who was first. */
export const logMediaEdit = (db: Db, staff: Staff, id: string, alt: string) => logActivity(db, staff, "media.edit", `Changed the details of a library item: ${alt}`, { type: "media", id });

/** Who changed an item last, and when, from its activity lines. */
async function lastChange(db: Db, id: string): Promise<{ by: string; at: string }> {
  const last = await lastChangeBy(db, "media.edit", { type: "media", id });
  // The line is written just after the change, so without one the change was made this moment.
  return { by: last?.by || "Someone else", at: last?.at ?? new Date().toISOString() };
}

/**
 * Saves the description, the caption and the point to keep in view. They show
 * at once wherever the picture is used, because they belong to the picture.
 * So once it was published anywhere, only the owner may change them (`onWebsite`), and
 * only the owner may ever say whether it is a design visualization: leave
 * `visualization` out for staff.
 *
 * What a published creation or testimonial shows can never be called a design
 * visualization (`shownAsReal`): it has to be taken out there first, or that
 * has to be hidden.
 *
 * `seen` is what the form was opened with. When the item says something else
 * by now, nothing is written and the answer says who changed it and when.
 * Without `seen` it is saved all the same ("Save mine anyway").
 */
export async function updateMedia(db: Db, staff: Staff, id: string, details: MediaDetails, seen?: MediaSeen): Promise<UpdateMediaResult> {
  if (details.visualization !== undefined && staff.role !== "owner") return { ok: false, reason: "forbidden" };
  if (!isUuid(id)) return { ok: false, reason: "unknown" };
  const { alt, caption, focalX, focalY, visualization } = details;
  const update = db
    .update(media)
    .set({ alt, caption, focalX, focalY, ...(visualization === undefined ? {} : { visualization }) })
    .where(
      and(
        eq(media.id, id),
        visualization ? sql`not exists (select 1 from (${shownAsReal}) as places where media_id = ${media.id})` : undefined,
        staff.role === "owner" ? undefined : offWebsite(),
        // Also when it says what is being saved already: the answer to the first try may have been lost.
        seen && or(stands(seen), stands({ alt, caption, focalX, focalY, visualization: visualization ?? seen.visualization })),
      ),
    )
    .returning({ id: media.id });
  // The item is held first and the places are looked at after that, so nobody publishes it as real in between.
  const [saved] = visualization ? (await db.batch([db.execute(sql`select 1 from ${media} where ${media.id} = ${id} for update`), update]))[1] : await update;
  if (saved) return { ok: true };
  const item = await getMedia(db, staff, id);
  if (!item) return { ok: false, reason: "unknown" };
  if (visualization) {
    const places = await db.select({ type: sql<"creation" | "testimonial">`type`, label: sql<string>`label` }).from(sql`(${shownAsReal}) as places`).where(sql`media_id = ${id}`).orderBy(sql`type, label`);
    if (places.length > 0) return { ok: false, reason: "shownAsReal", places };
  }
  return item.canEdit ? { ok: false, reason: "conflict", ...(await lastChange(db, item.id)) } : { ok: false, reason: "onWebsite" };
}

/**
 * Puts right what a person said of a file they have just added, when they
 * send it once more with other words. Only while it is used nowhere and
 * nobody has changed it since. True when something was put right.
 */
export async function correctAdded(db: Db, staff: Staff, id: string, { alt, caption, visualization }: Pick<MediaSeen, "visualization"> & { alt: LocalizedText; caption: LocalizedText | null }): Promise<boolean> {
  const unused = sql`not exists (select 1 from (${mediaUses()}) as places where media_id = ${media.id}::text)`;
  const untouched = sql`not exists (select 1 from ${activityLog} where ${activityLog.entityType} = 'media' and ${activityLog.entityId} = ${media.id}::text and ${activityLog.action} = 'media.edit' and ${activityLog.staffId} is distinct from ${staff.id}::uuid)`;
  const corrected = await db
    .update(media)
    .set({ alt, caption, visualization })
    .where(and(eq(media.id, id), eq(media.createdBy, staff.id), not(says({ alt, caption, visualization })!), unused, untouched))
    .returning({ id: media.id });
  return corrected.length > 0;
}

/**
 * Deletes an upload with its stored files. Only the owner may, never a file
 * the website brought itself (`site`), and only when it is used nowhere
 * (`used`). The last is checked again while deleting, in the same transaction
 * and after the row is held: a product published in between keeps its
 * picture, and a collection or an article can never lose one unnoticed.
 */
export async function deleteMedia(db: Db, staff: Staff, id: string): Promise<{ ok: true; alt: string } | { ok: false; reason: "forbidden" | "unknown" | "site" | "used" }> {
  if (staff.role !== "owner") return { ok: false, reason: "forbidden" };
  const item = await getMedia(db, staff, id);
  if (!item) return { ok: false, reason: "unknown" };
  if (item.source === "site") return { ok: false, reason: "site" };
  if (item.useCount > 0) return { ok: false, reason: "used" };
  try {
    const [, , removed] = await db.batch([
      db.execute(sql`select 1 from ${media} where ${media.id} = ${item.id} for update`),
      // Stops the whole batch (a division by zero) when something uses it by now.
      db.execute(sql`select 1 / (case when count(*) = 0 then 1 else 0 end) as unused from (${mediaUses()}) as places where media_id = ${item.id}`),
      db.delete(media).where(eq(media.id, item.id)).returning({ id: media.id }),
      deleteFolder(db, mediaFolder(item.id)),
    ]);
    return removed.length > 0 ? { ok: true, alt: item.alt.en } : { ok: false, reason: "unknown" };
  } catch (error) {
    if (wasStopped(error)) return { ok: false, reason: "used" };
    throw error;
  }
}
