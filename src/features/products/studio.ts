import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, inArray, isNotNull, like, ne, notInArray, sql } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import { z } from "zod";
import type { Db } from "@/db/client";
import { categories, collections, media, productFields, productImages, productVariants, products, redirects, revisions, staff as staffTable, type LocalizedText, type ProductStatus } from "@/db/schema";
import { mediaSrc, mediaSrcSet, mediaThumbSrc } from "@/features/media/address";
import type { Staff } from "@/features/staff/store";
import { changedParts, describedTwice, draftDocSchema, draftEnvelopeSchema, isUuid, productReferencePattern, publishProblems, reservedSlugs, sameText, type DocField, type DocImage, type DraftEnvelope, type ProductDoc } from "./doc";
import { slugify } from "./types";

/* -------------------------------------------------------------------------- */
/* What the screens are given.                                                 */
/* -------------------------------------------------------------------------- */

/** One line of the product list. */
export type StudioProductRow = {
  /** The product's reference, such as DP001. */
  id: string;
  slug: string;
  /** In English, as are the other names here. */
  name: string;
  material: string;
  categoryId: string;
  categoryName: string;
  collectionId: string;
  collectionName: string;
  status: ProductStatus;
  /** True when edits are saved that visitors do not see yet. */
  hasDraft: boolean;
  /** Who saved those edits. */
  draftBy?: string;
  priceInr: number | null;
  featured: boolean;
  sortOrder: number;
  updatedAt: Date;
  /** The main picture, when it can be shown. `src` is its smallest copy, because the list shows it small. */
  image?: { src: string; alt: string; visualization: boolean };
};

/**
 * A library picture that a product uses. `src` is null for a picture that
 * cannot be shown yet; `srcSet` names the ready copies of an upload. `alt` is
 * its description in the library as it is now, which a draft's may differ from.
 */
export type StudioPicture = { src: string | null; srcSet?: string; alt: LocalizedText; width: number | null; height: number | null; visualization: boolean; focalX: number; focalY: number };

/** One product, for the editor. */
export type StudioProduct = {
  id: string;
  status: ProductStatus;
  /** Counts every save. The editor sends it back so two people cannot overwrite each other unnoticed. */
  version: number;
  publishedAt: Date | null;
  updatedAt: Date;
  /** What the product's tables hold: what visitors see when the status is published. */
  published: ProductDoc;
  /** Edits saved but not published. */
  draft?: DraftEnvelope;
  /** Every picture the published document and the draft use, by its library id. */
  pictures: Record<string, StudioPicture>;
};

/** Someone else saved first: the version now, and who saved last and when (ISO time). */
export type Conflict = { ok: false; reason: "conflict"; version: number; by: string; at: string };
export type SaveResult = { ok: true; version: number } | { ok: false; reason: "unknown" } | Conflict;
/**
 * `changed` names the parts that were published. It is empty when nothing
 * visible changed. `described` is there when the description of a picture was
 * changed in the library with it: the picture's id and what it says now.
 */
export type PublishResult =
  | { ok: true; version: number; changed: string[]; described?: { mediaId: string; alt: LocalizedText }[] }
  | { ok: false; reason: "forbidden" }
  | { ok: false; reason: "unknown" }
  | Conflict
  | { ok: false; reason: "invalid"; problems: string[] };

/** A product that was hidden or shown again. The name is in English. */
export type ChangedProduct = { id: string; name: string; categoryId: string };

/** One line of a product's edit history. `staffName` is empty for the starting version. */
export type RevisionRow = { id: string; createdAt: Date; staffName: string; changed: string[] };

/** What a line of the edit history keeps: the document as it was published, and which parts had changed. */
export type RevisionSnapshot = { doc: ProductDoc; changed: string[] };

const changedSchema = z.array(z.string()).catch([]);
const snapshotSchema = z.object({ doc: draftDocSchema, changed: changedSchema });

