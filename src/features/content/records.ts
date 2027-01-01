import { and, asc, desc, eq, inArray, isNotNull, isNull, like, ne, or, sql, type SQL } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import type { PgColumn } from "drizzle-orm/pg-core";
import { z } from "zod";
import type { Db } from "@/db/client";
import { activityLog, blogPosts, faqs, homeSections, media, pages, redirects, revisions, staff as staffTable, type ContentStatus, type LocalizedText } from "@/db/schema";
import { anyRevision, asDraft, brokenRule, conflictOf, holdVersion, keepRevision, leadOn, listRevisionsOf, readRevision, type Entity } from "@/features/editing/store";
import type { Conflict, DraftEnvelope, RevisionRow, SaveResult } from "@/features/editing/types";
import { changedSectionParts, firstPlaceOf, fullSectionDoc, homeSectionKeys, homeSectionDefs, homeSectionSchema, isHomeSectionKey, onlyChangedWords, savedSectionDoc, sectionProblems, type HomeSectionDoc, type HomeSectionKey } from "@/features/home/sections";
import { todayInIndia } from "@/features/orders/schema";
import { isUuid } from "@/features/products/doc";
import { slugify } from "@/features/products/types";
import type { Staff } from "@/features/staff/store";
import { languageName, locales } from "@/i18n/config";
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
 * articles, questions and the sections of the home page. They are edited in
 * the same way (a draft, a preview, publishing by the owner, a history, a
 * warning for the second of two editors), so there is one set of functions,
 * and `rules` below says what is different about each kind.
 */

/** The document of each kind. */
export type RecordDocs = { page: PageDoc; post: PostDoc; faq: FaqDoc; home: HomeSectionDoc };
export type RecordKind = keyof RecordDocs;
/** The kinds that are kept in a list, each with an address and a status of its own. */
export type ListedKind = Exclude<RecordKind, "home">;

/** One record, for its editor and its preview. */
export type StudioRecord<K extends RecordKind = RecordKind> = {
  kind: K;
  /** What the actions ask for: the database id, or the key of a section of the home page. */
  id: string;
  /** The address part of a page, an article or a question as the record holds it. The key of a section. */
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
  pictures: DocPictures;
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
  problems: (record: Stored<K>, doc: RecordDocs[K]) => string[];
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
const publishedNow = (table: typeof pages | typeof blogPosts | typeof faqs, now: Date) => ({
  status: "published" as const,
  draft: null,
  version: sql`${table.version} + 1`,
  publishedAt: sql`coalesce(${table.publishedAt}, ${now.toISOString()}::timestamptz)`,
  updatedAt: now,
});

const articlePath = (slug: string) => `/journal/${slug}`;
const addressTaken = (what: string, slug: string) => `Another ${what} already uses the address "${slug}". Choose a different address.`;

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
    problemsInDatabase: async (db, wanted) => {
      const moved = wanted.filter(({ record, doc }) => doc.slug !== record.slug);
      if (moved.length === 0) return wanted.map(() => []);
      const slugs = moved.map(({ doc }) => doc.slug);
      const [taken, left] = await db.batch([
        db.select({ id: blogPosts.id, slug: blogPosts.slug }).from(blogPosts).where(inArray(blogPosts.slug, slugs)),
        db.select({ from: redirects.fromPath, to: redirects.toPath }).from(redirects).where(inArray(redirects.fromPath, slugs.map(articlePath))),
      ]);
      return wanted.map(({ record, doc }) => {
        if (taken.some((post) => post.slug === doc.slug && post.id !== record.id)) return [addressTaken("article", doc.slug)];
        // An address this article had before may be taken back. One that leads to another article must go on doing so.
        const elsewhere = left.some((redirect) => redirect.from === articlePath(doc.slug) && redirect.to !== articlePath(record.slug));
        return elsewhere ? [`Another article had the address "${doc.slug}" before, and links to it still lead there. Choose a different address.`] : [];
      });
    },
    changed: (_, before, after) => changedPostParts(before, after),
    write: (db, record, doc, now) => {
      const [oldPath, newPath] = [articlePath(record.slug), articlePath(doc.slug)];
      return [
        db
          .update(blogPosts)
          .set({ slug: doc.slug, title: doc.title, excerpt: doc.excerpt, body: doc.body, topics: doc.topics, coverId: doc.coverId, ...publishedNow(blogPosts, now) })
          .where(eq(blogPosts.id, record.id))
          .returning({ version: blogPosts.version }),
        // Nothing may lead away from the address this article is published at.
        db.delete(redirects).where(eq(redirects.fromPath, newPath)),
        // An address visitors may know keeps working: it, and every older address that led to it, lead to the new one.
        ...(record.publishedAt !== null && oldPath !== newPath ? leadOn(db, oldPath, newPath) : []),
      ];
    },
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

/** The key of a section. Only keys that were checked before get here. */
function keyOf(id: string) {
  if (!isHomeSectionKey(id)) throw new Error(`The home page has no section "${id}".`);
  return id;
}

/** The table of a kind and the column its `id` is looked up in. All four have `draft`, `version` and `updated_at`, which is all that the shared functions touch. */
function tableOf(kind: RecordKind): { table: typeof pages; key: PgColumn } {
  if (kind === "home") return { table: homeSections as unknown as typeof pages, key: homeSections.key };
  const table = { page: pages, post: blogPosts, faq: faqs }[kind] as typeof pages;
  return { table, key: table.id };
}

const entityOf = (kind: RecordKind, id: string): Entity => ({ type: kind, id });
const isKnownId = (kind: RecordKind, id: string) => (kind === "home" ? isHomeSectionKey(id) : isUuid(id));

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
 * the home page by its key), or nothing when there is none. An article is
 * also found by an address it had before, so an old link into Studio still
 * opens it. Every signed-in staff member may open it.
 */
