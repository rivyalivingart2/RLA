import type { Metadata } from "next";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { CreationView, otherCreations } from "@/components/site/creations/creation-view";
import { excerptOf } from "@/features/content/types";
import { getCreation, getCreations, getMovedCreation } from "@/features/creations/queries";
import { getContactDetails, whatsappChatUrl } from "@/features/settings/queries";
import { isLocale } from "@/i18n/config";
import { format } from "@/i18n/dictionaries";
import { pick } from "@/i18n/localized";
import { getText } from "@/i18n/server";
import { slugParams } from "@/lib/static-params";

type Props = PageProps<"/[locale]/creations/[slug]">;

/**
 * After a change in Studio the next visitor waits for the new page, and is never
 * handed the copy made when the site was last built.
 */
export const ensureStatic = "navigation";

export async function generateStaticParams() {
  return slugParams((await getCreations("en")).map((creation) => creation.slug));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const creation = isLocale(locale) ? await getCreation(slug) : undefined;
  if (!creation || !isLocale(locale)) return {};
  const picture = creation.pictures[0].picture;
  return {
    title: pick(creation.title, locale),
    ...(creation.story ? { description: excerptOf(pick(creation.story, locale)) } : {}),
    ...(picture ? { openGraph: { images: [picture.src] } } : {}),
  };
}

/** One finished piece. The page itself is drawn by CreationView, which the Studio preview uses as well. */
export default async function CreationPage({ params }: Props) {
  const { locale, t, href } = await getText();
  const { slug } = await params;
  const creation = await getCreation(slug);
  if (!creation) {
    // A piece given a new address in Studio: whoever opens the old one is sent on to the new one.
    const moved = await getMovedCreation(slug);
    if (moved) (moved.permanent ? permanentRedirect : redirect)(href(moved.to));
    notFound();
  }
  const [contact, creations] = await Promise.all([getContactDetails(), getCreations(locale)]);
  const whatsapp = whatsappChatUrl(contact.whatsapp, format(t.creations.whatsAppMessage, { name: pick(creation.title, locale) }));
  return <CreationView creation={creation} locale={locale} t={t} href={href} whatsapp={whatsapp} others={otherCreations(creation.slug, creations)} />;
}
