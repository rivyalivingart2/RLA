import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DraftNotice } from "@/components/site/draft-notice";
import { RichText } from "@/components/site/rich-text";
import { getPage, getPages } from "@/features/content/queries";
import { isLocale } from "@/i18n/config";
import { format } from "@/i18n/dictionaries";
import { pick } from "@/i18n/localized";
import { getText } from "@/i18n/server";

type Props = PageProps<"/[locale]/policies/[slug]">;

/**
 * After a change in Studio the next visitor waits for the new page, and is never
 * handed the copy made when the site was last built.
 */
export const ensureStatic = "navigation";

export async function generateStaticParams() {
  return (await getPages()).filter((page) => page.kind === "policy").map((page) => ({ slug: page.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const page = await getPage(slug);
  if (!page || !isLocale(locale)) return {};
  return { title: pick(page.title, locale), robots: page.status === "draft" ? { index: false } : undefined };
}

/** A policy page. Its text lives in the database (the `pages` table), where Studio edits it. */
export default async function PolicyPage({ params }: Props) {
  const { locale, t, href } = await getText();
  const page = await getPage((await params).slug);
  if (!page || page.kind !== "policy") notFound();
  const others = (await getPages()).filter((other) => other.kind === "policy" && other.slug !== page.slug);

  return (
    <article className="section">
      <div className="wrap grid gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,42rem)_1fr]">
        <div>
          <h1>{pick(page.title, locale)}</h1>
          <p className="type-caption mt-3">
            {page.effectiveOn
              ? format(t.policies.effective, { date: new Intl.DateTimeFormat(`${locale}-IN`, { dateStyle: "long", timeZone: "UTC" }).format(new Date(`${page.effectiveOn}T00:00:00Z`)) })
              : t.policies.notInEffect}
          </p>
          <DraftNotice status={page.status} className="mt-6" />
          <RichText doc={page.body} className="mt-8" />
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
