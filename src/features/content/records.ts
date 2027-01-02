import { and, asc, desc, eq, inArray, isNotNull, isNull, like, ne, or, sql, type SQL } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import type { PgColumn } from "drizzle-orm/pg-core";
import { z } from "zod";
import type { Db } from "@/db/client";
import { activityLog, blogPosts, creationImages, creations, faqs, homeSections, media, pages, products, redirects, revisions, staff as staffTable, testimonials, type ContentStatus, type LocalizedText } from "@/db/schema";
import { changedCreationParts, creationDocSchema, creationPictureProblems, creationProblems, pictureName, type CreationDoc } from "@/features/creations/doc";
import { loadCreationPictures } from "@/features/creations/load";
import type { CreationPictures } from "@/features/creations/types";
import { anyRevision, asDraft, brokenRule, conflictOf, holdVersion, keepRevision, leadOn, listRevisionsOf, placeInOrder, readRevision, sameMembers, type Entity } from "@/features/editing/store";
import type { Conflict, DraftEnvelope, RevisionRow, SaveResult } from "@/features/editing/types";
import { changedSectionParts, firstPlaceOf, fullSectionDoc, homeSectionKeys, homeSectionDefs, homeSectionSchema, isHomeSectionKey, onlyChangedWords, savedSectionDoc, sectionProblems, type HomeSectionDoc, type HomeSectionKey } from "@/features/home/sections";
import { todayInIndia } from "@/features/orders/schema";
import { isUuid } from "@/features/products/doc";
import { slugify } from "@/features/products/types";
import type { Staff } from "@/features/staff/store";
import { changedTestimonialParts, testimonialDocSchema, testimonialPhotoProblems, testimonialProblems, type TestimonialDoc } from "@/features/testimonials/doc";
import { languageName, locales } from "@/i18n/config";
import { logFailure } from "@/lib/log";
import { wasStopped } from "@/lib/storage";
import {
  changedFaqParts,
  changedPageParts,
  changedPostParts,
  contentLimits,
  faqDocSchema,
  faqProblems,
  hasSource,
  pageDocSchema,
  pageProblems,
  postDocSchema,
  postProblems,
  reservedAddresses,
  type FaqDoc,
  type LocalizedBody,
  type PageDoc,
  type PostDoc,
} from "./docs";
import { loadPictures } from "./load";
import { emptyDoc, mediaIdsOf, storedDoc } from "./rich-doc";
import type { DocPictures, RichDoc } from "./types";

/*
 * Everything that is written in Studio goes through this file: pages, journal
 * articles, questions, creations, testimonials and the sections of the home
 * page. They are edited in the same way (a draft, a preview, publishing by the
 * owner, a history, a warning for the second of two editors), so there is one
 * set of functions, and `rules` below says what is different about each kind.
 */

/** The document of each kind. */
export type RecordDocs = { page: PageDoc; post: PostDoc; faq: FaqDoc; home: HomeSectionDoc; creation: CreationDoc; testimonial: TestimonialDoc };
export type RecordKind = keyof RecordDocs;
/** The kinds that are kept in a list, each record with a status of its own. */
export type StatusKind = Exclude<RecordKind, "home">;
/** Those among them that show what a customer allowed: the owner can delete one for good, and arranges them by hand. */
export type ConsentKind = "creation" | "testimonial";
/** Those of the Content area of Studio. */
export type ListedKind = Exclude<StatusKind, ConsentKind>;
/** What an editor is given of the library, by the ids of the items. Only a creation has films. */
type RecordPictures = { [K in RecordKind]: K extends "creation" ? CreationPictures : DocPictures };

/** One record, for its editor and its preview. */
export type StudioRecord<K extends RecordKind = RecordKind> = {
  kind: K;
  /** What the actions ask for: the database id, or the key of a section of the home page. */
  id: string;
  /** The address part as the record holds it. The key of a section. A testimonial has neither, so its id stands here as well. */
  slug: string;
  /** A section of the home page is `published` while it is shown and `hidden` otherwise. */
  status: ContentStatus;
  /** Counts every save. The editor sends it back so two people cannot overwrite each other unnoticed. */
  version: number;
  /** When it was first published. Always null for a section of the home page, which visitors have had from the start. */
  publishedAt: Date | null;
  /** Null for a section of the home page that nobody has changed. */
  updatedAt: Date | null;
  /** What the record's own columns hold: what visitors see when the status is published. */
  published: RecordDocs[K];
  /** Edits saved but not published. */
  draft?: DraftEnvelope<RecordDocs[K]>;
  /** True when a draft is saved that cannot be read any more. It can be discarded, or saved over, and until then nothing is published. */
  unreadableDraft?: true;
  /** The library's pictures that either document uses, by their id. One that is missing is no longer in the library. */
  pictures: RecordPictures[K];
  /** Whether a page is an information page or a policy. */
  pageKind?: "info" | "policy";
};

/** One line of a list in Studio. */
export type StudioRecordRow = {
  kind: ListedKind;
  id: string;
  slug: string;
  /** In English. What was never published is called what its draft calls it. */
  title: string;
  /** The topics of an article or a question. */
  topics: string[];
  status: ContentStatus;
  /** Counts every save. The list sends it back with what is ticked, so that nothing is published that its reader has not seen. */
  version: number;
  /** True when edits are saved that visitors do not see yet. */
  hasDraft: boolean;
  /** Who saved those edits. */
  draftBy?: string;
  publishedAt: Date | null;
  updatedAt: Date;
  pageKind?: "info" | "policy";
};

/** `changed` names the parts that were published. It is empty when nothing visible changed. `hidden`: a section of the home page that stays hidden. */
export type PublishRecordResult = { ok: true; version: number; changed: string[]; hidden?: true } | { ok: false; reason: "forbidden" } | { ok: false; reason: "unknown" } | Conflict | { ok: false; reason: "invalid"; problems: string[] };

/* -------------------------------------------------------------------------- */
/* What is different about each kind                                           */
/* -------------------------------------------------------------------------- */

/** A record as its table holds it. `draft` is not checked yet. */
type Stored<K extends RecordKind> = Omit<StudioRecord<K>, "kind" | "draft" | "unreadableDraft" | "pictures"> & { draft: unknown };
/** One picture of a document, and where it stands in it, as a sentence begins. */
type PictureUse = { mediaId: string; place: string };

type Rules<K extends RecordKind> = {
  /** The stored records that match, of any status. */
  read: (db: Db, where: SQL | undefined) => Promise<Stored<K>[]>;
  /** What may be saved as a draft. `id` matters for the home page, where each section has words of its own. */
  schema: (id: string) => z.ZodType<RecordDocs[K]>;
  /** The document as it is kept in `draft`, when that is not the document itself. */
  toKeep?: (id: string, doc: RecordDocs[K]) => RecordDocs[K];
  /** A draft as it was kept, made ready for the editor. */
  fromDraft?: (record: Stored<K>, doc: RecordDocs[K]) => RecordDocs[K];
  pictures: (id: string, doc: RecordDocs[K]) => PictureUse[];
  /** What the library says of those pictures, when that is more than `loadPictures` knows. */
  library?: (db: Db, ids: string[]) => Promise<RecordPictures[K]>;
  /** What is wrong with pictures that are in the library, where not every picture will do. */
  pictureProblems?: (doc: RecordDocs[K], library: RecordPictures[K]) => string[];
  /** True where a design visualization never stands, so publishing holds on to that as well. */
  onlyReal?: true;
  /** `today` is the date in India. */
  problems: (record: Stored<K>, doc: RecordDocs[K], today: string) => string[];
  /** What else only the database can tell, for many records at once: the problems of each, in the same order. */
  problemsInDatabase?: (db: Db, wanted: { record: Stored<K>; doc: RecordDocs[K] }[]) => Promise<string[][]>;
  changed: (id: string, before: RecordDocs[K], after: RecordDocs[K]) => string[];
  /** The statements that write a document to the record's own columns. The first answers the new version. */
  write: (db: Db, record: Stored<K>, doc: RecordDocs[K], now: Date) => BatchItem<"pg">[];
};

