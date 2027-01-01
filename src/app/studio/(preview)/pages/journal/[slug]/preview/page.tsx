import type { Metadata } from "next";
import { Suspense } from "react";
import { ArticleView, relatedPosts } from "@/components/site/article-view";
import { menuLeftOut, previewNotes, previewPlace, versionLine } from "@/components/studio/content/content-doc";
import { openRecord } from "@/components/studio/content/open-record";
import { previewLocale, PreviewFrame, PreviewSkeleton } from "@/components/studio/preview-frame";
import { getPostList } from "@/features/content/queries";
import { localePath } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { requireStaff } from "@/lib/auth/session";

type Props = PageProps<"/studio/pages/journal/[slug]/preview">;

export const metadata: Metadata = { title: "Article preview" };

/**
 * A journal article as visitors would see it, drawn from the saved draft, or
 * from what is published when there is no draft. It is never public: only
 * signed-in staff reach it.
 */
export default function ArticlePreviewPage(props: Props) {
  return (
    <Suspense fallback={<PreviewSkeleton />}>
      <Preview {...props} />
    </Suspense>
  );
}

async function Preview({ params, searchParams }: Props) {
  const staff = await requireStaff();
  const query = await searchParams;
  const locale = previewLocale(query.lang);
  const record = await openRecord(staff, "post", (await params).slug, locale === "en" ? "/preview" : `/preview?lang=${locale}`);
  const doc = record.draft?.doc ?? record.published;
  const { title, excerpt, topics, body: { en, ...bodyIn } } = doc;

  return (
    <PreviewFrame
      {...previewPlace("post", record)}
      locale={locale}
      line={versionLine(record)}
      notes={previewNotes(record, doc, record.pictures, locale)}
      leftOut={`${menuLeftOut} The cover picture is shown on the home page only, with the newest article.`}
    >
      <ArticleView
        post={{ title, excerpt, topics, body: en, bodyIn, pictures: record.pictures }}
        related={relatedPosts(record.slug, topics[0], await getPostList())}
        locale={locale}
        t={getDictionary(locale)}
        href={(path) => localePath(locale, path)}
      />
    </PreviewFrame>
  );
}
