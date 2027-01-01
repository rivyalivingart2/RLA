import type { Metadata } from "next";
import { Suspense } from "react";
import { CreationView, otherCreations } from "@/components/site/creations/creation-view";
import { menuLeftOut, previewPlace, versionLine } from "@/components/studio/content/content-doc";
import { openRecord } from "@/components/studio/content/open-record";
import { notesBeforePublishing } from "@/components/studio/creations/creation-doc";
import { previewLocale, PreviewFrame, PreviewSkeleton } from "@/components/studio/preview-frame";
import { getDb } from "@/db/client";
import { getCreations } from "@/features/creations/queries";
import { previewCreation } from "@/features/creations/studio";
import { getContactDetails, whatsappChatUrl } from "@/features/settings/queries";
import { localePath } from "@/i18n/config";
import { format, getDictionary } from "@/i18n/dictionaries";
import { pick } from "@/i18n/localized";
import { requireStaff } from "@/lib/auth/session";

type Props = PageProps<"/studio/creations/[id]/preview">;

export const metadata: Metadata = { title: "Creation preview" };

/**
 * A finished piece as visitors would see it, drawn from the saved draft, or
 * from what is published when there is no draft. This is the only place where
 * an unpublished one can be looked at: the website shows none, also while it
 * is private, because the customer may not have agreed yet.
 */
export default function CreationPreviewPage(props: Props) {
  return (
    <Suspense fallback={<PreviewSkeleton />}>
      <Preview {...props} />
    </Suspense>
  );
}

async function Preview({ params, searchParams }: Props) {
  const staff = await requireStaff();
  const locale = previewLocale((await searchParams).lang);
  const record = await openRecord(staff, "creation", (await params).id, locale === "en" ? "/preview" : `/preview?lang=${locale}`);
  const [creation, others, contact] = await Promise.all([previewCreation(getDb(), staff, record), getCreations(locale), getContactDetails()]);
  const t = getDictionary(locale);

  return (
    <PreviewFrame {...previewPlace("creation", record)} locale={locale} line={versionLine(record)} notes={notesBeforePublishing(record.draft?.doc ?? record.published, record.pictures)} leftOut={menuLeftOut}>
      <CreationView
        creation={creation}
        locale={locale}
        t={t}
        href={(path) => localePath(locale, path)}
        whatsapp={whatsappChatUrl(contact.whatsapp, format(t.creations.whatsAppMessage, { name: pick(creation.title, locale) }))}
        others={otherCreations(record.slug, others)}
      />
    </PreviewFrame>
  );
}
