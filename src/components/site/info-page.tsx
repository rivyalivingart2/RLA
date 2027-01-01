import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { InfoSlug } from "@/features/content/info-pages";
import { getPage, getPages } from "@/features/content/queries";
import { pick } from "@/i18n/localized";
import { currentLocale, getText } from "@/i18n/server";
import { DraftNotice } from "./draft-notice";
import { closedPages, InfoView } from "./info-view";

export async function infoMetadata(slug: InfoSlug): Promise<Metadata> {
  const page = await getPage(slug);
  if (!page) return {};
  return { title: pick(page.title, await currentLocale()), robots: page.status === "draft" ? { index: false } : undefined };
}

/** An information page of the public site. Its words come from the `pages` table; `InfoView` draws it. */
export async function InfoPage({ slug }: { slug: InfoSlug }) {
  const { locale, t, href } = await getText();
  const page = await getPage(slug);
  if (!page || page.kind !== "info") notFound();
  return <InfoView slug={slug} page={page} locale={locale} t={t} href={href} notice={<DraftNotice status={page.status} className="mt-6" />} closed={closedPages(await getPages())} />;
}
