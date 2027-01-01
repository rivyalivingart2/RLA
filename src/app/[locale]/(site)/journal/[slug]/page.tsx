import type { Metadata } from "next";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { ArticleView, relatedPosts } from "@/components/site/article-view";
import { DraftNotice } from "@/components/site/draft-notice";
import { getMovedPost, getPost, getPostList } from "@/features/content/queries";
import { isLocale } from "@/i18n/config";
import { pick } from "@/i18n/localized";
import { getText } from "@/i18n/server";
import { slugParams } from "@/lib/static-params";

type Props = PageProps<"/[locale]/journal/[slug]">;

/**
 * After a change in Studio the next visitor waits for the new page, and is never
 * handed the copy made when the site was last built.
 */
export const ensureStatic = "navigation";

export async function generateStaticParams() {
  return slugParams((await getPostList()).map((post) => post.slug));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const post = isLocale(locale) ? await getPost(slug) : undefined;
  if (!post || !isLocale(locale)) return {};
  return { title: pick(post.title, locale), description: pick(post.excerpt, locale), robots: post.status === "draft" ? { index: false } : undefined };
}

/** One journal article. The page itself is drawn by ArticleView, which the Studio preview uses as well. */
export default async function JournalArticlePage({ params }: Props) {
  const { locale, t, href } = await getText();
  const { slug } = await params;
  const post = await getPost(slug);
  if (!post) {
    // An article given a new address in Studio: whoever opens the old one is sent on to the new one.
    const moved = await getMovedPost(slug);
    if (moved) (moved.permanent ? permanentRedirect : redirect)(href(moved.to));
    notFound();
  }
  return (
    <ArticleView
      post={post}
      related={relatedPosts(post.slug, post.topics[0], await getPostList())}
      locale={locale}
      t={t}
      href={href}
      notice={<DraftNotice status={post.status} className="mt-6" />}
    />
  );
}