/** The long text of a record in each language, as far as it can be read: see `storedDoc`. */
function bodyOf(stored: unknown): LocalizedBody {
  const { en, hi, gu } = (stored ?? {}) as Partial<Record<"en" | "hi" | "gu", unknown>>;
  return { en: storedDoc(en), ...(hi ? { hi: storedDoc(hi) } : {}), ...(gu ? { gu: storedDoc(gu) } : {}) };
}

const picturesInBody = (body: LocalizedBody): PictureUse[] =>
  locales.flatMap((locale) => mediaIdsOf(body[locale] ?? emptyDoc).map((mediaId, index) => ({ mediaId, place: `Picture ${index + 1} of the ${languageName[locale]} text` })));

/** A long text without the pictures that are not in `known`. */
function bodyWithout(body: LocalizedBody, known: ReadonlySet<string>): LocalizedBody {
  const cleaned = (doc: RichDoc): RichDoc => ({ ...doc, content: doc.content.filter((node) => node.type !== "picture" || known.has(node.attrs.mediaId)) });
  return { en: cleaned(body.en), ...(body.hi ? { hi: cleaned(body.hi) } : {}), ...(body.gu ? { gu: cleaned(body.gu) } : {}) };
}

/** What publishing sets on every kind that has an address. The first day of publishing is kept: see `publishRecord`. */
const publishedNow = (table: typeof pages | typeof blogPosts | typeof faqs | typeof creations | typeof testimonials, now: Date) => ({
  status: "published" as const,
  draft: null,
  version: sql`${table.version} + 1`,
  publishedAt: sql`coalesce(${table.publishedAt}, ${now.toISOString()}::timestamptz)`,
  updatedAt: now,
});

/** The kinds whose address may change after publishing, with what stands in front of it. The old one then leads on. */
const folders = { post: "/journal/", creation: "/creations/" } as const;
const addressTaken = (what: string, slug: string) => `Another ${what} already uses the address "${slug}". Choose a different address.`;

/** What only the database can tell of a new address: whether another record has it, or had it before and is still found by it. */
async function movedAddressProblems(db: Db, kind: keyof typeof folders, wanted: { record: { id: string; slug: string }; doc: { slug: string } }[]): Promise<string[][]> {
  const moved = wanted.filter(({ record, doc }) => doc.slug !== record.slug);
  if (moved.length === 0) return wanted.map(() => []);
  const table = kind === "post" ? blogPosts : creations;
  const what = kind === "post" ? "article" : "creation";
  const pathOf = (slug: string) => `${folders[kind]}${slug}`;
  const slugs = moved.map(({ doc }) => doc.slug);
  const [taken, left] = await db.batch([
    db.select({ id: table.id, slug: table.slug }).from(table).where(inArray(table.slug, slugs)),
    db.select({ from: redirects.fromPath, to: redirects.toPath }).from(redirects).where(inArray(redirects.fromPath, slugs.map(pathOf))),
  ]);
  return wanted.map(({ record, doc }) => {
    if (taken.some((other) => other.slug === doc.slug && other.id !== record.id)) return [addressTaken(what, doc.slug)];
    // An address this record had before may be taken back. One that leads to another record must go on doing so.
    const elsewhere = left.some((redirect) => redirect.from === pathOf(doc.slug) && redirect.to !== pathOf(record.slug));
    return elsewhere ? [`Another ${what} had the address "${doc.slug}" before, and links to it still lead there. Choose a different address.`] : [];
  });
}

/** The statements that keep old addresses working when a record is published at a new one. */
function movedAddress(db: Db, kind: keyof typeof folders, record: { slug: string; publishedAt: Date | null }, slug: string): BatchItem<"pg">[] {
  const [oldPath, newPath] = [`${folders[kind]}${record.slug}`, `${folders[kind]}${slug}`];
  return [
    // Nothing may lead away from the address this record is published at.
    db.delete(redirects).where(eq(redirects.fromPath, newPath)),
    // An address visitors may know keeps working: it, and every older address that led to it, lead to the new one.
    ...(record.publishedAt !== null && oldPath !== newPath ? leadOn(db, oldPath, newPath) : []),
  ];
}

