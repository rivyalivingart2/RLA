import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DraftNotice } from "@/components/site/draft-notice";
import { PolicyView } from "@/components/site/policy-view";
import { getPage, getPages } from "@/features/content/queries";
import { isLocale } from "@/i18n/config";
import { pick } from "@/i18n/localized";
import { getText } from "@/i18n/server";
import { slugParams } from "@/lib/static-params";

type Props = PageProps<"/[locale]/policies/[slug]">;

/**
 * After a change in Studio the next visitor waits for the new page, and is never
 * handed the copy made when the site was last built.
 */
export const ensureStatic = "navigation";

export async function generateStaticParams() {
  return slugParams((await getPages()).filter((page) => page.kind === "policy").map((page) => page.slug));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const page = await getPage(slug);
  if (!page || !isLocale(locale)) return {};
  return { title: pick(page.title, locale), robots: page.status === "draft" ? { index: false } : undefined };
}

/**
 * A policy page. Its text lives in the database (the `pages` table), where
 * Studio edits it. The page itself is drawn by PolicyView, which the Studio
 * preview uses as well.
 */
export default async function PolicyPage({ params }: Props) {
  const { locale, t, href } = await getText();
  const page = await getPage((await params).slug);
  if (!page || page.kind !== "policy") notFound();
  const others = (await getPages()).filter((other) => other.kind === "policy" && other.slug !== page.slug);
  return <PolicyView page={page} others={others} locale={locale} t={t} href={href} notice={<DraftNotice status={page.status} className="mt-6" />} />;
}
