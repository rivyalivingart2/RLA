import { sql } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/db/client";
import { testimonials, type ContentStatus } from "@/db/schema";
import { listColumns } from "@/features/content/records";
import type { Staff } from "@/features/staff/store";
import { testimonialLimits } from "./doc";
import { testimonialOrder } from "./load";

/*
 * What only the Studio list of testimonials needs. Drafts, publishing, hiding,
 * the order and deleting go through src/features/content/records.ts, with the
 * kind `testimonial`.
 */

/** One line of the list. What was never published is shown as its draft has it. */
export type StudioTestimonialRow = {
  id: string;
  /** What the actions are sent for a ticked row. A testimonial has no address, so it is the id. */
  slug: string;
  /** The name as the customer agreed to be named. */
  name: string;
  /** The whole quote in English. */
  quote: string;
  rating: number | null;
  status: ContentStatus;
  /** Counts every save. The list sends it back with what is ticked. */
  version: number;
  /** True when edits are saved that visitors do not see yet. */
  hasDraft: boolean;
  /** Who saved those edits. */
  draftBy?: string;
  publishedAt: Date | null;
  updatedAt: Date;
};

/** The stars of a waiting draft. The database hands them over as text, and anything that is no rating reads as none: one draft that cannot be read must not close the list, which is the way to hide the others. */
const { min, max } = testimonialLimits.rating;
const starsOf = z.coerce.number().int().min(min).max(max).nullable().catch(null);

/**
 * Every testimonial, those still being written among them. The published ones
 * stand in the order of the website, which is also the order that
 * `arrangeRecords` changes. Every signed-in staff member may see the list.
 */
export async function listTestimonials(db: Db, staff: Staff): Promise<StudioTestimonialRow[]> {
  void staff;
  const { columns, draftText } = listColumns("testimonial");
  const rows = await db
    .select({
      ...columns,
      name: testimonials.authorName,
      quote: sql<string>`${testimonials.quote}->>'en'`,
      rating: testimonials.rating,
      draftName: sql<string | null>`nullif(${testimonials.draft}->'doc'->>'authorName', '')`,
      draftQuote: draftText("quote"),
      draftRating: sql<string | null>`${testimonials.draft}->'doc'->>'rating'`,
    })
    .from(testimonials)
    .orderBy(...testimonialOrder);
  return rows.map(({ draftName, draftQuote, draftRating, draftBy, ...row }) => {
    const asDrafted = row.publishedAt === null && row.hasDraft ? { name: draftName ?? row.name, quote: draftQuote ?? row.quote, rating: starsOf.parse(draftRating) } : {};
    return { ...row, ...asDrafted, ...(draftBy ? { draftBy } : {}) };
  });
}