const rules: { [K in RecordKind]: Rules<K> } = {
  page: {
    read: async (db, where) =>
      (await db.select().from(pages).where(where).orderBy(asc(pages.kind), asc(pages.slug))).map((row) => ({
        ...baseOf(row),
        pageKind: row.kind,
        published: { title: row.title, body: bodyOf(row.body), effectiveOn: row.kind === "policy" ? row.effectiveOn : null },
      })),
    schema: () => pageDocSchema,
    // Only a policy has a date it applies from.
    fromDraft: (record, doc) => (record.pageKind === "policy" ? doc : { ...doc, effectiveOn: null }),
    pictures: (_, doc) => picturesInBody(doc.body),
    problems: (_, doc) => pageProblems(doc),
    changed: (_, before, after) => changedPageParts(before, after),
    write: (db, record, doc, now) => [
      db
        .update(pages)
        .set({ title: doc.title, body: doc.body, ...(record.pageKind === "policy" ? { effectiveOn: doc.effectiveOn } : {}), ...publishedNow(pages, now) })
        .where(eq(pages.id, record.id))
        .returning({ version: pages.version }),
    ],
  },

  post: {
    read: async (db, where) =>
      (await db.select().from(blogPosts).where(where).orderBy(asc(blogPosts.createdAt), asc(blogPosts.slug))).map((row) => ({
        ...baseOf(row),
        published: { slug: row.slug, title: row.title, excerpt: row.excerpt ?? { en: "" }, topics: row.topics, coverId: row.coverId, body: bodyOf(row.body) },
      })),
    schema: () => postDocSchema,
    pictures: (_, doc) => [...(doc.coverId ? [{ mediaId: doc.coverId, place: "The cover picture" }] : []), ...picturesInBody(doc.body)],
    problems: (_, doc) => postProblems(doc),
    problemsInDatabase: (db, wanted) => movedAddressProblems(db, "post", wanted),
    changed: (_, before, after) => changedPostParts(before, after),
    write: (db, record, doc, now) => [
      db
        .update(blogPosts)
        .set({ slug: doc.slug, title: doc.title, excerpt: doc.excerpt, body: doc.body, topics: doc.topics, coverId: doc.coverId, ...publishedNow(blogPosts, now) })
        .where(eq(blogPosts.id, record.id))
        .returning({ version: blogPosts.version }),
      ...movedAddress(db, "post", record, doc.slug),
    ],
  },

  faq: {
    read: async (db, where) =>
      (await db.select().from(faqs).where(where).orderBy(asc(faqs.sortOrder), asc(faqs.slug))).map((row) => ({
        ...baseOf(row),
        published: { slug: row.slug, question: row.question, answer: row.answer, topic: row.topic ?? "", source: row.source ?? "", policySlug: row.policySlug, sortOrder: row.sortOrder },
      })),
    schema: () => faqDocSchema,
    pictures: () => [],
    problems: (record, doc) => faqProblems(doc, { published: record.published, everPublished: record.publishedAt !== null }),
    problemsInDatabase: async (db, wanted) => {
      const [taken, policies] = await db.batch([
        db.select({ id: faqs.id, slug: faqs.slug }).from(faqs).where(inArray(faqs.slug, wanted.map(({ doc }) => doc.slug))),
        db.select({ slug: pages.slug }).from(pages).where(eq(pages.kind, "policy")),
      ]);
      return wanted.map(({ record, doc }) => [
        ...(taken.some((faq) => faq.slug === doc.slug && faq.id !== record.id) ? [addressTaken("question", doc.slug)] : []),
        ...(doc.policySlug && !policies.some((policy) => policy.slug === doc.policySlug) ? ["Choose the policy again: the one that is linked does not exist."] : []),
      ]);
    },
    changed: (_, before, after) => changedFaqParts(before, after),
    write: (db, record, doc, now) => [
      db
        .update(faqs)
        .set({ slug: doc.slug, question: doc.question, answer: doc.answer, topic: doc.topic || null, source: doc.source || null, policySlug: doc.policySlug, sortOrder: doc.sortOrder, ...publishedNow(faqs, now) })
        .where(eq(faqs.id, record.id))
        .returning({ version: faqs.version }),
    ],
  },

  creation: {
    read: async (db, where) => {
      const rows = await db.select().from(creations).where(where).orderBy(asc(creations.createdAt), asc(creations.slug));
      const items = rows.length > 0 ? await db.select().from(creationImages).where(inArray(creationImages.creationId, rows.map((row) => row.id))).orderBy(asc(creationImages.sortOrder), asc(creationImages.id)) : [];
      return rows.map((row) => ({
        ...baseOf(row),
        published: {
          slug: row.slug,
          title: row.title,
          story: row.story ?? { en: "" },
          pictures: items.filter((item) => item.creationId === row.id).map((item) => item.mediaId),
          productId: row.productId,
          completedOn: row.completedOn,
          featured: row.featured,
          ...consentOf(row),
        },
      }));
    },
    schema: () => creationDocSchema,
    pictures: (_, doc) => doc.pictures.map((mediaId, index) => ({ mediaId, place: pictureName(index) })),
    library: loadCreationPictures,
    pictureProblems: (doc, library) => creationPictureProblems(doc.pictures, library),
    onlyReal: true,
    problems: (_, doc, today) => creationProblems(doc, today),
    problemsInDatabase: async (db, wanted) => {
      const linked = wanted.flatMap(({ doc }) => doc.productId ?? []);
      const [addresses, known] = await Promise.all([
        movedAddressProblems(db, "creation", wanted),
        linked.length > 0 ? db.select({ id: products.id }).from(products).where(inArray(products.id, linked)) : [],
      ]);
      return wanted.map(({ doc }, index) => [
        ...addresses[index],
        ...(doc.productId && !known.some((product) => product.id === doc.productId) ? ["Choose the design again: the one that is linked does not exist."] : []),
      ]);
    },
    changed: (_, before, after) => changedCreationParts(before, after),
    write: (db, record, doc, now) => [
      db
        .update(creations)
        .set({
          slug: doc.slug,
          title: doc.title,
          story: doc.story,
          productId: doc.productId,
          completedOn: doc.completedOn,
          featured: doc.featured,
          source: doc.source,
          permission: doc.permission,
          approvedOn: doc.approvedOn,
          ...publishedNow(creations, now),
        })
        .where(eq(creations.id, record.id))
        .returning({ version: creations.version }),
      db.delete(creationImages).where(eq(creationImages.creationId, record.id)),
      ...(doc.pictures.length > 0 ? [db.insert(creationImages).values(doc.pictures.map((mediaId, sortOrder) => ({ creationId: record.id, mediaId, sortOrder })))] : []),
      ...movedAddress(db, "creation", record, doc.slug),
    ],
  },

  testimonial: {
    // It has no address of its own, so it is found, and ticked in its list, by its id.
    read: async (db, where) =>
      (await db.select().from(testimonials).where(where).orderBy(asc(testimonials.createdAt), asc(testimonials.id))).map((row) => ({
        ...baseOf({ ...row, slug: row.id }),
        published: { quote: row.quote, authorName: row.authorName, authorDetail: row.authorDetail ?? { en: "" }, rating: row.rating, photoId: row.photoId, ...consentOf(row) },
      })),
    schema: () => testimonialDocSchema,
    pictures: (_, doc) => (doc.photoId ? [{ mediaId: doc.photoId, place: "The customer's photo" }] : []),
    pictureProblems: (doc, library) => testimonialPhotoProblems(library[doc.photoId ?? ""]),
    onlyReal: true,
    problems: (_, doc, today) => testimonialProblems(doc, today),
    changed: (_, before, after) => changedTestimonialParts(before, after),
    write: (db, record, doc, now) => [
      db
        .update(testimonials)
        .set({
          quote: doc.quote,
          authorName: doc.authorName,
          authorDetail: doc.authorDetail,
          rating: doc.rating,
          photoId: doc.photoId,
          source: doc.source,
          permission: doc.permission,
          approvedOn: doc.approvedOn,
          ...publishedNow(testimonials, now),
        })
        .where(eq(testimonials.id, record.id))
        .returning({ version: testimonials.version }),
    ],
  },

  home: {
    // A section that nobody has changed has no row, or an empty one. Both read as the site's own words.
    read: async (db, where) => {
      const rows = await db.select().from(homeSections).where(where);
      return homeSectionKeys.flatMap((key): Stored<"home">[] => {
        const row = rows.find((candidate) => candidate.key === key);
        if (!row) return [];
        return [{ id: key, slug: key, status: row.visible ? "published" : "hidden", version: row.version, draft: row.draft, publishedAt: null, updatedAt: row.updatedAt, published: fullSectionDoc(key, savedSectionDoc(key, row.content)) }];
      });
    },
    schema: (id) => homeSectionSchema(keyOf(id)),
    toKeep: (id, doc) => onlyChangedWords(keyOf(id), doc),
    fromDraft: (record, doc) => fullSectionDoc(keyOf(record.id), doc),
    pictures: (id, doc) => homeSectionDefs[keyOf(id)].pictures.flatMap(({ key, label }) => (doc.pictures[key] ? [{ mediaId: doc.pictures[key], place: `The picture "${label}"` }] : [])),
    problems: (record, doc) => sectionProblems(keyOf(record.id), doc),
    changed: (id, before, after) => changedSectionParts(keyOf(id), before, after),
    // Whether it is shown, and where it stands, is not part of the document: those are saved at once.
    write: (db, record, doc, now) => [
      db
        .update(homeSections)
        .set({ content: onlyChangedWords(keyOf(record.id), doc), draft: null, version: sql`${homeSections.version} + 1`, updatedAt: now })
        .where(eq(homeSections.key, record.id))
        .returning({ version: homeSections.version }),
    ],
  },
};

/** What every kind with an address has. */
const baseOf = (row: { id: string; slug: string; status: ContentStatus; version: number; draft: unknown; publishedAt: Date | null; updatedAt: Date }) => ({
  id: row.id,
  slug: row.slug,
  status: row.status,
  version: row.version,
  draft: row.draft,
  publishedAt: row.publishedAt,
  updatedAt: row.updatedAt,
});

/** Where a creation or a testimonial comes from, and the customer's permission. Empty while it is not written. */
const consentOf = (row: { source: string | null; permission: string | null; approvedOn: string | null }) => ({ source: row.source ?? "", permission: row.permission ?? "", approvedOn: row.approvedOn });

/** The key of a section. Only keys that were checked before get here. */
function keyOf(id: string) {
  if (!isHomeSectionKey(id)) throw new Error(`The home page has no section "${id}".`);
  return id;
}

/**
 * The table of a kind, the column its `id` is looked up in, and the one that
 * its `slug` is looked up in: the address, or the id of a testimonial, which
 * has none. All of them have `draft`, `version` and `updated_at`, and all but
 * the sections of the home page `status` and `published_at`. That is all that
 * the shared functions touch.
 */
function tableOf(kind: RecordKind): { table: typeof pages; key: PgColumn; address: PgColumn } {
  if (kind === "home") return { table: homeSections as unknown as typeof pages, key: homeSections.key, address: homeSections.key };
  if (kind === "testimonial") return { table: testimonials as unknown as typeof pages, key: testimonials.id, address: testimonials.id };
  const table = { page: pages, post: blogPosts, faq: faqs, creation: creations }[kind] as typeof pages;
  return { table, key: table.id, address: table.slug };
}

const entityOf = (kind: RecordKind, id: string): Entity => ({ type: kind, id });
const isKnownId = (kind: RecordKind, id: string) => (kind === "home" ? isHomeSectionKey(id) : isUuid(id));
/** True for what can stand in the `address` column of a kind at all. The database refuses to compare an id with anything else. */
const mayBeIn = (kind: RecordKind, slug: string) => kind !== "testimonial" || isUuid(slug);

/** What may be saved as the draft of a record: the right shape, within the limits. */
export const recordSchema = <K extends RecordKind>(kind: K, id: string): z.ZodType<RecordDocs[K]> => rules[kind].schema(id);

/** The statement that gives every section of the home page its row, at the place it has until the owner moves it. Nothing that is there already changes. */
export const placeHomeSections = (db: Db) =>
  db
    .insert(homeSections)
    .values(homeSectionKeys.map((key) => ({ key, sortOrder: firstPlaceOf(key) })))
    .onConflictDoNothing();