/** How many lines of history Studio shows. Older ones are kept, not deleted. */
export const revisionsShown = 20;

/* -------------------------------------------------------------------------- */
/* Reading                                                                     */
/* -------------------------------------------------------------------------- */

type ProductRow = typeof products.$inferSelect;

function readDraft(value: unknown): DraftEnvelope | undefined {
  const parsed = draftEnvelopeSchema.safeParse(value);
  return parsed.success ? parsed.data : undefined;
}

/**
 * A draft's pictures with the descriptions they have in the library today,
 * except those that were changed in the draft. Two products can use the same
 * picture, and a draft that has waited must not bring an old description back.
 */
function followLibrary(images: DocImage[], library: { id: string; alt: LocalizedText }[]): DocImage[] {
  const altOf = new Map(library.map((picture) => [picture.id, picture.alt]));
  return images.map((image) => {
    const now = altOf.get(image.mediaId);
    return now && image.libraryAlt && sameText(image.alt, image.libraryAlt) ? { ...image, alt: now, libraryAlt: now } : image;
  });
}

const fieldFromRow = (row: typeof productFields.$inferSelect): DocField => ({
  key: row.key,
  type: row.type,
  label: row.label,
  ...(row.hint ? { hint: row.hint } : {}),
  options: row.options,
  required: row.required,
  ...(row.maxLength === null ? {} : { maxLength: row.maxLength }),
  ...(row.min === null ? {} : { min: row.min }),
  ...(row.max === null ? {} : { max: row.max }),
  ...(row.visibleWhen ? { visibleWhen: row.visibleWhen } : {}),
});

/** A product's row and the document its tables hold, read together so they belong to one moment. */
async function readProduct(db: Db, id: string) {
  const [rows, variantRows, imageRows, fieldRows] = await db.batch([
    db.select().from(products).where(eq(products.id, id)).limit(1),
    db.select().from(productVariants).where(eq(productVariants.productId, id)).orderBy(asc(productVariants.sortOrder), asc(productVariants.id)),
    db
      .select({ mediaId: productImages.mediaId, role: productImages.role, alt: media.alt })
      .from(productImages)
      .innerJoin(media, eq(productImages.mediaId, media.id))
      .where(eq(productImages.productId, id))
      .orderBy(asc(productImages.sortOrder), asc(productImages.id)),
    db.select().from(productFields).where(eq(productFields.productId, id)).orderBy(asc(productFields.sortOrder), asc(productFields.id)),
  ]);
  const row = rows[0];
  if (!row) return undefined;
  const published: ProductDoc = {
    slug: row.slug,
    categoryId: row.categoryId,
    name: row.name,
    subtitle: row.subtitle,
    story: row.story,
    material: row.material,
    dimensions: row.dimensions,
    priceInr: row.priceInr,
    deliveryDays: row.deliveryDays,
    featured: row.featured,
    sortOrder: row.sortOrder,
    variants: variantRows.map((variant) => ({ id: variant.id, name: variant.name, priceInr: variant.priceInr, active: variant.active })),
    images: imageRows.map((image) => ({ ...image, libraryAlt: image.alt })),
    fields: fieldRows.map(fieldFromRow),
  };
  return { row, published, variantRows };
}

/**
 * Every product for the list, in catalogue order. A product that has never
 * been published is listed as its draft reads, because the draft is all there
 * is of it. Every signed-in staff member may see the list.
 */
