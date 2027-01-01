import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DraftNotice } from "@/components/site/draft-notice";
import { QuestionView, relatedFaqs } from "@/components/site/question-view";
import { getFaqs, getPage } from "@/features/content/queries";
import { excerptOf } from "@/features/content/types";
import { isLocale } from "@/i18n/config";
import { pick } from "@/i18n/localized";
import { getText } from "@/i18n/server";
import { slugParams } from "@/lib/static-params";

type Props = PageProps<"/[locale]/faq/[slug]">;

/**
 * After a change in Studio the next visitor waits for the new page, and is never
 * handed the copy made when the site was last built.
 */
export const ensureStatic = "navigation";

export async function generateStaticParams() {
  return slugParams((await getFaqs()).map((faq) => faq.slug));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const faq = (await getFaqs()).find((item) => item.slug === slug);
  if (!faq || !isLocale(locale)) return {};
  return { title: pick(faq.question, locale), description: excerptOf(pick(faq.answer, locale)), robots: faq.status === "draft" ? { index: false } : undefined };
}

/** One question with its answer. The page itself is drawn by QuestionView, which the Studio preview uses as well. */
export default async function FaqAnswerPage({ params }: Props) {
  const { locale, t, href } = await getText();
  const faqs = await getFaqs();
  const { slug } = await params;
  const faq = faqs.find((item) => item.slug === slug);
  if (!faq) notFound();
  return (
    <QuestionView
      faq={faq}
      policy={faq.policySlug ? await getPage(faq.policySlug) : undefined}
      related={relatedFaqs(faq.slug, faq.topic, faqs)}
      locale={locale}
      t={t}
      href={href}
      notice={<DraftNotice status={faq.status} className="mt-6" />}
    />
  );
}