/* -------------------------------------------------------------------------- */
/* Reading                                                                     */
/* -------------------------------------------------------------------------- */

async function readOne<K extends RecordKind>(db: Db, kind: K, by: PgColumn, value: string): Promise<Stored<K> | undefined> {
  const [record] = await rules[kind].read(db, eq(by, value));
  if (record || kind !== "home" || !isHomeSectionKey(value)) return record;
  return untouchedSection(value) as Stored<K>;
}

/** A section of the home page that has no row yet. Its first save makes the row, at version 1. */
const untouchedSection = (key: HomeSectionKey): Stored<"home"> => ({ id: key, slug: key, status: "published", version: 1, draft: null, publishedAt: null, updatedAt: null, published: fullSectionDoc(key, savedSectionDoc(key, {})) });

/** The record with this id, as the actions name it. */
const readById = <K extends RecordKind>(db: Db, kind: K, id: string) => (isKnownId(kind, id) ? readOne(db, kind, tableOf(kind).key, id) : Promise.resolve(undefined));

/** The saved draft, or nothing when there is none or it cannot be read any more. */
function draftOf<K extends RecordKind>(kind: K, record: Stored<K>): DraftEnvelope<RecordDocs[K]> | undefined {
  const { schema, fromDraft } = rules[kind];
  const draft = z.object({ doc: schema(record.id), savedBy: z.object({ id: z.string(), name: z.string() }), savedAt: z.iso.datetime() }).safeParse(record.draft).data as DraftEnvelope<RecordDocs[K]> | undefined;
  return draft && { ...draft, doc: fromDraft ? fromDraft(record, draft.doc) : draft.doc };
}

/**
 * One record for its editor or its preview, by its address part (a section of
 * the home page by its key, a testimonial by its id), or nothing when there is
 * none. An article and a creation are also found by an address they had
 * before, so an old link into Studio still opens them. Every signed-in staff
 * member may open it.
 */
export async function getStudioRecord<K extends RecordKind>(db: Db, staff: Staff, kind: K, slug: string): Promise<StudioRecord<K> | undefined> {
  void staff;
  if (!mayBeIn(kind, slug)) return undefined;
  const { address } = tableOf(kind);
  let record = await readOne(db, kind, address, slug);
  const folder = folders[kind as keyof typeof folders] as string | undefined;
  if (!record && folder) {
    const [moved] = await db.select({ to: redirects.toPath }).from(redirects).where(eq(redirects.fromPath, `${folder}${slug}`)).limit(1);
    if (moved) record = await readOne(db, kind, address, moved.to.slice(folder.length));
  }
  return record && withPictures(db, kind, record);
}

/** As `getStudioRecord`, by the id that the actions use. */
export async function recordById<K extends RecordKind>(db: Db, staff: Staff, kind: K, id: string): Promise<StudioRecord<K> | undefined> {
  void staff;
  const record = await readById(db, kind, id);
  return record && withPictures(db, kind, record);
}

/** What the library says of these pictures, by their ids. */
const libraryOf = <K extends RecordKind>(db: Db, kind: K, uses: PictureUse[]) => (rules[kind].library ?? loadPictures)(db, uses.map((use) => use.mediaId)) as Promise<RecordPictures[K]>;

async function withPictures<K extends RecordKind>(db: Db, kind: K, record: Stored<K>): Promise<StudioRecord<K>> {
  const draft = draftOf(kind, record);
  const used = [record.published, ...(draft ? [draft.doc] : [])].flatMap((doc) => rules[kind].pictures(record.id, doc));
  const pictures = await libraryOf(db, kind, used);
  return { ...record, kind, draft, ...(record.draft !== null && !draft ? { unreadableDraft: true } : {}), pictures };
}

/** True in the database where the waiting draft of a creation or a testimonial holds the picture that a line of the activity log is about. */
const draftHolds: Partial<Record<StatusKind, SQL>> = {
  creation: sql`${creations.draft}->'doc'->'pictures' ? ${activityLog.entityId}`,
  testimonial: sql`${testimonials.draft}->'doc'->>'photoId' = ${activityLog.entityId}`,
};

/**
 * When a record changed last, for its list. Of a creation or a testimonial
 * the words of its pictures count as well: they are the library's, staff may
 * change them while nothing published shows them, and nothing else would tell
 * the owner, who read the draft yesterday, that it reads otherwise today.
 */
function changedLast(kind: StatusKind): SQL<Date> {
  const { table } = tableOf(kind);
  const holds = draftHolds[kind];
  const ofPictures = holds ? sql`(select max(${activityLog.createdAt}) from ${activityLog} where ${activityLog.entityType} = 'media' and ${activityLog.action} = 'media.edit' and ${holds})` : sql`null`;
  return sql<Date>`greatest(${table.updatedAt}, ${ofPictures})`.mapWith(table.updatedAt);
}

/**
 * The columns that the list of any kind reads, and a way to one English text
 * of a waiting draft. The long texts stay in the database: a list of 120
 * articles needs none of them.
 */
export function listColumns(kind: StatusKind) {
  const { table, address } = tableOf(kind);
  return {
    draftText: (name: string) => sql<string | null>`nullif(${table.draft}->'doc'->${name}->>'en', '')`,
    columns: {
      id: table.id,
      slug: sql<string>`${address}::text`,
      status: table.status,
      version: table.version,
      hasDraft: sql<boolean>`${table.draft} is not null`,
      draftBy: sql<string | null>`${table.draft}->'savedBy'->>'name'`,
      publishedAt: table.publishedAt,
      updatedAt: changedLast(kind),
    },
  };
}

/**
 * Every record of one kind for its list in the Content area: pages by kind,
 * questions in their own order, articles as they were made. Creations and
 * testimonials have lists of their own, which say more of each: `listCreations`
 * and `listTestimonials`. Every signed-in staff member may see it.
 */
export async function listRecords(db: Db, staff: Staff, kind: ListedKind): Promise<StudioRecordRow[]> {
  void staff;
  const { columns: shared, draftText } = listColumns(kind);
  type Shared = Pick<StudioRecordRow, "id" | "slug" | "status" | "version" | "hasDraft" | "publishedAt" | "updatedAt"> & { draftBy: string | null };
  const line = ({ id, slug, status, version, hasDraft, draftBy, publishedAt, updatedAt }: Shared, title: LocalizedText, draftTitle: string | null, topics: string[]): StudioRecordRow => ({
    kind,
    id,
    slug,
    title: (publishedAt === null ? draftTitle : null) ?? title.en,
    topics,
    status,
    version,
    hasDraft,
    ...(draftBy ? { draftBy } : {}),
    publishedAt,
    updatedAt,
  });
  if (kind === "page") {
    const rows = await db.select({ ...shared, title: pages.title, draftTitle: draftText("title"), pageKind: pages.kind }).from(pages).orderBy(asc(pages.kind), asc(pages.slug));
    return rows.map((row) => ({ ...line(row, row.title, row.draftTitle, []), pageKind: row.pageKind }));
  }
  if (kind === "post") {
    const rows = await db
      .select({ ...shared, title: blogPosts.title, draftTitle: draftText("title"), topics: blogPosts.topics, draftTopics: sql<unknown>`${blogPosts.draft}->'doc'->'topics'` })
      .from(blogPosts)
      .orderBy(asc(blogPosts.createdAt), asc(blogPosts.slug));
    return rows.map((row) => line(row, row.title, row.draftTitle, (row.publishedAt === null && z.array(z.string()).safeParse(row.draftTopics).data) || row.topics));
  }
  const rows = await db
    .select({ ...shared, title: faqs.question, draftTitle: draftText("question"), topic: faqs.topic, draftTopic: sql<string | null>`${faqs.draft}->'doc'->>'topic'` })
    .from(faqs)
    .orderBy(asc(faqs.sortOrder), asc(faqs.slug));
  return rows.map((row) => line(row, row.title, row.draftTitle, [(row.publishedAt === null && row.draftTopic) || row.topic || ""].filter(Boolean)));
}

/** The topics in use, in alphabetical order, to choose from: those of the articles or those of the questions. */
export async function listTopics(db: Db, staff: Staff, kind: "post" | "faq"): Promise<string[]> {
  return [...new Set((await listRecords(db, staff, kind)).flatMap((row) => row.topics))].sort((a, b) => a.localeCompare(b));
}

