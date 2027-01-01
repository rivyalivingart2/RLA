import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CreationsView } from "@/components/site/creations/creations-view";
import { getCreations } from "@/features/creations/queries";
import { getText } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { locale, t } = await getText();
  const creations = await getCreations(locale);
  return creations.length > 0 ? { title: t.creations.title, description: t.creations.description, openGraph: { images: [creations[0].cover.picture.src] } } : {};
}

/** The finished pieces. Without a published one there is no such page. */
export default async function CreationsPage() {
  const { locale, t, href } = await getText();
  const creations = await getCreations(locale);
  if (creations.length === 0) notFound();
  return <CreationsView creations={creations} t={t} href={href} />;
}
