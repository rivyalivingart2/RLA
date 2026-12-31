import { asc, eq, inArray } from "drizzle-orm";
import type { Db } from "@/db/client";
import { blogPosts, faqs, pages, type ContentStatus, type LocalizedText } from "@/db/schema";

export type ContentKind = "page" | "faq" | "post";
export type ContentRow = { kind: ContentKind; slug: string; title: LocalizedText; group: string; status: ContentStatus };

/** Every page, question and journal article with its status, for the Studio content screen. */
export async function listContent(db: Db): Promise<ContentRow[]> {
  const [pageRows, faqRows, postRows] = await Promise.all([
    db.select({ slug: pages.slug, title: pages.title, kind: pages.kind, status: pages.status }).from(pages).orderBy(asc(pages.kind), asc(pages.slug)),
    db.select({ slug: faqs.slug, title: faqs.question, topic: faqs.topic, status: faqs.status }).from(faqs).orderBy(asc(faqs.sortOrder)),
    db.select({ slug: blogPosts.slug, title: blogPosts.title, topics: blogPosts.topics, status: blogPosts.status }).from(blogPosts).orderBy(asc(blogPosts.createdAt), asc(blogPosts.slug)),
  ]);
  return [
    ...pageRows.map((row) => ({ kind: "page" as const, slug: row.slug, title: row.title, group: row.kind === "policy" ? "Policy" : "Information", status: row.status })),
    ...faqRows.map((row) => ({ kind: "faq" as const, slug: row.slug, title: row.title, group: row.topic ?? "", status: row.status })),
    ...postRows.map((row) => ({ kind: "post" as const, slug: row.slug, title: row.title, group: row.topics[0] ?? "", status: row.status })),
  ];
}

/**
 * Publishes, hides or returns to draft one or more items of one kind. Only
 * the owner calls this. A policy published for the first time takes today
 * (`today`, YYYY-MM-DD) as the date it is in effect from.
 */
export async function setContentStatus(db: Db, kind: ContentKind, slugs: string[], status: ContentStatus, today: string, now = new Date()): Promise<number> {
  if (slugs.length === 0) return 0;
  const publishedAt = status === "published" ? now : null;
  // Questions and articles change in one statement each, however many are ticked.
  if (kind === "faq") return (await db.update(faqs).set({ status, updatedAt: now }).where(inArray(faqs.slug, slugs)).returning({ id: faqs.id })).length;
  if (kind === "post") return (await db.update(blogPosts).set({ status, publishedAt, updatedAt: now }).where(inArray(blogPosts.slug, slugs)).returning({ id: blogPosts.id })).length;
  let changed = 0;
  const rows = await db.select({ slug: pages.slug, kind: pages.kind, effectiveOn: pages.effectiveOn }).from(pages).where(inArray(pages.slug, slugs));
  for (const page of rows) {
    const effectiveOn = status === "published" && page.kind === "policy" && !page.effectiveOn ? today : page.effectiveOn;
    changed += (await db.update(pages).set({ status, effectiveOn, publishedAt, updatedAt: now }).where(eq(pages.slug, page.slug)).returning({ id: pages.id })).length;
  }
  return changed;
}

/** Changes the English text of a question and its answer. Its status is left as it is. */
export async function updateFaq(db: Db, slug: string, text: { question: string; answer: string }, now = new Date()): Promise<boolean> {
  const [row] = await db.select({ question: faqs.question, answer: faqs.answer }).from(faqs).where(eq(faqs.slug, slug)).limit(1);
  if (!row) return false;
  await db.update(faqs).set({ question: { ...row.question, en: text.question.trim() }, answer: { ...row.answer, en: text.answer.trim() }, updatedAt: now }).where(eq(faqs.slug, slug));
  return true;
}