/** The policies a question can be linked to. */
export async function listPolicies(db: Db, staff: Staff): Promise<{ slug: string; title: string }[]> {
  return (await listRecords(db, staff, "page")).filter((row) => row.pageKind === "policy").map(({ slug, title }) => ({ slug, title }));
}

/**
 * Every section of the home page with its words and pictures, for the preview
 * of the whole page. Not in the order of the page, which
 * src/features/home/studio.ts knows. Every signed-in staff member may see it.
 */
export async function getHomeRecords(db: Db, staff: Staff): Promise<StudioRecord<"home">[]> {
  void staff;
  const stored = await rules.home.read(db, undefined);
  const records = homeSectionKeys.map((key) => stored.find((record) => record.id === key) ?? untouchedSection(key));
  return Promise.all(records.map((record) => withPictures(db, "home", record)));
}

/** The latest published versions of a record, newest first. Every signed-in staff member may see them. */
export async function listRecordRevisions(db: Db, staff: Staff, kind: RecordKind, id: string): Promise<RevisionRow[]> {
  void staff;
  return listRevisionsOf(db, entityOf(kind, id));
}

/* -------------------------------------------------------------------------- */
/* New records                                                                 */
/* -------------------------------------------------------------------------- */

/** What a new record with an address needs to get one. `name` is its address when its title has no Latin letters. */
const started = {
  post: { table: blogPosts, folder: folders.post, name: "article" },
  faq: { table: faqs, folder: "/faq/", name: "question" },
  creation: { table: creations, folder: folders.creation, name: "creation" },
} as const;

/**
 * An address part made from a title, that no record has and no old address
 * uses. A number is added when the plain one is taken.
 */
async function freeAddress(db: Db, kind: keyof typeof started, title: string): Promise<string> {
  const { table, folder, name } = started[kind];
  const base = slugify(title).slice(0, contentLimits.slug - 10).replace(/-$/, "") || name;
  const [rows, left] = await db.batch([
    db.select({ slug: table.slug }).from(table).where(like(table.slug, `${base}%`)),
    db.select({ path: redirects.fromPath }).from(redirects).where(like(redirects.fromPath, `${folder}${base}%`)),
  ]);
  const used = new Set([...reservedAddresses, ...rows.map((row) => row.slug), ...left.map((row) => row.path.slice(folder.length))]);
  let slug = base;
  for (let number = 2; used.has(slug); number += 1) slug = `${base}-${number}`;
  return slug;
}

/** Tries again when someone else took the address in the moment between choosing it and saving. */
async function withFreeAddress(db: Db, kind: keyof typeof started, title: string, insert: (slug: string) => Promise<{ id: string; slug: string }[]>): Promise<{ id: string; slug: string }> {
  for (;;) {
    const [created] = await insert(await freeAddress(db, kind, title));
    if (created) return created;
  }
}

/**
 * Starts a new article with its English title. It is a draft with nothing in
 * it yet, so visitors do not see it until the owner publishes it. Every
 * signed-in staff member may start one.
 */
export async function createPost(db: Db, staff: Staff, { title }: { title: string }): Promise<{ id: string; slug: string }> {
  return withFreeAddress(db, "post", title, (slug) =>
    db.insert(blogPosts).values({ slug, title: { en: title }, excerpt: { en: "" }, authorId: staff.id }).onConflictDoNothing().returning({ id: blogPosts.id, slug: blogPosts.slug }),
  );
}

/** Starts a new creation with its English title, as `createPost` does. Visitors never see a draft of one, also not while the site is private. Every signed-in staff member may start one. */
export async function createCreation(db: Db, staff: Staff, { title }: { title: string }): Promise<{ id: string; slug: string }> {
  void staff;
  return withFreeAddress(db, "creation", title, (slug) =>
    db.insert(creations).values({ slug, title: { en: title } }).onConflictDoNothing().returning({ id: creations.id, slug: creations.slug }),
  );
}

/** Starts a new testimonial with what the customer said and their name, as a draft. Where it comes from and the permission are asked for before it is published. Every signed-in staff member may start one. */
export async function createTestimonial(db: Db, staff: Staff, { quote, authorName }: { quote: string; authorName: string }): Promise<{ id: string }> {
  void staff;
  const [created] = await db.insert(testimonials).values({ quote: { en: quote }, authorName, source: "", permission: "" }).returning({ id: testimonials.id });
  return created;
}

export type NewFaq = { question: string; answer?: string; topic?: string; source?: string; policySlug?: string | null };

/**
 * Starts a new question at the end of the list, as a draft. It must say from
 * the start where its answer comes from (`source`), or which policy it rests
 * on (`policy`: there is no such policy). Every signed-in staff member may
 * start one.
 */
export async function createFaq(db: Db, staff: Staff, input: NewFaq): Promise<{ ok: true; id: string; slug: string } | { ok: false; reason: "source" | "policy" }> {
  const source = input.source ?? "";
  const policySlug = input.policySlug || null;
  if (!hasSource({ source, policySlug })) return { ok: false, reason: "source" };
  if (policySlug && !(await listPolicies(db, staff)).some((policy) => policy.slug === policySlug)) return { ok: false, reason: "policy" };
  const last = sql`least((select coalesce(max(${faqs.sortOrder}), -1) + 1 from ${faqs}), ${contentLimits.sortOrder}::integer)`;
  const created = await withFreeAddress(db, "faq", input.question, (slug) =>
    db
      .insert(faqs)
      .values({ slug, question: { en: input.question }, answer: { en: input.answer ?? "" }, topic: input.topic || null, source: source || null, policySlug, sortOrder: last })
      .onConflictDoNothing()
      .returning({ id: faqs.id, slug: faqs.slug }),
  );
  return { ok: true, ...created };
}

/* -------------------------------------------------------------------------- */
/* Drafts                                                                      */
/* -------------------------------------------------------------------------- */

/** Why a guarded write changed nothing: the record is unknown, or someone else saved first. */
async function refusal(db: Db, kind: RecordKind, id: string): Promise<{ ok: false; reason: "unknown" } | Conflict> {
  const { table, key } = tableOf(kind);
  const [row] = await db.select({ version: table.version, draft: table.draft, updatedAt: table.updatedAt }).from(table).where(eq(key, id)).limit(1);
  return row ? conflictOf(db, entityOf(kind, id), row) : { ok: false, reason: "unknown" };
}

/** Sets the draft of a record that is still at the version the person loaded. */
async function setDraft(db: Db, kind: RecordKind, id: string, version: number, draft: DraftEnvelope<unknown> | null, now: Date): Promise<SaveResult> {
  if (!isKnownId(kind, id)) return { ok: false, reason: "unknown" };
  const { table, key } = tableOf(kind);
  const update = db
    .update(table)
    .set({ draft, version: sql`${table.version} + 1`, updatedAt: now })
    .where(and(eq(key, id), eq(table.version, version)))
    .returning({ version: table.version });
  const [saved] = kind === "home" ? (await db.batch([placeHomeSections(db), update]))[1] : await update;
  return saved ? { ok: true, version: saved.version } : refusal(db, kind, id);
}

/**
 * Saves edits as a draft. Visitors see nothing of it until it is published,
 * also when the record is published already. `version` is the one the editor
 * loaded: when someone else has saved since, nothing is written and the
 * answer says who and when. "Save mine anyway" sends the version of the save
 * the person was told about, so it replaces that one and never a newer one
 * they have not heard of. Every signed-in staff member may save drafts.
 */
export async function saveRecordDraft<K extends RecordKind>(db: Db, staff: Staff, kind: K, id: string, version: number, doc: RecordDocs[K], now = new Date()): Promise<SaveResult> {
  if (!isKnownId(kind, id)) return { ok: false, reason: "unknown" };
  const { toKeep } = rules[kind];
  return setDraft(db, kind, id, version, asDraft(toKeep ? toKeep(id, doc) : doc, staff, now), now);
}

/** Throws the unpublished edits away. What visitors see stays as it is. */
export async function discardRecordDraft(db: Db, staff: Staff, kind: RecordKind, id: string, version: number, now = new Date()): Promise<SaveResult> {
  void staff;
  return setDraft(db, kind, id, version, null, now);
}