export async function getStudioRecord<K extends RecordKind>(db: Db, staff: Staff, kind: K, slug: string): Promise<StudioRecord<K> | undefined> {
  void staff;
  const by = kind === "home" ? homeSections.key : tableOf(kind).table.slug;
  let record = await readOne(db, kind, by, slug);
  if (!record && kind === "post") {
    const [moved] = await db.select({ to: redirects.toPath }).from(redirects).where(eq(redirects.fromPath, articlePath(slug))).limit(1);
    if (moved) record = await readOne(db, kind, by, moved.to.slice(articlePath("").length));
  }
  return record && withPictures(db, kind, record);
}

/** As `getStudioRecord`, by the id that the actions use. */
export async function recordById<K extends RecordKind>(db: Db, staff: Staff, kind: K, id: string): Promise<StudioRecord<K> | undefined> {
  void staff;
  const record = await readById(db, kind, id);
  return record && withPictures(db, kind, record);
}

async function withPictures<K extends RecordKind>(db: Db, kind: K, record: Stored<K>): Promise<StudioRecord<K>> {
  const draft = draftOf(kind, record);
  const used = [record.published, ...(draft ? [draft.doc] : [])].flatMap((doc) => rules[kind].pictures(record.id, doc));
  const pictures = await loadPictures(db, used.map((use) => use.mediaId));
  return { ...record, kind, draft, ...(record.draft !== null && !draft ? { unreadableDraft: true } : {}), pictures };
}

