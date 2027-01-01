import { and, asc, desc, eq, sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { media, testimonials, type LocalizedText } from "@/db/schema";
import { docPicture } from "@/features/content/rich-doc";
import type { DocPicture } from "@/features/content/types";

type Database = PgDatabase<PgQueryResultHKT, Record<string, unknown>>;

/** A published testimonial with its texts in every language, as the server keeps it. `testimonialFromDoc` puts it in one. */
export type StoredTestimonial = { id: string; quote: LocalizedText; authorName: string; authorDetail: LocalizedText; rating: number | null; photo?: DocPicture };

/** The order of the website: what the owner has not moved yet stands first, the one published last on top, then what was moved, as it was arranged. */
export const testimonialOrder = [asc(testimonials.sortOrder), sql`${testimonials.publishedAt} desc nulls first`, desc(testimonials.createdAt), asc(testimonials.id)];

/**
 * The published testimonials in the order of the website. Only those, whether
 * the site is private or not: the customer may not have agreed to the others.
 * Where they come from and the permission are for staff, so they are not
 * read. Works with any Postgres driver.
 */
export async function loadTestimonials(db: Database): Promise<StoredTestimonial[]> {
  const rows = await db
    .select({ id: testimonials.id, quote: testimonials.quote, authorName: testimonials.authorName, authorDetail: testimonials.authorDetail, rating: testimonials.rating, photo: media })
    .from(testimonials)
    .leftJoin(media, and(eq(media.id, testimonials.photoId), eq(media.kind, "image")))
    .where(eq(testimonials.status, "published"))
    .orderBy(...testimonialOrder);
  return rows.map(({ photo, authorDetail, ...row }) => {
    const picture = photo && docPicture(photo);
    return { ...row, authorDetail: authorDetail ?? { en: "" }, ...(picture ? { photo: picture } : {}) };
  });
}