export async function listStudioProducts(db: Db, staff: Staff): Promise<StudioProductRow[]> {
  void staff;
  const [rows, categoryRows, imageRows] = await db.batch([
    db.select().from(products).orderBy(asc(products.sortOrder), asc(products.id)),
    db
      .select({ id: categories.id, name: categories.name, collectionId: collections.id, collectionName: collections.name })
      .from(categories)
      .innerJoin(collections, eq(categories.collectionId, collections.id)),
    db
      .select({ productId: productImages.productId, id: media.id, url: media.url, storageKey: media.storageKey, variants: media.variants, alt: media.alt, visualization: media.visualization })
      .from(productImages)
      .innerJoin(media, eq(productImages.mediaId, media.id))
      .orderBy(asc(productImages.sortOrder), asc(productImages.id)),
  ]);
  const categoryOf = new Map(categoryRows.map((category) => [category.id, category]));

  // The first picture of each product that can be shown.
  const mainPicture = new Map<string, NonNullable<StudioProductRow["image"]>>();
  for (const image of imageRows) {
    const src = mediaThumbSrc(image);
    if (src && !mainPicture.has(image.productId)) mainPicture.set(image.productId, { src, alt: image.alt.en, visualization: image.visualization });
  }

  const drafts = new Map(rows.map((row) => [row.id, readDraft(row.draft)]));
  const unpublished = (row: ProductRow) => (row.publishedAt === null ? drafts.get(row.id)?.doc : undefined);
  const draftPictureIds = [...new Set(rows.flatMap((row) => unpublished(row)?.images.slice(0, 1).map((image) => image.mediaId) ?? []))];
  const draftPictures = new Map(
    (draftPictureIds.length > 0
      ? await db.select({ id: media.id, url: media.url, storageKey: media.storageKey, variants: media.variants, visualization: media.visualization }).from(media).where(inArray(media.id, draftPictureIds))
      : []
    ).map((row) => [row.id, { src: mediaThumbSrc(row), visualization: row.visualization }]),
  );

  return rows.map((row) => {
    const doc = unpublished(row);
    const category = categoryOf.get(doc?.categoryId ?? "") ?? categoryOf.get(row.categoryId);
    const first = doc?.images[0];
    const picture = first && draftPictures.get(first.mediaId);
    return {
      id: row.id,
      slug: doc?.slug || row.slug,
      name: doc?.name.en || row.name.en,
      material: doc ? doc.material.en : row.material.en,
      categoryId: category?.id ?? row.categoryId,
      categoryName: category?.name.en ?? "",
      collectionId: category?.collectionId ?? "",
      collectionName: category?.collectionName.en ?? "",
      status: row.status,
      hasDraft: row.draft !== null,
      draftBy: drafts.get(row.id)?.savedBy.name,
      priceInr: doc ? doc.priceInr : row.priceInr,
      featured: doc ? doc.featured : row.featured,
      sortOrder: doc ? doc.sortOrder : row.sortOrder,
      updatedAt: row.updatedAt,
      image: doc ? (first && picture?.src ? { src: picture.src, alt: first.alt.en, visualization: picture.visualization } : undefined) : mainPicture.get(row.id),
    };
  });
}

/** One product for the editor, or nothing when the reference is unknown. Every signed-in staff member may open it. */
export async function getStudioProduct(db: Db, staff: Staff, id: string): Promise<StudioProduct | undefined> {
  void staff;
  const product = await readProduct(db, id);
  if (!product) return undefined;
  const { row, published } = product;
  const draft = readDraft(row.draft);
  const used = [...new Set([...published.images, ...(draft?.doc.images ?? [])].map((image) => image.mediaId))];
  const pictureRows = used.length > 0 ? await db.select().from(media).where(inArray(media.id, used)) : [];
  const pictures = pictureRows.map((picture): [string, StudioPicture] => [
    picture.id,
    {
      src: mediaSrc(picture),
      srcSet: mediaSrcSet(picture),
      alt: picture.alt,
      width: picture.width,
      height: picture.height,
      visualization: picture.visualization,
      focalX: picture.focalX,
      focalY: picture.focalY,
    },
  ]);
  return {
    id: row.id,
    status: row.status,
    version: row.version,
    publishedAt: row.publishedAt,
    updatedAt: row.updatedAt,
    published,
    ...(draft ? { draft: { ...draft, doc: { ...draft.doc, images: followLibrary(draft.doc.images, pictureRows) } } } : {}),
    pictures: Object.fromEntries(pictures),
  };
}

