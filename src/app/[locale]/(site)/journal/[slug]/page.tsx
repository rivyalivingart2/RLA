import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DraftNotice } from "@/components/site/draft-notice";
import { RichText } from "@/components/site/rich-text";
import { getPost, getPostList } from "@/features/content/queries";
import { isLocale } from "@/i18n/config";
import { format } from "@/i18n/dictionaries";
import { pick } from "@/i18n/localized";
import { getText } from "@/i18n/server";

type Props = PageProps<"/[locale]/journal/[slug]">;

/**
 * After a change in Studio the next visitor waits for the new page, and is never
 * handed the copy made when the site was last built.
 */
export const ensureStatic = "navigation";

export async function generateStaticParams() {
  return (await getPostList()).map((post) => ({ slug: post.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const post = isLocale(locale) ? await getPost(slug) : undefined;
  if (!post || !isLocale(locale)) return {};
  return { title: pick(post.title, locale), description: pick(post.excerpt, locale), robots: post.status === "draft" ? { index: false } : undefined };
}

export default async function JournalArticlePage({ params }: Props) {
  const { locale, t, href } = await getText();
  const post = await getPost((await params).slug);
  if (!post) notFound();
  const topic = post.topics[0];
  const related = (await getPostList()).filter((other) => other.slug !== post.slug && other.topics[0] === topic).slice(0, 4);

  return (
    <article className="section">
      <div className="wrap wrap-text">
        <nav aria-label={t.product.breadcrumb} className="text-(length:--text-small) text-muted">
          <Link href={href("/journal")} className="py-3.5 hover:text-accent-strong">
            <span className="link-underline">{t.journal.title}</span>
          </Link>
          {topic ? <span> / {topic}</span> : null}
        </nav>
        <h1 className="mt-4">{pick(post.title, locale)}</h1>
        <p className="type-lead mt-4">{pick(post.excerpt, locale)}</p>
        <DraftNotice status={post.status} className="mt-6" />
        <RichText doc={post.body} className="mt-8" />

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
