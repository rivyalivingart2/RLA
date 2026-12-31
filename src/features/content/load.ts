import { asc } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { blogPosts, faqs, pages } from "@/db/schema";
import type { Faq, Page, Post, RichDoc } from "./types";

type Database = PgDatabase<PgQueryResultHKT, Record<string, unknown>>;
const emptyDoc: RichDoc = { type: "doc", content: [] };

/** Reads the written content from the database, every status included. Works with any Postgres driver. */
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

export async function loadPosts(db: Database): Promise<Post[]> {
  const rows = await db.select().from(blogPosts).orderBy(asc(blogPosts.createdAt), asc(blogPosts.slug));
  return rows.map((row) => ({
    slug: row.slug,
    title: row.title,
    excerpt: row.excerpt ?? { en: "" },
    topics: row.topics,
    body: (row.body.en as RichDoc | undefined) ?? emptyDoc,
    status: row.status,
  }));
}

export async function loadPages(db: Database): Promise<Page[]> {
  const rows = await db.select().from(pages).orderBy(asc(pages.slug));
  return rows.map((row) => ({
    slug: row.slug,
    kind: row.kind,
    title: row.title,
    body: (row.body.en as RichDoc | undefined) ?? emptyDoc,
    effectiveOn: row.effectiveOn ?? undefined,
    status: row.status,
  }));
}