/* -------------------------------------------------------------------------- */
/* New products                                                                */
/* -------------------------------------------------------------------------- */

/** The next free reference of the DP series: "DP121" when DP120 is the highest. */
export async function nextProductReference(db: Db): Promise<string> {
  const rows = await db.select({ id: products.id }).from(products).where(sql`${products.id} ~ '^DP[0-9]{1,9}$'`);
  const highest = Math.max(0, ...rows.map((row) => Number(row.id.slice(2))));
  return `DP${String(highest + 1).padStart(3, "0")}`;
}

/**
 * Makes a new product as a draft: nothing of it is public until the owner
 * publishes it. `id` is its reference, such as DP121. The address is made
 * from the name, with the reference added when another product has it or the
 * website uses it itself.
 * `reference`: the id is not shaped like a reference. `idTaken`: a product
 * has it already. `category`: there is no such category.
 */
export async function createProduct(db: Db, staff: Staff, input: { id: string; name: string; categoryId: string }): Promise<{ ok: true; id: string } | { ok: false; reason: "idTaken" | "category" | "reference" }> {
  void staff;
  if (!productReferencePattern.test(input.id)) return { ok: false, reason: "reference" };
  if (!isUuid(input.categoryId)) return { ok: false, reason: "category" };
  const name = input.name.trim();
  const reference = input.id.toLowerCase();
  const base = slugify(name).slice(0, 90).replace(/-$/, "") || reference;

  const [taken, category, slugRows, [last]] = await db.batch([
    db.select({ id: products.id }).from(products).where(eq(products.id, input.id)).limit(1),
    db.select({ id: categories.id }).from(categories).where(eq(categories.id, input.categoryId)).limit(1),
    db.select({ slug: products.slug }).from(products).where(like(products.slug, `${base}%`)),
    db.select({ sortOrder: sql<number | null>`max(${products.sortOrder})` }).from(products),
  ]);
  if (taken.length > 0) return { ok: false, reason: "idTaken" };
  if (category.length === 0) return { ok: false, reason: "category" };

  const used = new Set([...reservedSlugs, ...slugRows.map((row) => row.slug)]);
  let slug = base;
  for (let attempt = 1; used.has(slug); attempt += 1) slug = attempt === 1 ? `${base}-${reference}` : `${base}-${reference}-${attempt}`;

  const empty: LocalizedText = { en: "" };
  const [created] = await db
    .insert(products)
    .values({
      id: input.id,
      slug,
      categoryId: input.categoryId,
      name: { en: name },
      subtitle: empty,
      story: empty,
      material: empty,
      dimensions: empty,
      status: "draft",
      sortOrder: Math.min((last?.sortOrder ?? -1) + 1, 100_000),
    })
    .onConflictDoNothing()
    .returning({ id: products.id });
  return created ? { ok: true, id: created.id } : { ok: false, reason: "idTaken" };
}

/* -------------------------------------------------------------------------- */
/* Drafts and the two-editors guard                                            */
/* -------------------------------------------------------------------------- */

type Guarded = Pick<ProductRow, "id" | "version" | "draft" | "updatedAt">;

/**
 * Who changed a product last, for the person whose save was refused. The name
 * is given only when the last change is known to be theirs: the draft's
 * saver, or the person who published. After any other change it is "someone".
 */
async function conflictOf(db: Db, row: Guarded): Promise<Conflict> {
  const conflict = (by: string, at: string): Conflict => ({ ok: false, reason: "conflict", version: row.version, by, at });
  const lastChange = row.updatedAt.getTime();
  const draft = readDraft(row.draft);
  if (draft && Date.parse(draft.savedAt) === lastChange) return conflict(draft.savedBy.name, draft.savedAt);
  const [revision] = await db
    .select({ createdAt: revisions.createdAt, staffName: staffTable.name })
    .from(revisions)
    .leftJoin(staffTable, eq(revisions.staffId, staffTable.id))
    .where(and(eq(revisions.entityType, "product"), eq(revisions.entityId, row.id)))
    .orderBy(desc(revisions.createdAt))
    .limit(1);
  if (revision?.staffName && revision.createdAt.getTime() === lastChange) return conflict(revision.staffName, revision.createdAt.toISOString());
  return conflict("someone", row.updatedAt.toISOString());
}

