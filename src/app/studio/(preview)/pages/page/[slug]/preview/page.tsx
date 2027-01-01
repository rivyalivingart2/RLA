import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { closedPages, InfoView } from "@/components/site/info-view";
import { PolicyView } from "@/components/site/policy-view";
import { menuLeftOut, previewNotes, previewPlace, versionLine } from "@/components/studio/content/content-doc";
import { openPage } from "@/components/studio/content/open-record";
import { previewLocale, PreviewFrame, PreviewSkeleton } from "@/components/studio/preview-frame";
import { infoPages, type InfoSlug } from "@/features/content/info-pages";
import { getPages } from "@/features/content/queries";
import { localePath } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { requireStaff } from "@/lib/auth/session";

type Props = PageProps<"/studio/pages/page/[slug]/preview">;

export const metadata: Metadata = { title: "Page preview" };

/**
 * An information page or a policy as visitors would see it, drawn from the
 * saved draft, or from what is published when there is no draft. It is never
 * public: only signed-in staff reach it.
 */
export default function PagePreviewPage(props: Props) {
  return (
    <Suspense fallback={<PreviewSkeleton />}>
      <Preview {...props} />
    </Suspense>
  );
}

async function Preview({ params, searchParams }: Props) {
  const staff = await requireStaff();
  const record = await openPage(staff, (await params).slug);
  // Every information page has a layout of its own in the code.
  if (record.pageKind === "info" && !(record.slug in infoPages)) notFound();
  const locale = previewLocale((await searchParams).lang);
  const doc = record.draft?.doc ?? record.published;
  const { title, body: { en, ...bodyIn }, effectiveOn } = doc;
  const page = { title, body: en, bodyIn, pictures: record.pictures, effectiveOn: effectiveOn ?? undefined };
  const shared = { page, locale, t: getDictionary(locale), href: (path: string) => localePath(locale, path) };
  const readable = await getPages();

  return (
    <PreviewFrame {...previewPlace("page", record)} locale={locale} line={versionLine(record)} notes={previewNotes(record, doc, record.pictures, locale)} leftOut={menuLeftOut}>
      {record.pageKind === "policy" ? (
        <PolicyView {...shared} others={readable.filter((other) => other.kind === "policy" && other.slug !== record.slug)} />
      ) : (
        <InfoView {...shared} slug={record.slug as InfoSlug} closed={closedPages(readable)} />
      )}
    </PreviewFrame>
  );
}
