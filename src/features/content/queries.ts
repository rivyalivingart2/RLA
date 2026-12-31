import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { getDb } from "@/db/client";
import { siteConfig } from "@/lib/site-config";
import faqSeed from "../../../db/seed/content/faqs.json";
import journalSeed from "../../../db/seed/content/journal.json";
import pageSeed from "../../../db/seed/content/pages.json";
import { loadFaqs, loadPages, loadPosts } from "./load";
import { faqsFromSeed, isVisible, pagesFromSeed, postsFromSeed, type Faq, type Page, type Post } from "./types";

/**
 * The written content a visitor may see. Read from this site's own database
 * when DATABASE_URL is set; without it, from the starting files in
 * db/seed/content, so the site still builds on a computer with no database.
 */
const visible = <T extends { status: Faq["status"] }>(rows: T[]) => rows.filter((row) => isVisible(row.status, siteConfig.indexable));

export async function getFaqs(): Promise<Faq[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("faqs");
  return visible(process.env.DATABASE_URL ? await loadFaqs(getDb()) : faqsFromSeed(faqSeed));
}

/** Journal articles without their bodies, for lists. */
export async function getPostList(): Promise<Omit<Post, "body">[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("journal");
  return (await allPosts()).map((post) => ({ slug: post.slug, title: post.title, excerpt: post.excerpt, topics: post.topics, status: post.status }));
}

export async function getPost(slug: string): Promise<Post | undefined> {
  "use cache";
  cacheLife("hours");
  cacheTag("journal");
  return (await allPosts()).find((post) => post.slug === slug);
}

async function allPosts(): Promise<Post[]> {
  return visible(process.env.DATABASE_URL ? await loadPosts(getDb()) : postsFromSeed(journalSeed));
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