/**
 * Puts an earlier published version back as the draft. Nothing is published:
 * the owner looks at it and publishes it like any other draft. A picture that
 * has left the library since is left out of it; `leftOut` says how many.
 */
export async function restoreRecord<K extends RecordKind>(db: Db, staff: Staff, kind: K, id: string, revisionId: string, version: number, now = new Date()): Promise<Extract<SaveResult, { ok: false }> | { ok: true; version: number; leftOut: number }> {
  if (!isKnownId(kind, id) || !isUuid(revisionId)) return { ok: false, reason: "unknown" };
  const doc = (await readRevision(db, entityOf(kind, id), revisionId, rules[kind].schema(id))) as RecordDocs[K] | undefined;
  if (!doc) return { ok: false, reason: "unknown" };
  const used = new Set(rules[kind].pictures(id, doc).map((use) => use.mediaId));
  const known = new Set(Object.keys(await libraryOf(db, kind, rules[kind].pictures(id, doc))));
  const gone = [...used].filter((mediaId) => !known.has(mediaId)).length;
  const saved = await saveRecordDraft(db, staff, kind, id, version, gone > 0 ? withoutPictures(doc, known) : doc, now);
  return saved.ok ? { ...saved, leftOut: gone } : saved;
}

/** A document without the pictures that are not in `known`. */
function withoutPictures<Doc extends RecordDocs[RecordKind]>(doc: Doc, known: ReadonlySet<string>): Doc {
  return {
    ...doc,
    ...("body" in doc ? { body: bodyWithout(doc.body, known) } : {}),
    ...("coverId" in doc && doc.coverId && !known.has(doc.coverId) ? { coverId: null } : {}),
    ...("photoId" in doc && doc.photoId && !known.has(doc.photoId) ? { photoId: null } : {}),
    // A creation has a list of them, a section of the home page one in each of its places.
    ...("pictures" in doc ? { pictures: Array.isArray(doc.pictures) ? doc.pictures.filter((id) => known.has(id)) : Object.fromEntries(Object.entries(doc.pictures).map(([key, id]) => [key, id && known.has(id) ? id : null])) } : {}),
  };
}

/* -------------------------------------------------------------------------- */
/* Publishing                                                                  */
/* -------------------------------------------------------------------------- */

/** What stops each of these documents from being published, in the same order. Asks the database once for all of them. */
async function allProblems<K extends RecordKind>(db: Db, kind: K, wanted: { record: Stored<K>; doc: RecordDocs[K] }[], now: Date): Promise<string[][]> {
  const { pictures, pictureProblems, problems, problemsInDatabase } = rules[kind];
  const uses = wanted.map(({ record, doc }) => pictures(record.id, doc));
  const library = await libraryOf(db, kind, uses.flat());
  const more = problemsInDatabase && wanted.length > 0 ? await problemsInDatabase(db, wanted) : [];
  return wanted.map(({ record, doc }, index) => [
    ...problems(record, doc, todayInIndia(now)),
    ...(more[index] ?? []),
    ...(pictureProblems?.(doc, library) ?? []),
    ...uses[index].filter((use) => !library[use.mediaId]).map((use) => `${use.place} is no longer in the library. Choose another one, or take it out.`),
  ]);
}

/**
 * Publishes a record: its draft, or what its own columns hold when there is
 * no draft (a new or hidden record published as it is). Only the owner may.
 *
 * Everything is written in one transaction, so visitors see either the old
 * text or the new one, never a mix. `version` must be the current one:
 * publishing never overwrites someone else's save.
 *
 * `published_at` is the day something was first published, and it stays that
 * day. The journal and the home page sort by it, and an article that was
 * hidden for an afternoon is not a new one. It also says that visitors may
 * know the address, which is why a changed one then leaves a redirect.
 * A policy without a date takes today (in India) as the day it applies from.
 */
export async function publishRecord<K extends RecordKind>(db: Db, staff: Staff, kind: K, id: string, version: number, now = new Date()): Promise<PublishRecordResult> {
  if (staff.role !== "owner") return { ok: false, reason: "forbidden" };
  const record = await readById(db, kind, id);
  if (!record) return { ok: false, reason: "unknown" };
  if (record.version !== version) return refusal(db, kind, id);

  const draft = draftOf(kind, record);
  if (record.draft !== null && !draft) return { ok: false, reason: "invalid", problems: ["The saved draft cannot be read. Save your changes again, or discard the draft."] };
  // A hidden section of the home page stays hidden when its words are published, so there is nothing to do without a draft.
  if (!draft && (kind === "home" || record.status === "published")) return { ok: true, version: record.version, changed: [] };

  const entity = entityOf(kind, id);
  const waiting = draft?.doc ?? record.published;
  const doc = record.pageKind === "policy" && "effectiveOn" in waiting && !waiting.effectiveOn ? { ...waiting, effectiveOn: todayInIndia(now) } : waiting;
  const [[problems], revisionRows] = await Promise.all([allProblems(db, kind, [{ record, doc }], now), anyRevision(db, entity)]);
  if (problems.length > 0) return { ok: false, reason: "invalid", problems };

  // The sections of the home page were on the website before anyone could change them.
  const everPublished = kind === "home" || record.publishedAt !== null;
  const changed = everPublished ? rules[kind].changed(id, record.published, doc) : ["First published"];
  // The first time Studio records a change to something that was already public, it also keeps what was there before.
  const original = everPublished && changed.length > 0 && revisionRows.length === 0;
  const originalAt = new Date(Math.min(record.publishedAt?.getTime() ?? now.getTime(), now.getTime() - 1));
  const pictures = [...new Set(rules[kind].pictures(id, doc).map((use) => use.mediaId))];
  // Stops the batch in the same way as `holdVersion` when a picture has left the library by now, and keeps them all in it until the end.
  // Where only real pictures may stand, the same goes for one that is called a design visualization by now: `updateMedia` waits for the stronger lock.
  const { onlyReal } = rules[kind];
  const present = and(inArray(media.id, pictures), onlyReal && eq(media.visualization, false));
  const holdPictures = pictures.length > 0 ? [db.execute(sql`select 1 / (case when count(*) = ${pictures.length}::integer then 1 else 0 end) as present from (select 1 from ${media} where ${present} ${onlyReal ? sql`for share` : sql`for key share`}) as held`)] : [];
  const { table, key } = tableOf(kind);

  try {
    const results: unknown[] = await db.batch([
      holdVersion(db, table, key, id, table.version, version),
      ...holdPictures,
      ...rules[kind].write(db, record, doc, now),
      ...(original ? [keepRevision(db, entity, { doc: record.published, changed: ["Original"] }, null, originalAt)] : []),
      ...(changed.length > 0 ? [keepRevision(db, entity, { doc, changed }, staff, now)] : []),
    ]);
    const [saved] = results[1 + holdPictures.length] as { version: number }[];
    return { ok: true, version: saved.version, changed, ...(kind === "home" && record.status === "hidden" ? { hidden: true } : {}) };
  } catch (error) {
    if (wasStopped(error)) {
      const refused = await refusal(db, kind, id);
      // The record itself is as it was, so it was a picture that somebody deleted meanwhile, or said something else of.
      const picture = refused.reason === "conflict" && refused.version === version;
      const became = onlyReal ? "deleted from the library, or marked there as a design visualization," : "deleted from the library";
      return picture ? { ok: false, reason: "invalid", problems: [`A picture in it was ${became} just now. Publish again to see which one.`] } : refused;
    }
    // Another record took the address between the check above and the save.
    const taken = { blog_posts_slug_unique: "article", faqs_slug_unique: "question", creations_slug_unique: "creation" }[brokenRule(error) ?? ""];
    if (taken) return { ok: false, reason: "invalid", problems: [addressTaken(taken, "slug" in doc ? doc.slug : "")] };
    throw error;
  }
}

/** One of them: its id, its address (the id again for a testimonial) and its title in English. A testimonial goes by the customer's name, for the screen and never for the activity log. */
type Ticked = { id: string; slug: string; title: string };
/** What became of the ticked records: the ones that changed, and those that could not be published, each with the reasons. */
export type StatusResult = { changed: Ticked[]; refused: (Ticked & { problems: string[] })[] };

