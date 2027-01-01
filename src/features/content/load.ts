import { asc, inArray, like, sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { blogPosts, faqs, media, pages, redirects } from "@/db/schema";
import type { MovedAddress } from "@/features/products/catalogue";
import { docPicture, emptyDoc, isEmptyDoc, mediaIdsOf } from "./rich-doc";
import type { DocPictures, Faq, Page, Post, RichDoc } from "./types";

type Database = PgDatabase<PgQueryResultHKT, Record<string, unknown>>;
type StoredBody = Partial<Record<"en" | "hi" | "gu", unknown>>;

/*
 * Reads the written content from the database, every status included, as it is
 * published: a saved draft is not in it. Works with any Postgres driver.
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
function written({ en, hi, gu }: StoredBody): Pick<Post, "body" | "bodyIn"> {
  const own = (doc: unknown) => (doc && !isEmptyDoc(doc as RichDoc) ? (doc as RichDoc) : undefined);
  const [hindi, gujarati] = [own(hi), own(gu)];
  return { body: (en as RichDoc | undefined) ?? emptyDoc, ...(hindi || gujarati ? { bodyIn: { ...(hindi ? { hi: hindi } : {}), ...(gujarati ? { gu: gujarati } : {}) } } : {}) };
}

/** The ids of the pictures in a long text, in every language. */
const picturesIn = ({ body, bodyIn }: Pick<Post, "body" | "bodyIn">) => [body, bodyIn?.hi, bodyIn?.gu].flatMap((doc) => (doc ? mediaIdsOf(doc) : []));
/** The pictures of one text, out of those of all. */
const only = (pictures: DocPictures, ids: string[]) => (ids.length > 0 ? { pictures: Object.fromEntries(ids.flatMap((id) => (pictures[id] ? [[id, pictures[id]]] : []))) } : {});

export async function loadFaqs(db: Database): Promise<Faq[]> {
  const rows = await db.select().from(faqs).orderBy(asc(faqs.sortOrder), asc(faqs.slug));
  return rows.map((row) => ({
    slug: row.slug,
    question: row.question,
    answer: row.answer,
    topic: row.topic ?? undefined,
    policySlug: row.policySlug ?? undefined,
    status: row.status,
  }));
}

/** The articles, the one published last first. Those that were never published follow in the order they were made. */
export async function loadPosts(db: Database): Promise<Post[]> {
  const rows = await db.select().from(blogPosts).orderBy(sql`${blogPosts.publishedAt} desc nulls last`, asc(blogPosts.createdAt), asc(blogPosts.slug));
  const texts = rows.map((row) => written(row.body));
  const pictures = await loadPictures(db, [...rows.flatMap((row) => row.coverId ?? []), ...texts.flatMap(picturesIn)]);
  return rows.map((row, index) => ({
    slug: row.slug,
    title: row.title,
    excerpt: row.excerpt ?? { en: "" },
    topics: row.topics,
    ...texts[index],
    ...only(pictures, picturesIn(texts[index])),
    ...(row.coverId && pictures[row.coverId] ? { cover: pictures[row.coverId] } : {}),
    ...(row.publishedAt ? { publishedAt: row.publishedAt.toISOString() } : {}),
    status: row.status,
  }));
}

export async function loadPages(db: Database): Promise<Page[]> {
  const rows = await db.select().from(pages).orderBy(asc(pages.slug));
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
