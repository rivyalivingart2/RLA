import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { getDb } from "@/db/client";
import type { Locale } from "@/i18n/config";
import { loadTestimonials, type StoredTestimonial } from "./load";
import { testimonialFromDoc, type Testimonial } from "./types";

async function readTestimonials(): Promise<StoredTestimonial[]> {
  "use cache";
  cacheLife("days");
  cacheTag("testimonials");
  return process.env.DATABASE_URL ? loadTestimonials(getDb()) : [];
}

/** The published testimonials in the order of the website, in one language. Never another one, also not while the site is private. Without a database there are none. */
export async function getTestimonials(locale: Locale): Promise<Testimonial[]> {
  return (await readTestimonials()).map(({ id, photo, ...testimonial }) => testimonialFromDoc(id, testimonial, photo, locale));
}