/** Why a guarded write changed nothing: the product is unknown, or someone else saved first. */
async function refusal(db: Db, id: string): Promise<{ ok: false; reason: "unknown" } | Conflict> {
  const [row] = await db.select({ id: products.id, version: products.version, draft: products.draft, updatedAt: products.updatedAt }).from(products).where(eq(products.id, id)).limit(1);
  return row ? conflictOf(db, row) : { ok: false, reason: "unknown" };
}

/**
 * Saves edits as a draft. Visitors see nothing of it until it is published.
 * `version` is the one the editor loaded: when someone else has saved since,
 * nothing is written and the answer says who and when. "Save mine anyway"
 * sends the version of the save the person was told about, so it replaces
 * that one and never a newer one they have not heard of.
 */
export async function saveProductDraft(db: Db, staff: Staff, id: string, version: number, doc: ProductDoc, now = new Date()): Promise<SaveResult> {
  const draft: DraftEnvelope = { doc, savedBy: { id: staff.id, name: staff.name }, savedAt: now.toISOString() };
  const [saved] = await db
    .update(products)
    .set({ draft, version: sql`${products.version} + 1`, updatedAt: now })
    .where(and(eq(products.id, id), eq(products.version, version)))
    .returning({ version: products.version });
  return saved ? { ok: true, version: saved.version } : refusal(db, id);
}

/** Throws the unpublished edits away. What visitors see stays as it is. */
export async function discardProductDraft(db: Db, staff: Staff, id: string, version: number, now = new Date()): Promise<SaveResult> {
  void staff;
  const [saved] = await db
    .update(products)
    .set({ draft: null, version: sql`${products.version} + 1`, updatedAt: now })
    .where(and(eq(products.id, id), eq(products.version, version)))
    .returning({ version: products.version });
  return saved ? { ok: true, version: saved.version } : refusal(db, id);
}

/* -------------------------------------------------------------------------- */
/* Publishing                                                                  */
/* -------------------------------------------------------------------------- */

/** What Postgres said about a failed statement, whether or not Drizzle wrapped the error. */
function databaseError(error: unknown): { code?: string; constraint?: string } {
  const source = error instanceof Error && error.cause ? error.cause : error;
  return source && typeof source === "object" ? source : {};
}
const divisionByZero = "22012";

/** A document as the history keeps it: its pictures with their descriptions as they read then, which bringing that version back is to restore. */
const forHistory = (doc: ProductDoc): ProductDoc => ({ ...doc, images: doc.images.map(({ mediaId, role, alt }) => ({ mediaId, role, alt })) });

const addressTaken = (slug: string) => `Another product already uses the address "${slug}". Choose a different address.`;

/**
 * Publishes a product: its draft, or what its tables hold when there is no
 * draft (a new or hidden product published as it is). Only the owner may.
 *
 * Everything is written in one transaction, so visitors see either the old
 * product or the new one, never a mix. `version` must be the current one:
 * publishing never overwrites someone else's save.
 */