const titleOf = (doc: RecordDocs[StatusKind]) => ("question" in doc ? doc.question.en : "authorName" in doc ? doc.authorName : doc.title.en);

/** How many records of a kind there are. Every signed-in staff member may know. */
export async function countRecords(db: Db, staff: Staff, kind: StatusKind): Promise<number> {
  void staff;
  return db.$count(tableOf(kind).table);
}

type StatusOptions = {
  now?: Date;
  /**
   * The version of each ticked record, by its id, as the list showed it.
   * With it, a record that somebody has saved since is not published: the
   * owner has neither seen those words nor been asked about them. Without it
   * the records are published as they are now.
   */
  seen?: ReadonlyMap<string, number>;
};

/**
 * Publishes, hides or returns to draft the ticked records of one kind. Only
 * the owner may. Those that are in that state already are left alone. They go
 * by their ids, because an address may have changed since the list was opened:
 * hiding is the quick way to take a customer's piece off the website, so it
 * must never miss one unnoticed.
 *
 * However many are ticked, those without a saved draft change in one
 * statement. Publishing a record with a saved draft publishes that draft, as
 * its own editor would, one after another: one that fails is named among the
 * refused, and the others go on. Hiding and returning to draft leave a saved
 * draft waiting. So does `"shown"`, which puts hidden records back on the
 * website as they were published before: it is what "Show again" in an editor
 * means, while the draft is published by its own button. A creation or a
 * testimonial whose picture was called a design visualization meanwhile stays
 * hidden and is named among the refused.
 */
export async function setRecordStatus(db: Db, staff: Staff, kind: StatusKind, ids: string[], status: ContentStatus | "shown", { now = new Date(), seen }: StatusOptions = {}): Promise<StatusResult | "forbidden"> {
  if (staff.role !== "owner") return "forbidden";
  const asked = ids.filter(isUuid);
  if (asked.length === 0) return { changed: [], refused: [] };
  const { table, address } = tableOf(kind);
  const ticked = inArray(table.id, asked);
  const title = { page: sql<string>`${pages.title}->>'en'`, post: sql<string>`${blogPosts.title}->>'en'`, faq: sql<string>`${faqs.question}->>'en'`, creation: sql<string>`${creations.title}->>'en'`, testimonial: testimonials.authorName }[kind];
  const shape = { id: table.id, slug: sql<string>`${address}::text`, title };

  if (status !== "published") {
    const hidden = and(eq(table.status, "hidden"), isNotNull(table.publishedAt));
    const isReal = status === "shown" ? realPicturesOnly[kind] : undefined;
    const change = db
      .update(table)
      .set({ status: status === "shown" ? "published" : status, version: sql`${table.version} + 1`, updatedAt: now })
      .where(and(ticked, status === "shown" ? and(hidden, isReal?.shown) : ne(table.status, status)))
      .returning(shape);
    if (!isReal) return { changed: await change, refused: [] };
    // Holds the pictures first, so that none of them is called a design visualization in the same moment.
    const [, changed, left] = await db.batch([db.execute(isReal.hold(ticked)), change, db.select(shape).from(table).where(and(ticked, hidden))]);
    return { changed, refused: left.map((row) => ({ ...row, problems: [isReal.problem] })) };
  }

  const waiting = await readMany(db, kind, and(ticked, or(ne(table.status, "published"), sql`${table.draft} is not null`)));
  const nameOf = (record: Stored<StatusKind>) => titleOf(draftOf(kind, record)?.doc ?? record.published);
  const refuse = (record: Stored<StatusKind>, problems: string[]) => ({ id: record.id, slug: record.slug, title: nameOf(record), problems });
  const isUnseen = (record: Stored<StatusKind>) => seen !== undefined && seen.get(record.id) !== record.version;
  const refused = waiting.filter(isUnseen).map((record) => refuse(record, [savedSince]));
  const known = waiting.filter((record) => !isUnseen(record));

  // What only real pictures may stand in is always published one by one, because `publishRecord` holds on to them.
  const isPlain = (record: Stored<StatusKind>) => record.draft === null && !rules[kind].onlyReal;
  const plain = known.filter(isPlain);
  const problems = await allProblems(db, kind, plain.map((record) => ({ record, doc: record.published })), now);
  refused.push(...plain.flatMap((record, index) => (problems[index].length > 0 ? [refuse(record, problems[index])] : [])));
  const ready = plain.filter((_, index) => problems[index].length === 0);

  const rows =
    ready.length === 0
      ? []
      : await db
          .update(table)
          .set({
            ...publishedNow(table, now),
            // A policy that is published without a date applies from today.
            ...(kind === "page" ? { effectiveOn: sql`case when ${pages.kind} = 'policy' then coalesce(${pages.effectiveOn}, ${todayInIndia(now)}::date) else ${pages.effectiveOn} end` } : {}),
          })
          // Not one that somebody saved a draft of since it was read: that draft has not been looked at.
          .where(and(inArray(table.id, ready.map((record) => record.id)), isNull(table.draft), ne(table.status, "published")))
          .returning(shape);
  const changed = [...rows];

  refused.push(...ready.filter((record) => !changed.some((row) => row.id === record.id)).map((record) => refuse(record, [savedJustNow])));
  for (const record of known.filter((item) => !isPlain(item))) {
    const result = await publishRecord(db, staff, kind, record.id, record.version, now).catch((error: unknown) => {
      // What was published before this one is on the website by now, so the rest must still be told about it.
      logFailure(`The ${kind} ${record.id} could not be published`, error);
      return undefined;
    });
    if (result?.ok) changed.push({ id: record.id, slug: record.slug, title: nameOf(record) });
    else refused.push(refuse(record, !result ? [notJustNow] : result.reason === "invalid" ? result.problems : [savedJustNow]));
  }
  return { changed, refused };
}

/**
 * What showing a hidden creation or testimonial again has to look at: while
 * it was hidden, the owner could call one of its pictures a design
 * visualization. `hold` keeps the pictures as they are until the end, and
 * `shown` is true in the database for a record whose pictures are all real.
 */
const realPicturesOnly: Partial<Record<StatusKind, { hold: (ticked: SQL) => SQL; shown: SQL; problem: string }>> = {
  creation: {
    hold: (ticked) => sql`select 1 from ${media} where ${media.id} in (select ${creationImages.mediaId} from ${creationImages} inner join ${creations} on ${creations.id} = ${creationImages.creationId} where ${ticked}) for share`,
    shown: sql`not exists (select 1 from ${creationImages} inner join ${media} on ${media.id} = ${creationImages.mediaId} where ${creationImages.creationId} = ${creations.id} and ${media.visualization})`,
    problem: "One of its pictures is called a design visualization in the library now. Take that picture out of it, then publish it.",
  },
  testimonial: {
    hold: (ticked) => sql`select 1 from ${media} where ${media.id} in (select ${testimonials.photoId} from ${testimonials} where ${ticked}) for share`,
    shown: sql`not exists (select 1 from ${media} where ${media.id} = ${testimonials.photoId} and ${media.visualization})`,
    problem: "The customer's photo is called a design visualization in the library now. Take the photo out of it, then publish it.",
  },
};

const savedSince = "It was changed after you opened this list. Open it and look at it before you publish it.";
const notJustNow = "It could not be published just now. Please try again.";
const savedJustNow = "Somebody saved it just now. Open it and look at it again.";
const readMany = <K extends StatusKind>(db: Db, kind: K, where: SQL | undefined): Promise<Stored<K>[]> => rules[kind].read(db, where);

/* -------------------------------------------------------------------------- */
/* Deleting a question                                                         */
/* -------------------------------------------------------------------------- */

/** What the history calls the last text of a deleted question, and the draft that was waiting. `listDeletedFaqs` finds them by it. */
const deletedLabel = "Deleted";
const waitingLabel = "Draft that was not published";

/**
 * Deletes a question for good. Only the owner may. Its last text goes into
 * the history, and a draft that was waiting as well, so it can be written
 * again by hand (`listDeletedFaqs`). The activity log says who deleted it:
 * that line is written with the deletion, or the question stays. Pages and
 * articles are never deleted, only hidden.
 */
