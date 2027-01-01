import Link from "next/link";
import type { ReactNode } from "react";
import type { PostSummary } from "@/features/content/queries";
import { bodyFor, openingCover } from "@/features/content/rich-doc";
import type { Post } from "@/features/content/types";
import type { Locale } from "@/i18n/config";
import { format, type Dictionary } from "@/i18n/dictionaries";
import { pick } from "@/i18n/localized";
import { cn } from "@/lib/utils";
import { ArticleCover } from "./article-cover";
import { RichText, shownNodes } from "./rich-text";

type ArticleViewProps = {
  post: Pick<Post, "title" | "excerpt" | "topics" | "cover" | "body" | "bodyIn" | "pictures">;
  /** Other articles on the same topic. See `relatedPosts`. */
  related: PostSummary[];
  locale: Locale;
  /** The site's fixed text in the page's language. */
  t: Dictionary;
  /** Adds the language to an address of the public site: href("/shop") gives "/en/shop". */
  href: (path: string) => string;
  /** Says under the opening words that the article is a draft. Only the public page has it. */
  notice?: ReactNode;
};

/** True for a title that would fill a whole screen in the size of a page's heading. It is set in the size of a section's heading instead. */
export const isLongTitle = (title: string): boolean => title.length > 70;

/** Up to four other articles with the same main topic, for the end of an article. */
export const relatedPosts = (slug: string, topic: string | undefined, posts: PostSummary[]): PostSummary[] =>
  topic ? posts.filter((other) => other.slug !== slug && other.topics[0] === topic).slice(0, 4) : [];

/**
 * One journal article: its title and opening words, its cover where it has
 * one, and the text. Everything it shows comes in as props, so the public page
 * and the Studio preview draw an article with the same component and cannot
 * drift apart.
 */
export function ArticleView({ post, related, locale, t, href, notice }: ArticleViewProps) {
  const { cover, pictures } = post;
  const topic = post.topics[0];
  const title = pick(post.title, locale);
  const excerpt = pick(post.excerpt, locale);
  const { doc, lang } = bodyFor({ en: post.body, ...post.bodyIn }, locale);
  const nodes = shownNodes(doc.content, pictures);
  // A text that begins with the cover picture shows it once: as the cover, with the caption written in the text.
  const repeated = openingCover(nodes, cover, pictures);
  return (
    <article className="section wrap-anywhere">
      <div className="wrap wrap-text">
        <nav aria-label={t.product.breadcrumb} className="text-(length:--text-small) text-muted">
          <Link href={href("/journal")} className="py-3.5 hover:text-accent-strong">
            <span className="link-underline">{t.journal.title}</span>
          </Link>
          {topic ? <span> / {topic}</span> : null}
        </nav>
        <h1 className={cn("mt-4", isLongTitle(title) && "type-h2")}>{title}</h1>
        {excerpt ? <p className="type-lead mt-4">{excerpt}</p> : null}
        {notice}
        {cover ? <ArticleCover cover={cover} locale={locale} written={repeated && { text: repeated.attrs.caption, lang }} /> : null}
        <RichText doc={repeated ? { ...doc, content: nodes.slice(1) } : doc} lang={lang} locale={locale} pictures={pictures} className={cover ? "mt-10" : "mt-8"} />

        {related.length > 0 && topic ? (
          <section aria-labelledby="related" className="mt-(--section-space)">
            <h2 id="related" className="type-h3">
              {format(t.content.moreOn, { topic })}
            </h2>
            <ul className="mt-3">
              {related.map((other) => (
                <li key={other.slug} className="border-b border-line">
                  <Link href={href(`/journal/${other.slug}`)} className="flex min-h-12 items-center py-3 transition-colors duration-(--duration-micro) hover:text-accent-strong">
                    {pick(other.title, locale)}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </article>
  );
}
