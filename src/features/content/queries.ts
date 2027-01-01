import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { getDb } from "@/db/client";
import type { MovedAddress } from "@/features/products/catalogue";
import { slugPattern } from "@/features/products/doc";
import { openNav, siteConfig } from "@/lib/site-config";
import { getLiveSections } from "../home/queries";
import faqSeed from "../../../db/seed/content/faqs.json";
import journalSeed from "../../../db/seed/content/journal.json";
import pageSeed from "../../../db/seed/content/pages.json";
import { contentLimits } from "./docs";
import { hasText, loadFaqs, loadMovedPosts, loadPages, loadPost, loadPostList } from "./load";
import { faqsFromSeed, isVisible, pagesFromSeed, postsFromSeed, type Faq, type Page, type Post, type PostSummary } from "./types";

export type { PostSummary } from "./types";

/**
 * The written content a visitor may see. Read from this site's own database
 * when DATABASE_URL is set; without it, from the starting files in
 * db/seed/content, so the site still builds on a computer with no database.
 *
 * A saved draft of Studio is never in it. What was never published is shown
 * while the site is private, marked as a draft (`isVisible`), as its record
 * stands; an article or a question that was only started has no text there
 * yet, and is left out until it is published.
 *
 * Nothing here depends on the hour: every change in Studio clears its tag at
 * once (`updateTag` in the server actions), so a copy may be kept for a day.
 */
const visible = <T extends { status: Faq["status"] }>(rows: T[]) => rows.filter((row) => isVisible(row.status, siteConfig.indexable));

export async function getFaqs(): Promise<Faq[]> {
  "use cache";
  cacheLife("days");
  cacheTag("faqs");
  return visible(process.env.DATABASE_URL ? await loadFaqs(getDb()) : faqsFromSeed(faqSeed)).filter((faq) => faq.answer.en);
}

/** Journal articles without their texts, for lists: the newest first, then those that were never published. */
export async function getPostList(): Promise<PostSummary[]> {
  "use cache";
  cacheLife("days");
  cacheTag("journal");
  return visible(process.env.DATABASE_URL ? await loadPostList(getDb()) : postsFromSeed(journalSeed).map(({ slug, title, excerpt, topics, status }) => ({ slug, title, excerpt, topics, status })));
}

/** The latest published articles, for the home page. Never a draft, also not while the site is private. */
export async function getLatestPosts(count = 3): Promise<PostSummary[]> {
  return (await getPostList()).filter((post) => post.status === "published").slice(0, count);
}

/** One article with its text. Only this one is read from the database, not the whole journal. */
export async function getPost(slug: string): Promise<Post | undefined> {
  // What cannot be an address is no article. The database is not asked, and a visitor's nonsense is not kept.
  return slug.length <= contentLimits.slug && slugPattern.test(slug) ? readPost(slug) : undefined;
}

async function readPost(slug: string): Promise<Post | undefined> {
  "use cache";
  cacheLife("days");
  cacheTag("journal");
  const post = process.env.DATABASE_URL ? await loadPost(getDb(), slug) : postsFromSeed(journalSeed).find((item) => item.slug === slug);
  return post && isVisible(post.status, siteConfig.indexable) && hasText(post) ? post : undefined;
}

/** Every article address that was changed in Studio, with the address it leads to now. Empty without a database. */
async function getMovedPosts(): Promise<Record<string, MovedAddress>> {
  "use cache";
  cacheLife("days");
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
  cacheLife("days");
  cacheTag("pages");
  return visible(process.env.DATABASE_URL ? await loadPages(getDb()) : pagesFromSeed(pageSeed));
}

export async function getPage(slug: string): Promise<Page | undefined> {
  return (await getPages()).find((page) => page.slug === slug);
}

/** The links of the site's menu that lead to something a visitor can read. An empty journal has no link, as it has no section on the home page. Nor have the creations and the testimonials until the first one is published. */
export async function getSiteNav() {
  const [pages, posts, faqs, live] = await Promise.all([getPages(), getPostList(), getFaqs(), getLiveSections()]);
  return openNav({ pages: new Set(pages.map((page) => page.slug)), journal: posts.length, faq: faqs.length, creations: live.creations, testimonials: live.testimonials });
}
