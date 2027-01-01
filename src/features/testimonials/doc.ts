/**
 * A testimonial as Studio edits it: what a customer said, in their own words.
 * It goes through the same engine as pages and articles, by its id, because
 * it has no address of its own: src/features/content/records.ts.
 *
 * Nothing here needs the server, so the editor in the browser uses the same
 * types, limits and checks as the server does.
 */
import { z } from "zod";
import type { LocalizedText } from "@/db/schema";
import { changedLabels, line, translationsDiffer } from "../content/docs";
import type { DocPicture } from "../content/types";
import { changedConsentParts, consentLimits, consentProblems, consentShape, type Consent } from "../creations/consent";
import { localizedSchema } from "../products/doc";

export type TestimonialDoc = Consent & {
  /** Plain text; an empty line separates paragraphs. */
  quote: LocalizedText;
  /** The name as the customer agreed to be named. */
  authorName: string;
  /** Such as the city or the occasion. May be empty. */
  authorDetail: LocalizedText;
  /** 1 to 5, only as the customer gave it. Null when they gave none. */
  rating: number | null;
  /** A photograph of the library the customer agreed to have shown, by its id. */
  photoId: string | null;
};

/** The limits of a testimonial. Change a limit here and nowhere else. */
export const testimonialLimits = { ...consentLimits, quoteMin: 10, quote: 600, authorName: 80, authorDetail: 80, rating: { min: 1, max: 5 } } as const;

const { rating } = testimonialLimits;
const ratingRule = `A rating is a whole number from ${rating.min} to ${rating.max}, or none.`;

/** What may be saved as a draft. Unfinished work passes; `testimonialProblems` says what is missing. */
export const testimonialDocSchema = z.object({
  quote: localizedSchema(testimonialLimits.quote, "The quote"),
  authorName: line(testimonialLimits.authorName, "The name"),
  authorDetail: localizedSchema(testimonialLimits.authorDetail, "The detail"),
  rating: z.number(ratingRule).int(ratingRule).min(rating.min, ratingRule).max(rating.max, ratingRule).nullable(),
  photoId: z
    .uuid("The customer's photo is not from the library. Choose it again.")
    .transform((id) => id.toLowerCase())
    .nullable(),
  ...consentShape,
});

/**
 * Everything that stops a testimonial from being published, in plain English.
 * An empty list means it may be published. `today` is the date in India
 * (`todayInIndia`). What the library says of the photo is checked with
 * `testimonialPhotoProblems`.
 */
export function testimonialProblems(doc: TestimonialDoc, today: string): string[] {
  const problems: string[] = [];
  if (doc.quote.en.length < testimonialLimits.quoteMin) problems.push(`Write the quote in English, at least ${testimonialLimits.quoteMin} characters.`);
  if (!doc.authorName) problems.push("Write the name, as the customer agreed to be named.");
  if (!doc.authorDetail.en && (doc.authorDetail.hi || doc.authorDetail.gu)) problems.push("Write the detail in English too, or empty it in every language.");
  return [...problems, ...consentProblems(doc, today)];
}

/** What is wrong with the customer's photo itself, going by what the library says of it. Nothing when it is not in the library: that is said elsewhere. */
export function testimonialPhotoProblems(photo: Pick<DocPicture, "alt" | "visualization"> | undefined): string[] {
  if (photo?.visualization) return ["The customer's photo is a design visualization. Choose a photograph, or take it out."];
  return photo && !photo.alt.en.trim() ? ["The customer's photo has no description. Open it in the library and write one."] : [];
}

/** The parts that differ between two versions of a testimonial, as plain labels. Empty when nothing differs. */
export function changedTestimonialParts(before: TestimonialDoc, after: TestimonialDoc): string[] {
  return changedLabels([
    ["Quote", before.quote.en !== after.quote.en],
    ["Name", before.authorName !== after.authorName],
    ["Detail", before.authorDetail.en !== after.authorDetail.en],
    ["Rating", before.rating !== after.rating],
    ["Photo", before.photoId !== after.photoId],
    ...changedConsentParts(before, after),
    ["Translations", translationsDiffer([[before.quote, after.quote], [before.authorDetail, after.authorDetail]])],
  ]);
}
