import type { Metadata } from "next";
import { Suspense } from "react";
import { QuestionView, relatedFaqs } from "@/components/site/question-view";
import { menuLeftOut, previewPlace, versionLine } from "@/components/studio/content/content-doc";
import { openRecord } from "@/components/studio/content/open-record";
import { previewLocale, PreviewFrame, PreviewSkeleton } from "@/components/studio/preview-frame";
import { getFaqs, getPage } from "@/features/content/queries";
import { localePath } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { requireStaff } from "@/lib/auth/session";

type Props = PageProps<"/studio/pages/questions/[slug]/preview">;

export const metadata: Metadata = { title: "Question preview" };

/**
 * A question with its answer as visitors would see it, drawn from the saved
 * draft, or from what is published when there is no draft. It is never public:
 * only signed-in staff reach it.
 */
export default function QuestionPreviewPage(props: Props) {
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
  const record = await openRecord(staff, "faq", (await params).slug, locale === "en" ? "/preview" : `/preview?lang=${locale}`);
  const doc = record.draft?.doc ?? record.published;
  const [faqs, policy] = await Promise.all([getFaqs(), doc.policySlug ? getPage(doc.policySlug) : undefined]);
  const notes = doc.policySlug && !policy ? ["The policy it rests on is not on the website, so no link to it is shown."] : [];

  return (
    <PreviewFrame {...previewPlace("faq", record)} locale={locale} line={versionLine(record)} notes={notes} leftOut={menuLeftOut}>
      <QuestionView
        faq={{ question: doc.question, answer: doc.answer, topic: doc.topic || undefined }}
        policy={policy}
        related={relatedFaqs(record.slug, doc.topic, faqs)}
        locale={locale}
        t={getDictionary(locale)}
        href={(path) => localePath(locale, path)}
      />
    </PreviewFrame>
  );
}
