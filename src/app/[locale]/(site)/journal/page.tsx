import type { Metadata } from "next";
import { ContentList } from "@/components/site/content-list";
import { getPostList } from "@/features/content/queries";
import { pick } from "@/i18n/localized";
import { getText } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getText();
  return { title: t.journal.title, description: t.journal.intro };
}

export default async function JournalPage() {
  const { locale, t, href } = await getText();
  const posts = await getPostList();
  return (
    <div className="section">
      <div className="wrap">
        <h1>{t.journal.title}</h1>
        <p className="type-lead mt-3 max-w-(--container-text) text-muted">{t.journal.intro}</p>
        <div className="mt-8">
          <ContentList
            labels={{ ...t.content, search: t.journal.search, empty: t.journal.empty }}
            items={posts.map((post) => ({
              href: href(`/journal/${post.slug}`),
              title: pick(post.title, locale),
              text: pick(post.excerpt, locale),
              topics: post.topics,
              draft: post.status === "draft",
            }))}
          />
        </div>
      </div>
    </div>
  );
}