/** Every record of one kind for its list in Studio: pages by kind, questions in their own order, articles as they were made. Every signed-in staff member may see it. */
export async function listRecords(db: Db, staff: Staff, kind: ListedKind): Promise<StudioRecordRow[]> {
  void staff;
  // The long texts stay in the database: a list of 120 articles needs none of them.
  const { table } = tableOf(kind);
  const draftText = (name: string) => sql<string | null>`nullif(${table.draft}->'doc'->${name}->>'en', '')`;
  const shared = {
    id: table.id,
    slug: table.slug,
    status: table.status,
    version: table.version,
    hasDraft: sql<boolean>`${table.draft} is not null`,
    draftBy: sql<string | null>`${table.draft}->'savedBy'->>'name'`,
    publishedAt: table.publishedAt,
    updatedAt: table.updatedAt,
  };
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
/* New articles and questions                                                  */
/* -------------------------------------------------------------------------- */

/**
 * An address part made from a title, that no record has and no old address
 * uses. A number is added when the plain one is taken.
 */
async function freeAddress(db: Db, kind: "post" | "faq", title: string): Promise<string> {
  const table = kind === "post" ? blogPosts : faqs;
  const folder = kind === "post" ? "/journal/" : "/faq/";
  const base = slugify(title).slice(0, contentLimits.slug - 10).replace(/-$/, "") || (kind === "post" ? "article" : "question");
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
async function withFreeAddress(db: Db, kind: "post" | "faq", title: string, insert: (slug: string) => Promise<{ id: string; slug: string }[]>): Promise<{ id: string; slug: string }> {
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
  const known = new Set(Object.keys(await loadPictures(db, [...used])));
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
    ...("pictures" in doc ? { pictures: Object.fromEntries(Object.entries(doc.pictures).map(([key, id]) => [key, id && known.has(id) ? id : null])) } : {}),
  };
}

/* -------------------------------------------------------------------------- */
/* Publishing                                                                  */
/* -------------------------------------------------------------------------- */

/** What stops each of these documents from being published, in the same order. Asks the database once for all of them. */
async function allProblems<K extends RecordKind>(db: Db, kind: K, wanted: { record: Stored<K>; doc: RecordDocs[K] }[]): Promise<string[][]> {
  const { pictures, problems, problemsInDatabase } = rules[kind];
  const uses = wanted.map(({ record, doc }) => pictures(record.id, doc));
  const known = new Set(Object.keys(await loadPictures(db, uses.flat().map((use) => use.mediaId))));
  const more = problemsInDatabase && wanted.length > 0 ? await problemsInDatabase(db, wanted) : [];
  return wanted.map(({ record, doc }, index) => [
    ...problems(record, doc),
    ...(more[index] ?? []),
    ...uses[index].filter((use) => !known.has(use.mediaId)).map((use) => `${use.place} is no longer in the library. Choose another one, or take it out.`),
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
  const [[problems], revisionRows] = await Promise.all([allProblems(db, kind, [{ record, doc }]), anyRevision(db, entity)]);
  if (problems.length > 0) return { ok: false, reason: "invalid", problems };

  // The sections of the home page were on the website before anyone could change them.
  const everPublished = kind === "home" || record.publishedAt !== null;
  const changed = everPublished ? rules[kind].changed(id, record.published, doc) : ["First published"];
  // The first time Studio records a change to something that was already public, it also keeps what was there before.
  const original = everPublished && changed.length > 0 && revisionRows.length === 0;
  const originalAt = new Date(Math.min(record.publishedAt?.getTime() ?? now.getTime(), now.getTime() - 1));
  const pictures = [...new Set(rules[kind].pictures(id, doc).map((use) => use.mediaId))];
  // Stops the batch in the same way as `holdVersion` when a picture has left the library by now, and keeps them all in it until the end.
  const holdPictures = pictures.length > 0 ? [db.execute(sql`select 1 / (case when count(*) = ${pictures.length}::integer then 1 else 0 end) as present from (select 1 from ${media} where ${inArray(media.id, pictures)} for key share) as held`)] : [];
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
      // The record itself is as it was, so it was a picture that somebody deleted meanwhile.
      const picture = refused.reason === "conflict" && refused.version === version;
      return picture ? { ok: false, reason: "invalid", problems: ["A picture in it was deleted from the library just now. Publish again to see which one."] } : refused;
    }
    // Another record took the address between the check above and the save.
    const rule = brokenRule(error);
    if (rule === "blog_posts_slug_unique" || rule === "faqs_slug_unique") return { ok: false, reason: "invalid", problems: [addressTaken(kind === "post" ? "article" : "question", "slug" in doc ? doc.slug : "")] };
    throw error;
  }
}

/** What became of the ticked records: the ones that changed, and those that could not be published, each with the reasons. Titles are in English. */
export type StatusResult = { changed: { id: string; slug: string; title: string }[]; refused: { slug: string; title: string; problems: string[] }[] };

const titleOf = (doc: RecordDocs[ListedKind]) => ("question" in doc ? doc.question.en : doc.title.en);

/** How many records of a kind there are. Every signed-in staff member may know. */
export async function countRecords(db: Db, staff: Staff, kind: ListedKind): Promise<number> {
  void staff;
  return db.$count(tableOf(kind).table);
}

type StatusOptions = {
  now?: Date;
  /**
   * The version of each ticked record, by its address, as the list showed it.
   * With it, a record that somebody has saved since is not published: the
   * owner has neither seen those words nor been asked about them. Without it
   * the records are published as they are now.
   */
  seen?: ReadonlyMap<string, number>;
};

/**
 * Publishes, hides or returns to draft the ticked records of one kind, by
 * their addresses. Only the owner may. Those that are in that state already
 * are left alone.
 *
 * However many are ticked, those without a saved draft change in one
 * statement. Publishing a record with a saved draft publishes that draft, as
 * its own editor would, one after another: one that fails is named among the
 * refused, and the others go on. Hiding and returning to draft leave a saved
 * draft waiting. So does `"shown"`, which puts hidden records back on the
 * website as they were published before: it is what "Show again" in an editor
 * means, while the draft is published by its own button.
 */
export async function setRecordStatus(db: Db, staff: Staff, kind: ListedKind, slugs: string[], status: ContentStatus | "shown", { now = new Date(), seen }: StatusOptions = {}): Promise<StatusResult | "forbidden"> {
  if (staff.role !== "owner") return "forbidden";
  if (slugs.length === 0) return { changed: [], refused: [] };
  const { table } = tableOf(kind);
  const title = (kind === "faq" ? faqs.question : table.title) as typeof pages.title;
  const ticked = inArray(table.slug, slugs);
  const shape = { id: table.id, slug: table.slug, title };
  const named = (rows: { id: string; slug: string; title: LocalizedText }[]) => rows.map((row) => ({ ...row, title: row.title.en }));

  if (status !== "published") {
    const rows = await db
      .update(table)
      .set({ status: status === "shown" ? "published" : status, version: sql`${table.version} + 1`, updatedAt: now })
      .where(and(ticked, status === "shown" ? and(eq(table.status, "hidden"), isNotNull(table.publishedAt)) : ne(table.status, status)))
      .returning(shape);
    return { changed: named(rows), refused: [] };
  }

  const waiting = await readMany(db, kind, and(ticked, or(ne(table.status, "published"), sql`${table.draft} is not null`)));
  const nameOf = (record: Stored<ListedKind>) => titleOf(draftOf(kind, record)?.doc ?? record.published);
  const refuse = (record: Stored<ListedKind>, problems: string[]) => ({ slug: record.slug, title: nameOf(record), problems });
  const isUnseen = (record: Stored<ListedKind>) => seen !== undefined && seen.get(record.slug) !== record.version;
  const refused = waiting.filter(isUnseen).map((record) => refuse(record, [savedSince]));
  const known = waiting.filter((record) => !isUnseen(record));

  const plain = known.filter((record) => record.draft === null);
  const problems = await allProblems(db, kind, plain.map((record) => ({ record, doc: record.published })));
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
  const changed = named(rows);

  refused.push(...ready.filter((record) => !changed.some((row) => row.id === record.id)).map((record) => refuse(record, [savedJustNow])));
  for (const record of known.filter((item) => item.draft !== null)) {
    const result = await publishRecord(db, staff, kind, record.id, record.version, now).catch((error: unknown) => {
      // What was published before this one is on the website by now, so the rest must still be told about it.
      console.error(`The ${kind} ${record.slug} could not be published`, error);
      return undefined;
    });
    if (result?.ok) changed.push({ id: record.id, slug: record.slug, title: nameOf(record) });
    else refused.push(refuse(record, !result ? [notJustNow] : result.reason === "invalid" ? result.problems : [savedJustNow]));
  }
  return { changed, refused };
}

const savedSince = "It was changed after you opened this list. Open it and look at it before you publish it.";
const notJustNow = "It could not be published just now. Please try again.";
const savedJustNow = "Somebody saved it just now. Open it and look at it again.";
const readMany = <K extends ListedKind>(db: Db, kind: K, where: SQL | undefined): Promise<Stored<K>[]> => rules[kind].read(db, where);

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
