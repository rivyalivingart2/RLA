import type { Metadata } from "next";
import { ContentList } from "@/components/site/content-list";
import { getFaqs } from "@/features/content/queries";
import { excerptOf } from "@/features/content/types";
import { pick } from "@/i18n/localized";
import { getText } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getText();
  return { title: t.faq.title, description: t.faq.intro };
}

export default async function FaqPage() {
  const { locale, t, href } = await getText();
  const faqs = await getFaqs();
  return (
    <div className="section">
      <div className="wrap">
        <h1>{t.faq.title}</h1>
        <p className="type-lead mt-3 max-w-(--container-text) text-muted">{t.faq.intro}</p>
        <div className="mt-8">
          <ContentList
            labels={{ ...t.content, search: t.faq.search, empty: t.faq.empty }}
            items={faqs.map((faq) => ({
              href: href(`/faq/${faq.slug}`),
              title: pick(faq.question, locale),
              text: excerptOf(pick(faq.answer, locale)),
              topics: faq.topic ? [faq.topic] : [],
              draft: faq.status === "draft",
            }))}
          />
        </div>
      </div>
    </div>
  );
}
