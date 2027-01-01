import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TestimonialsView } from "@/components/site/testimonials/testimonials-view";
import { getLiveSections } from "@/features/home/queries";
import { getTestimonials } from "@/features/testimonials/queries";
import { getText } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getText();
  return (await getLiveSections()).testimonials ? { title: t.testimonials.title, description: t.testimonials.description } : {};
}

/** What customers said. Without a published testimonial there is no such page. */
export default async function TestimonialsPage() {
  const { locale, t, href } = await getText();
  const testimonials = await getTestimonials(locale);
  if (testimonials.length === 0) notFound();
  return <TestimonialsView testimonials={testimonials} locale={locale} t={t} href={href} creations={(await getLiveSections()).creations} />;
}