export async function publishProduct(db: Db, staff: Staff, id: string, version: number, now = new Date()): Promise<PublishResult> {
  if (staff.role !== "owner") return { ok: false, reason: "forbidden" };
  const product = await readProduct(db, id);
  if (!product) return { ok: false, reason: "unknown" };
  const { row, published, variantRows } = product;
  if (row.version !== version) return conflictOf(db, row);

  const draft = readDraft(row.draft);
  if (row.draft !== null && !draft) return { ok: false, reason: "invalid", problems: ["The saved draft cannot be read. Save your changes again, or discard the draft."] };
  if (!draft && row.status === "published") return { ok: true, version: row.version, changed: [] };
  const waiting = draft?.doc ?? published;

  // What only the database can tell: the category, the address, the pictures and the history so far.
  const [categoryRows, slugRows, pictureRows, revisionRows] = await db.batch([
    db.select({ id: categories.id }).from(categories).where(eq(categories.id, waiting.categoryId)).limit(1),
    db.select({ id: products.id }).from(products).where(and(eq(products.slug, waiting.slug), ne(products.id, id))).limit(1),
    db.select({ id: media.id, kind: media.kind, alt: media.alt }).from(media).where(inArray(media.id, waiting.images.map((image) => image.mediaId))),
    db.select({ id: revisions.id }).from(revisions).where(and(eq(revisions.entityType, "product"), eq(revisions.entityId, id))).limit(1),
  ]);
  const wanted: ProductDoc = { ...waiting, images: followLibrary(waiting.images, pictureRows) };
  const pictureOf = new Map(pictureRows.filter((picture) => picture.kind === "image").map((picture) => [picture.id, picture]));
  const problems = publishProblems(wanted);
  if (categoryRows.length === 0) problems.push("Choose a category.");
  if (slugRows.length > 0) problems.push(addressTaken(wanted.slug));
  wanted.images.forEach((image, index) => {
    const picture = pictureOf.get(image.mediaId);
    if (!picture) problems.push(`Picture ${index + 1} is no longer in the library. Remove it from the product.`);
    // Two people wrote one: neither may replace the other's without the owner having seen both.
    else if (describedTwice(image, picture.alt)) {
      const now = picture.alt.en === image.alt.en ? "It differs in Hindi or Gujarati." : `It now says "${picture.alt.en}".`;
      problems.push(`Picture ${index + 1}: its description was changed in the library after this draft was written. ${now} Choose at the picture which one to keep.`);
    }
  });
  if (problems.length > 0) return { ok: false, reason: "invalid", problems };

  // A variant keeps its id only when it already belongs to this product. Anything else is a new one.
  const known = new Map(variantRows.map((variant) => [variant.id, variant]));
  const doc: ProductDoc = { ...wanted, variants: wanted.variants.map((variant) => (known.has(variant.id) ? variant : { ...variant, id: randomUUID() })) };
  const keptIds = doc.variants.flatMap((variant) => (known.has(variant.id) ? [variant.id] : []));

  const everPublished = row.publishedAt !== null;
  const changed = everPublished ? changedParts(published, doc) : ["First published"];
  // The first time Studio records a change to a product that was already public, it also keeps what was there before.
  const originalAt = row.publishedAt && changed.length > 0 && revisionRows.length === 0 ? new Date(Math.min(row.publishedAt.getTime(), now.getTime() - 1)) : undefined;
  const oldPath = `/shop/${row.slug}`;
  const newPath = `/shop/${doc.slug}`;
  // A picture's description belongs to the picture, so one that was changed here is kept with it in the library.
  const described = doc.images.filter((image) => !sameText(pictureOf.get(image.mediaId)!.alt, image.alt)).map(({ mediaId, alt }) => ({ mediaId, alt, before: pictureOf.get(mediaId)!.alt }));

  const statements: BatchItem<"pg">[] = [
    db.delete(productVariants).where(and(eq(productVariants.productId, id), keptIds.length > 0 ? notInArray(productVariants.id, keptIds) : undefined)),
    ...doc.variants.flatMap((variant, index): BatchItem<"pg">[] => {
      const before = known.get(variant.id);
      const values = { name: variant.name, priceInr: variant.priceInr, active: variant.active, sortOrder: index + 1 };
      if (!before) return [db.insert(productVariants).values({ id: variant.id, productId: id, ...values })];
      const same = sameText(before.name, values.name) && before.priceInr === values.priceInr && before.active === values.active && before.sortOrder === values.sortOrder;
      return same ? [] : [db.update(productVariants).set({ ...values, updatedAt: now }).where(and(eq(productVariants.id, variant.id), eq(productVariants.productId, id)))];
    }),

    db.delete(productImages).where(eq(productImages.productId, id)),
    db.insert(productImages).values(doc.images.map((image, index) => ({ productId: id, mediaId: image.mediaId, role: image.role, sortOrder: index + 1 }))),
    ...described.flatMap(({ mediaId, alt, before }): BatchItem<"pg">[] => [
      // Stops the batch in the same way when the library says something else than it did a moment ago.
      db.execute(sql`select 1 / count(*) as current from (select 1 from ${media} where ${media.id} = ${mediaId} and ${media.alt} = ${JSON.stringify(before)}::jsonb for update) as held`),
      db.update(media).set({ alt }).where(eq(media.id, mediaId)),
    ]),

    db.delete(productFields).where(eq(productFields.productId, id)),
    ...(doc.fields.length > 0
      ? [
          db.insert(productFields).values(
            doc.fields.map((field, index) => ({
              productId: id,
              key: field.key,
              type: field.type,
              label: field.label,
              hint: field.hint ?? null,
              options: field.options,
              required: field.required,
              maxLength: field.maxLength ?? null,
              min: field.min ?? null,
              max: field.max ?? null,
              visibleWhen: field.visibleWhen ?? null,
              sortOrder: index + 1,
            })),
          ),
        ]
      : []),

    // The history: the starting version if it is not kept yet, then this one.
    ...(originalAt ? [db.insert(revisions).values({ entityType: "product", entityId: id, snapshot: { doc: forHistory(published), changed: ["Original"] } satisfies RevisionSnapshot, staffId: null, createdAt: originalAt })] : []),
    ...(changed.length > 0 ? [db.insert(revisions).values({ entityType: "product", entityId: id, snapshot: { doc: forHistory(doc), changed } satisfies RevisionSnapshot, staffId: staff.id, createdAt: now })] : []),

    // Nothing may lead away from the address this product is published at.
    db.delete(redirects).where(eq(redirects.fromPath, newPath)),
    // An address visitors may know keeps working: it, and every older address that led to it, lead to the new one.
    ...(everPublished && oldPath !== newPath
      ? [
          db.update(redirects).set({ toPath: newPath }).where(eq(redirects.toPath, oldPath)),
          db
            .insert(redirects)
            .values({ fromPath: oldPath, toPath: newPath, permanent: true })
            .onConflictDoUpdate({ target: redirects.fromPath, set: { toPath: newPath, permanent: true } }),
        ]
      : []),
  ];

  try {
    const [, [saved]] = await db.batch([
      // Fails the whole transaction (a division by zero) unless the product is still at the version the owner
      // loaded, and holds the row until the end, so nothing below can run against someone else's save.
      db.execute(sql`select 1 / count(*) as current from (select 1 from ${products} where ${products.id} = ${id} and ${products.version} = ${version} for update) as held`),
      db
        .update(products)
        .set({
          slug: doc.slug,
          categoryId: doc.categoryId,
          name: doc.name,
          subtitle: doc.subtitle,
          story: doc.story,
          material: doc.material,
          dimensions: doc.dimensions,
          priceInr: doc.priceInr,
          deliveryDays: doc.deliveryDays,
          featured: doc.featured,
          sortOrder: doc.sortOrder,
          status: "published",
          draft: null,
          version: sql`${products.version} + 1`,
          publishedAt: row.publishedAt ?? now,
          updatedAt: now,
        })
        .where(and(eq(products.id, id), eq(products.version, version)))
        .returning({ version: products.version }),
      ...statements,
    ]);
    return { ok: true, version: saved.version, changed, ...(described.length > 0 ? { described: described.map(({ mediaId, alt }) => ({ mediaId, alt })) } : {}) };
  } catch (error) {
    const failure = databaseError(error);
    if (failure.code === divisionByZero) {
      const refused = await refusal(db, id);
      // The product itself is as it was, so it was the description of a picture that somebody changed meanwhile.
      const pictures = refused.reason === "conflict" && refused.version === version;
      return pictures ? { ok: false, reason: "invalid", problems: ["A picture's description was changed in the library just now. Publish again to see what it says."] } : refused;
    }
    // Another product took the address between the check above and the save.
    if (failure.constraint === "products_slug_unique") return { ok: false, reason: "invalid", problems: [addressTaken(doc.slug)] };
    throw error;
  }
}

