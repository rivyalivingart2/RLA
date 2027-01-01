import { asc, eq, inArray, like, sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { blogPosts, faqs, media, pages, redirects, type ContentStatus, type LocalizedText } from "@/db/schema";
import type { MovedAddress } from "@/features/products/catalogue";
import { docPicture, emptyDoc, isEmptyDoc, mediaIdsOf, storedDoc } from "./rich-doc";
import type { DocPictures, Faq, Page, Post, PostSummary } from "./types";

type Database = PgDatabase<PgQueryResultHKT, Record<string, unknown>>;
type StoredBody = Partial<Record<"en" | "hi" | "gu", unknown>>;

/*
 * Reads the written content from the database, every status included, as it is
 * published: a saved draft is not in it. Works with any Postgres driver.
 *
 * Every query names its columns. A draft waiting in Studio can be as large as
 * the text itself, and what is read here counts towards the traffic the free
 * database plan allows (docs/HOSTING.md, "Traffic").
 */

/** The library's pictures with these ids, for a text that shows them. One that is not in the library any more, or that cannot be shown, is left out. */
export async function loadPictures(db: Database, ids: string[]): Promise<DocPictures> {
  if (ids.length === 0) return {};
  const rows = await db.select().from(media).where(inArray(media.id, [...new Set(ids)]));
  return Object.fromEntries(
    rows.flatMap((row) => {
      const picture = row.kind === "image" && docPicture(row);
      return picture ? [[row.id, picture]] : [];
    }),
  );
}

/** A long text in each language that has one. */
function written(stored: unknown): Pick<Post, "body" | "bodyIn"> {
  const { en, hi, gu } = (stored ?? {}) as StoredBody;
  const own = (value: unknown) => {
    const doc = value ? storedDoc(value) : emptyDoc;
    return isEmptyDoc(doc) ? undefined : doc;
  };
  const [hindi, gujarati] = [own(hi), own(gu)];
  return { body: storedDoc(en), ...(hindi || gujarati ? { bodyIn: { ...(hindi ? { hi: hindi } : {}), ...(gujarati ? { gu: gujarati } : {}) } } : {}) };
}

/** The ids of the pictures in a long text, in every language. */
const picturesIn = ({ body, bodyIn }: Pick<Post, "body" | "bodyIn">) => [body, bodyIn?.hi, bodyIn?.gu].flatMap((doc) => (doc ? mediaIdsOf(doc) : []));
/** The pictures of one text, out of those of all. */
const only = (pictures: DocPictures, ids: string[]) => (ids.length > 0 ? { pictures: Object.fromEntries(ids.flatMap((id) => (pictures[id] ? [[id, pictures[id]]] : []))) } : {});

/** The questions in the order of their list. Where an answer comes from is for staff only, so it is not among them. */
export async function loadFaqs(db: Database): Promise<Faq[]> {
  const rows = await db
    .select({ slug: faqs.slug, question: faqs.question, answer: faqs.answer, topic: faqs.topic, policySlug: faqs.policySlug, status: faqs.status })
    .from(faqs)
    .orderBy(asc(faqs.sortOrder), asc(faqs.slug));
  return rows.map((row) => ({ ...row, topic: row.topic ?? undefined, policySlug: row.policySlug ?? undefined }));
}

/** What a list needs of an article. */
const postColumns = { slug: blogPosts.slug, title: blogPosts.title, excerpt: blogPosts.excerpt, topics: blogPosts.topics, coverId: blogPosts.coverId, publishedAt: blogPosts.publishedAt, status: blogPosts.status };
const summaryOf = (row: { slug: string; title: LocalizedText; excerpt: LocalizedText | null; topics: string[]; coverId: string | null; publishedAt: Date | null; status: ContentStatus }, pictures: DocPictures): PostSummary => ({
  slug: row.slug,
  title: row.title,
  excerpt: row.excerpt ?? { en: "" },
  topics: row.topics,
  ...(row.coverId && pictures[row.coverId] ? { cover: pictures[row.coverId] } : {}),
  ...(row.publishedAt ? { publishedAt: row.publishedAt.toISOString() } : {}),
  status: row.status,
});

/**
 * The articles that have an English text to read, without it: the one
 * published last first, then those that were never published in the order
 * they were made. The texts stay in the database, which is asked only
 * whether there is one: the same question as `hasText`.
 */
export async function loadPostList(db: Database): Promise<PostSummary[]> {
  const somethingToRead = sql`jsonb_path_exists(${blogPosts.body}, '$.en.** ? ((@.type == "text" && @.text like_regex "[^[:space:]]") || (@.type == "picture" && exists (@.attrs.mediaId)))')`;
  const rows = await db.select(postColumns).from(blogPosts).where(somethingToRead).orderBy(sql`${blogPosts.publishedAt} desc nulls last`, asc(blogPosts.createdAt), asc(blogPosts.slug));
  const pictures = await loadPictures(db, rows.flatMap((row) => row.coverId ?? []));
  return rows.map((row) => summaryOf(row, pictures));
}

/** One article with its text and its pictures, or nothing when there is none at this address. */
export async function loadPost(db: Database, slug: string): Promise<Post | undefined> {
  const [row] = await db.select({ ...postColumns, body: blogPosts.body }).from(blogPosts).where(eq(blogPosts.slug, slug)).limit(1);
  if (!row) return undefined;
  const text = written(row.body);
  const inside = picturesIn(text);
  const pictures = await loadPictures(db, [...(row.coverId ? [row.coverId] : []), ...inside]);
  return { ...summaryOf(row, pictures), ...text, ...only(pictures, inside) };
}

export async function loadPages(db: Database): Promise<Page[]> {
  const rows = await db.select({ slug: pages.slug, kind: pages.kind, title: pages.title, body: pages.body, effectiveOn: pages.effectiveOn, status: pages.status }).from(pages).orderBy(asc(pages.slug));
  const texts = rows.map((row) => written(row.body));
  const pictures = await loadPictures(db, texts.flatMap(picturesIn));
  return rows.map((row, index) => ({
    slug: row.slug,
    kind: row.kind,
    title: row.title,
    ...texts[index],
    ...only(pictures, picturesIn(texts[index])),
    effectiveOn: row.effectiveOn ?? undefined,
    status: row.status,
  }));
}

/** Where each article address that is no longer used leads now, without the language part, as `loadMovedAddresses` does for products. */
export async function loadMovedPosts(db: Database): Promise<Record<string, MovedAddress>> {
  const rows = await db.select().from(redirects).where(like(redirects.fromPath, "/journal/%"));
  return Object.fromEntries(rows.map((row) => [row.fromPath, { to: row.toPath, permanent: row.permanent }]));
}

/** True when a policy, an information page or an article has an English text to read. One that was only started in Studio has none. */
export const hasText = (row: Pick<Post, "body">) => !isEmptyDoc(row.body);