export async function deleteFaq(db: Db, staff: Staff, id: string, now = new Date()): Promise<{ ok: true; question: string; slug: string } | { ok: false; reason: "forbidden" | "unknown" | "busy" }> {
  if (staff.role !== "owner") return { ok: false, reason: "forbidden" };
  // Somebody may save the question in the same moment. Then it is read once more, so that what is kept is its last text.
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const record = await readById(db, "faq", id);
    if (!record) return { ok: false, reason: "unknown" };
    const entity = entityOf("faq", id);
    const draft = draftOf("faq", record);
    const question = titleOf(record.publishedAt === null && draft ? draft.doc : record.published);
    try {
      await db.batch([
        holdVersion(db, faqs, faqs.id, id, faqs.version, record.version),
        ...(draft ? [keepRevision(db, entity, { doc: draft.doc, changed: [deletedLabel, waitingLabel] }, staff, now)] : []),
        keepRevision(db, entity, { doc: record.published, changed: [deletedLabel] }, staff, now),
        db.insert(activityLog).values({ staffId: staff.id, staffName: staff.name, action: "faq.delete", summary: `Deleted the question "${question}" (${record.slug})`, entityType: "faq", entityId: id, createdAt: now }),
        db.delete(faqs).where(eq(faqs.id, id)),
      ]);
      return { ok: true, question, slug: record.slug };
    } catch (error) {
      if (!wasStopped(error)) throw error;
    }
  }
  return { ok: false, reason: "busy" };
}

/** A question that was deleted, as it last read. */
export type DeletedFaq = {
  id: string;
  deletedAt: Date;
  /** Who deleted it. Empty when that account is gone. */
  deletedBy: string;
  /** What its record held: the published text, or that of a question that was never published. */
  doc: FaqDoc;
  /** The draft that was waiting at the time. */
  draft?: FaqDoc;
};

/** The most versions of deleted questions that are read: a question has one or two. */
const deletedShown = 200;

/** The questions that were deleted, the last one first, so that one can be written again by hand. Only the owner may read them: to anyone else there are none. */
export async function listDeletedFaqs(db: Db, staff: Staff): Promise<DeletedFaq[]> {
  if (staff.role !== "owner") return [];
  const rows = await db
    .select({ id: revisions.entityId, deletedAt: revisions.createdAt, deletedBy: staffTable.name, snapshot: revisions.snapshot })
    .from(revisions)
    .leftJoin(staffTable, eq(revisions.staffId, staffTable.id))
    .where(and(eq(revisions.entityType, "faq"), sql`${revisions.snapshot}->'changed' @> ${JSON.stringify([deletedLabel])}::jsonb`))
    .orderBy(desc(revisions.createdAt), asc(revisions.entityId))
    .limit(deletedShown);
  const read = rows.flatMap(({ snapshot, deletedBy, ...row }) => {
    const { data } = z.object({ doc: faqDocSchema, changed: z.array(z.string()) }).safeParse(snapshot);
    return data ? [{ ...row, deletedBy: deletedBy ?? "", doc: data.doc, isDraft: data.changed.includes(waitingLabel) }] : [];
  });
  return read.filter((row) => !row.isDraft).map(({ id, deletedAt, deletedBy, doc }) => {
    const draft = read.find((row) => row.isDraft && row.id === id)?.doc;
    return { id, deletedAt, deletedBy, doc, ...(draft ? { draft } : {}) };
  });
}

/* -------------------------------------------------------------------------- */
/* Creations and testimonials: their order, and a permission taken back        */
/* -------------------------------------------------------------------------- */

/**
 * Puts the published creations or testimonials in a new order, which visitors
 * see at once. Only the owner may. `order` holds the id of every published
 * one, first to last; `unknown` means that the list is out of date. One that
 * is published later stands above them until it is moved as well. The order
 * is no part of the document, so `version` stays as it is.
 */
export async function arrangeRecords(db: Db, staff: Staff, kind: ConsentKind, order: string[]): Promise<"done" | "forbidden" | "unknown"> {
  if (staff.role !== "owner") return "forbidden";
  const { table } = tableOf(kind);
  const now = await db.select({ id: table.id }).from(table).where(eq(table.status, "published"));
  if (order.length === 0 || !sameMembers(order, now.map((row) => row.id))) return "unknown";
  await placeInOrder(db, table, table.id, order);
  return "done";
}

/** How the activity log names such a record. What follows `the creation "` is its title, which may hold a customer's name; a testimonial's line never holds one. */
const loggedAs = { creation: { mark: `the creation "`, plain: "a creation" }, testimonial: { mark: "a testimonial", plain: "a testimonial" } } as const;

/** What the activity log calls a creation or a testimonial. Use it for every line about one, so that `deleteForGood` finds the title and takes it out. */
export const logName = (kind: ConsentKind, title: string) => (kind === "creation" ? `${loggedAs.creation.mark}${title || "without a title"}"` : loggedAs.testimonial.plain);

/**
 * Writes the activity line of a change to a creation or a testimonial. Like
 * `logActivity` it never fails. But it writes nothing once the record is
 * deleted: a line that came a moment late would bring a customer's name back.
 */
export async function logConsentRecord(db: Db, by: Staff, kind: ConsentKind, id: string, action: string, summary: string): Promise<void> {
  const { table } = tableOf(kind);
  try {
    await db.execute(sql`
      insert into ${activityLog} (staff_id, staff_name, action, summary, entity_type, entity_id)
      select ${by.id}::uuid, ${by.name}, ${action}, ${summary}, ${kind}, held.id::text from (select ${table.id} from ${table} where ${table.id} = ${id} for key share) as held`);
  } catch (error) {
    logFailure(`The activity line for ${action} could not be written`, error);
  }
}

/**
 * Deletes a creation or a testimonial for good, whatever its status, because
 * the customer took the permission back. Only the owner may. Unlike a deleted
 * question nothing of it is kept: the record, its waiting draft, its list of
 * pictures, its whole history and its old addresses go together, and the
 * earlier lines of the activity log about it keep who, when and what was done
 * but lose the title. The log says that one was deleted, without a name. If
 * any part fails, nothing is deleted. The pictures stay in the library.
 */
export async function deleteForGood(db: Db, staff: Staff, kind: ConsentKind, id: string, now = new Date()): Promise<{ ok: true } | { ok: false; reason: "forbidden" | "unknown" }> {
  if (staff.role !== "owner") return { ok: false, reason: "forbidden" };
  if (!isUuid(id)) return { ok: false, reason: "unknown" };
  const { table } = tableOf(kind);
  const { mark, plain } = loggedAs[kind];
  const about = (log: typeof activityLog | typeof revisions) => and(eq(log.entityType, kind), eq(log.entityId, id));
  const path = sql`(select ${folders.creation} || ${creations.slug} from ${creations} where ${creations.id} = ${id})`;
  try {
    await db.batch([
      // Holds the record until the end, so that nobody saves it meanwhile, and stops everything (a division by zero) when it is gone.
      db.execute(sql`select 1 / count(*) as present from (select 1 from ${table} where ${table.id} = ${id} for update) as held`),
      db
        .update(activityLog)
        // The words before the title are the site's own. A line written in any other way keeps nothing but what it is about.
        .set({ summary: sql`case when position(${mark} in ${activityLog.summary}) > 0 then split_part(${activityLog.summary}, ${mark}, 1) else 'Changed ' end || ${`${plain} (deleted since)`}` })
        .where(about(activityLog)),
      db.delete(revisions).where(about(revisions)),
      // Read from the record itself, so that an address it was given a moment ago counts as well.
      ...(kind === "creation" ? [db.delete(redirects).where(or(eq(redirects.toPath, path), eq(redirects.fromPath, path)))] : []),
      db.insert(activityLog).values({ staffId: staff.id, staffName: staff.name, action: `${kind}.delete`, summary: `Deleted ${plain}`, entityType: kind, entityId: id, createdAt: now }),
      db.delete(table).where(eq(table.id, id)),
    ]);
    return { ok: true };
  } catch (error) {
    if (wasStopped(error)) return { ok: false, reason: "unknown" };
    throw error;
  }
}