/**
 * Hides published products, or shows hidden ones again. Only the owner may.
 * Showing again brings back what was published before: a draft is never
 * applied this way, and a product that was never published stays as it is.
 * Returns the products that changed, by reference.
 */
export async function setProductStatus(db: Db, staff: Staff, ids: string[], status: "published" | "hidden", now = new Date()): Promise<ChangedProduct[] | "forbidden"> {
  if (staff.role !== "owner") return "forbidden";
  if (ids.length === 0) return [];
  const from = status === "hidden" ? eq(products.status, "published") : and(eq(products.status, "hidden"), isNotNull(products.publishedAt));
  const changed = await db
    .update(products)
    .set({ status, version: sql`${products.version} + 1`, updatedAt: now })
    .where(and(inArray(products.id, ids), from))
    .returning({ id: products.id, name: products.name, categoryId: products.categoryId });
  return changed.map((product) => ({ ...product, name: product.name.en })).sort((a, b) => a.id.localeCompare(b.id));
}

/* -------------------------------------------------------------------------- */
/* Edit history                                                                */
/* -------------------------------------------------------------------------- */

/** The latest published versions of a product, newest first. Every signed-in staff member may see them. */
export async function listRevisions(db: Db, staff: Staff, id: string): Promise<RevisionRow[]> {
  void staff;
  const rows = await db
    .select({ id: revisions.id, createdAt: revisions.createdAt, staffName: staffTable.name, changed: sql<unknown>`${revisions.snapshot}->'changed'` })
    .from(revisions)
    .leftJoin(staffTable, eq(revisions.staffId, staffTable.id))
    .where(and(eq(revisions.entityType, "product"), eq(revisions.entityId, id)))
    .orderBy(desc(revisions.createdAt), desc(revisions.id))
    .limit(revisionsShown);
  return rows.map((row) => ({ id: row.id, createdAt: row.createdAt, staffName: row.staffName ?? "", changed: changedSchema.parse(row.changed) }));
}

