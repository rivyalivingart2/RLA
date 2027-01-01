import Link from "next/link";
import type { ReactNode } from "react";
import { buttonVariants } from "@/components/ui/button";
import type { Faq, Page } from "@/features/content/types";
import type { Locale } from "@/i18n/config";
import { format, type Dictionary } from "@/i18n/dictionaries";
import { pick } from "@/i18n/localized";

type QuestionViewProps = {
  faq: Pick<Faq, "question" | "answer" | "topic">;
  /** The policy the answer rests on, while visitors can open it. */
  policy?: Pick<Page, "slug" | "title">;
  /** Other questions on the same topic. See `relatedFaqs`. */
  related: Faq[];
  locale: Locale;
  /** The site's fixed text in the page's language. */
  t: Dictionary;
  /** Adds the language to an address of the public site: href("/shop") gives "/en/shop". */
  href: (path: string) => string;
  /** Says above the answer that it is a draft. Only the public page has it. */
  notice?: ReactNode;
};

/** Up to five other questions on the same topic, for the end of an answer. */
export const relatedFaqs = (slug: string, topic: string | undefined, faqs: Faq[]): Faq[] => (topic ? faqs.filter((other) => other.slug !== slug && other.topic === topic).slice(0, 5) : []);

/**
 * One question with its answer. Everything it shows comes in as props, so the
 * public page and the Studio preview draw a question with the same component
 * and cannot drift apart.
 */
export function QuestionView({ faq, policy, related, locale, t, href, notice }: QuestionViewProps) {
  return (
    <article className="section wrap-anywhere">
      <div className="wrap wrap-text">
        <nav aria-label={t.product.breadcrumb} className="text-(length:--text-small) text-muted">
          <Link href={href("/faq")} className="py-3.5 hover:text-accent-strong">
            <span className="link-underline">{t.faq.title}</span>
          </Link>
          {faq.topic ? <span> / {faq.topic}</span> : null}
        </nav>
        <h1 className="type-h2 mt-4">{pick(faq.question, locale)}</h1>
        {notice}
        <div className="mt-6 flex flex-col gap-4">
          {pick(faq.answer, locale)
            .split(/\n{2,}/)
            .filter((paragraph) => paragraph.trim())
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
