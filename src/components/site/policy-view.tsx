import Link from "next/link";
import type { ReactNode } from "react";
import { bodyFor } from "@/features/content/rich-doc";
import type { Page } from "@/features/content/types";
import type { Locale } from "@/i18n/config";
import { format, type Dictionary } from "@/i18n/dictionaries";
import { pick } from "@/i18n/localized";
import { RichText } from "./rich-text";

type PolicyViewProps = {
  page: Pick<Page, "title" | "body" | "bodyIn" | "pictures" | "effectiveOn">;
  /** The other policies, for the list beside the text. */
  others: Pick<Page, "slug" | "title">[];
  locale: Locale;
  /** The site's fixed text in the page's language. */
  t: Dictionary;
  /** Adds the language to an address of the public site: href("/shop") gives "/en/shop". */
  href: (path: string) => string;
  /** Says above the text that the policy is a draft. Only the public page has it. */
  notice?: ReactNode;
};

/**
 * One policy. Everything it shows comes in as props, so the public page and
 * the Studio preview draw a policy with the same component and cannot drift
 * apart.
 */
export function PolicyView({ page, others, locale, t, href, notice }: PolicyViewProps) {
  return (
    <article className="section wrap-anywhere">
      <div className="wrap grid gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,42rem)_1fr]">
        <div>
          <h1>{pick(page.title, locale)}</h1>
          <p className="type-caption mt-3">
            {page.effectiveOn
              ? format(t.policies.effective, { date: new Intl.DateTimeFormat(`${locale}-IN`, { dateStyle: "long", timeZone: "UTC" }).format(new Date(`${page.effectiveOn}T00:00:00Z`)) })
              : t.policies.notInEffect}
          </p>
          {notice}
          <RichText {...bodyFor({ en: page.body, ...page.bodyIn }, locale)} locale={locale} pictures={page.pictures} className="mt-8" />
        </div>
        {others.length > 0 ? (
          <nav aria-label={t.nav.policies} className="lg:sticky lg:top-32 lg:self-start">
            <p className="text-(length:--text-small) font-semibold">{t.nav.policies}</p>
            <ul className="mt-1">
              {others.map((other) => (
                <li key={other.slug}>
                  <Link href={href(`/policies/${other.slug}`)} className="flex min-h-11 items-center text-(length:--text-small) text-muted transition-colors duration-(--duration-micro) hover:text-accent-strong">
                    <span className="link-underline pb-0.5">{pick(other.title, locale)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
      </div>
    </article>
  );
}
