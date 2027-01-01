import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DraftNotice } from "@/components/site/draft-notice";
import { buttonVariants } from "@/components/ui/button";
import { getFaqs, getPage } from "@/features/content/queries";
import { excerptOf } from "@/features/content/types";
import { isLocale } from "@/i18n/config";
import { format } from "@/i18n/dictionaries";
import { pick } from "@/i18n/localized";
import { getText } from "@/i18n/server";

type Props = PageProps<"/[locale]/faq/[slug]">;

/**
 * After a change in Studio the next visitor waits for the new page, and is never
 * handed the copy made when the site was last built.
 */
export const ensureStatic = "navigation";

export async function generateStaticParams() {
  return (await getFaqs()).map((faq) => ({ slug: faq.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const faq = (await getFaqs()).find((item) => item.slug === slug);
  if (!faq || !isLocale(locale)) return {};
  return { title: pick(faq.question, locale), description: excerptOf(pick(faq.answer, locale)), robots: faq.status === "draft" ? { index: false } : undefined };
}

export default async function FaqAnswerPage({ params }: Props) {
  const { locale, t, href } = await getText();
  const faqs = await getFaqs();
  const { slug } = await params;
  const faq = faqs.find((item) => item.slug === slug);
  if (!faq) notFound();
  const policy = faq.policySlug ? await getPage(faq.policySlug) : undefined;
  const related = faqs.filter((other) => other.slug !== faq.slug && other.topic === faq.topic).slice(0, 5);

  return (
    <article className="section">
      <div className="wrap wrap-text">
        <nav aria-label={t.product.breadcrumb} className="text-(length:--text-small) text-muted">
          <Link href={href("/faq")} className="py-3.5 hover:text-accent-strong">
            <span className="link-underline">{t.faq.title}</span>
          </Link>
          {faq.topic ? <span> / {faq.topic}</span> : null}
        </nav>
        <h1 className="type-h2 mt-4">{pick(faq.question, locale)}</h1>
        <DraftNotice status={faq.status} className="mt-6" />
        <div className="mt-6 flex flex-col gap-4">
          {pick(faq.answer, locale)
            .split(/\n{2,}/)
            .map((paragraph, index) => (
              <p key={index} className={index === 0 ? "type-lead" : "text-muted"}>
                {paragraph}
              </p>
            ))}
        </div>
        {policy ? (
          <Link href={href(`/policies/${policy.slug}`)} className={`${buttonVariants({ variant: "outline" })} mt-8`}>
            {format(t.faq.policy, { title: pick(policy.title, locale) })}
          </Link>
        ) : null}

        {related.length > 0 && faq.topic ? (
          <section aria-labelledby="related" className="mt-(--section-space)">
            <h2 id="related" className="type-h3">
              {format(t.content.moreOn, { topic: faq.topic })}
            </h2>
            <ul className="mt-3">
              {related.map((other) => (
                <li key={other.slug} className="border-b border-line">
                  <Link href={href(`/faq/${other.slug}`)} className="flex min-h-12 items-center py-3 transition-colors duration-(--duration-micro) hover:text-accent-strong">
                    {pick(other.question, locale)}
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