/**
 * Puts an earlier published version back as the draft. Nothing is published:
 * the owner looks at it and publishes it like any other draft. That brings
 * back how its pictures were described then, too, which the library may have
 * bettered since: each goes in beside what the library says today, as if it
 * had been written in the draft just now.
 */
export async function restoreRevision(db: Db, staff: Staff, id: string, revisionId: string, version: number, now = new Date()): Promise<SaveResult> {
  if (!isUuid(revisionId)) return { ok: false, reason: "unknown" };
  const [revision] = await db
    .select({ snapshot: revisions.snapshot })
    .from(revisions)
    .where(and(eq(revisions.id, revisionId), eq(revisions.entityType, "product"), eq(revisions.entityId, id)))
    .limit(1);
  const snapshot = snapshotSchema.safeParse(revision?.snapshot);
  if (!snapshot.success) return { ok: false, reason: "unknown" };
  const { doc } = snapshot.data;
  const library = doc.images.length > 0 ? await db.select({ id: media.id, alt: media.alt }).from(media).where(inArray(media.id, doc.images.map((image) => image.mediaId))) : [];
  const altOf = new Map(library.map((picture) => [picture.id, picture.alt]));
  const images = doc.images.map((image) => ({ ...image, ...(altOf.has(image.mediaId) ? { libraryAlt: altOf.get(image.mediaId) } : {}) }));
  return saveProductDraft(db, staff, id, version, { ...doc, images }, now);
}
