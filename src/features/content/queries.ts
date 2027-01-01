import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { getDb } from "@/db/client";
import type { MovedAddress } from "@/features/products/catalogue";
import { siteConfig } from "@/lib/site-config";
import faqSeed from "../../../db/seed/content/faqs.json";
import journalSeed from "../../../db/seed/content/journal.json";
import pageSeed from "../../../db/seed/content/pages.json";
import { hasText, loadFaqs, loadMovedPosts, loadPages, loadPosts } from "./load";
import { faqsFromSeed, isVisible, pagesFromSeed, postsFromSeed, type Faq, type Page, type Post } from "./types";

/**
 * The written content a visitor may see. Read from this site's own database
 * when DATABASE_URL is set; without it, from the starting files in
 * db/seed/content, so the site still builds on a computer with no database.
 *
 * A saved draft of Studio is never in it. What was never published is shown
 * while the site is private, marked as a draft (`isVisible`), as its record
 * stands; an article or a question that was only started has no text there
 * yet, and is left out until it is published.
 */
const visible = <T extends { status: Faq["status"] }>(rows: T[]) => rows.filter((row) => isVisible(row.status, siteConfig.indexable));

export async function getFaqs(): Promise<Faq[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("faqs");
  return visible(process.env.DATABASE_URL ? await loadFaqs(getDb()) : faqsFromSeed(faqSeed)).filter((faq) => faq.answer.en);
}

/** Journal articles without their bodies, for lists: the newest first, then those that were never published. */
export async function getPostList(): Promise<PostSummary[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("journal");
  return (await allPosts()).map(summaryOf);
}

export type PostSummary = Omit<Post, "body" | "bodyIn" | "pictures">;
const summaryOf = ({ slug, title, excerpt, topics, cover, publishedAt, status }: Post): PostSummary => ({ slug, title, excerpt, topics, ...(cover ? { cover } : {}), ...(publishedAt ? { publishedAt } : {}), status });

/** The latest published articles, for the home page. Never a draft, also not while the site is private. */
export async function getLatestPosts(count = 3): Promise<PostSummary[]> {
  return (await getPostList()).filter((post) => post.status === "published").slice(0, count);
}

export async function getPost(slug: string): Promise<Post | undefined> {
  "use cache";
  cacheLife("hours");
  cacheTag("journal");
  return (await allPosts()).find((post) => post.slug === slug);
}

async function allPosts(): Promise<Post[]> {
  return visible(process.env.DATABASE_URL ? await loadPosts(getDb()) : postsFromSeed(journalSeed)).filter(hasText);
}

/** Every article address that was changed in Studio, with the address it leads to now. Empty without a database. */
async function getMovedPosts(): Promise<Record<string, MovedAddress>> {
  "use cache";
  cacheLife("hours");
  cacheTag("journal");
  return process.env.DATABASE_URL ? loadMovedPosts(getDb()) : {};
}

/**
 * Where an article address that no longer opens leads now, if the article was
 * given a new address in Studio: "/journal/new-name", without the language
 * part. Ask only after `getPost` has found no article at that address.
 */
export async function getMovedPost(slug: string): Promise<MovedAddress | undefined> {
  const moved = (await getMovedPosts())[`/journal/${slug}`];
  // Never send a visitor round in a circle: the new address must be another one.
  return moved && moved.to !== `/journal/${slug}` ? moved : undefined;
}

export async function getPages(): Promise<Page[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("pages");
  return visible(process.env.DATABASE_URL ? await loadPages(getDb()) : pagesFromSeed(pageSeed));
}

export async function getPage(slug: string): Promise<Page | undefined> {
  return (await getPages()).find((page) => page.slug === slug);
}
