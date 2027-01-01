/**
 * A creation (a finished piece, shown with photographs) as Studio edits it:
 * one document that holds everything its editor shows. It goes through the
 * same engine as pages and articles: src/features/content/records.ts.
 *
 * Nothing here needs the server, so the editor in the browser uses the same
 * types, limits and checks as the server does.
 */
import { z } from "zod";
import type { LocalizedText } from "@/db/schema";
import { address, addressProblems, changedLabels, contentLimits, translationsDiffer } from "../content/docs";
import { localizedSchema } from "../products/doc";
import { changedConsentParts, consentLimits, consentProblems, consentShape, type Consent } from "./consent";
import type { CreationPictures } from "./types";

export type CreationDoc = Consent & {
  /** The address part under /creations: small letters, numbers and hyphens. */
  slug: string;
  title: LocalizedText;
  /** Plain text; an empty line separates paragraphs. May be empty. */
  story: LocalizedText;
  /** The photographs and films, by their library ids, in the order they are shown. The first stands for the creation in lists. */
  pictures: string[];
  /** The design it was made from, by the product's reference. */
  productId: string | null;
  /** The day it was finished (YYYY-MM-DD). */
  completedOn: string | null;
  /** Comes first in the section of the home page. */
  featured: boolean;
};

/** The limits of a creation. Change a limit here and nowhere else. */
export const creationLimits = { ...consentLimits, title: contentLimits.title, slug: contentLimits.slug, story: 1200, pictures: 24 } as const;

/** What may be saved as a draft. Unfinished work passes; `creationProblems` says what is missing. */
export const creationDocSchema = z.object({
  slug: address,
  title: localizedSchema(creationLimits.title, "The title"),
  story: localizedSchema(creationLimits.story, "The story"),
  pictures: z
    .array(z.uuid("A picture in the list is not from the library. Remove it and add it again."))
    .transform((ids) => [...new Set(ids.map((id) => id.toLowerCase()))])
    .pipe(z.array(z.string()).max(creationLimits.pictures, `A creation may have up to ${creationLimits.pictures} pictures and films.`)),
  productId: z.string("Choose the design from the list.").min(1, "Choose the design from the list.").max(40, "Choose the design from the list.").nullable(),
  completedOn: z.iso.date("Choose the finish date from the calendar.").nullable(),
  featured: z.boolean(),
  ...consentShape,
});

/**
 * Everything that stops a creation from being published, in plain English. An
 * empty list means it may be published. `today` is the date in India
 * (`todayInIndia`). What the library and the other records say is checked with
 * `creationPictureProblems` and against the database.
 */
export function creationProblems(doc: CreationDoc, today: string): string[] {
  const problems: string[] = [];
  if (doc.title.en.length < 2) problems.push("Write the English title, at least 2 characters.");
  if (!doc.story.en && (doc.story.hi || doc.story.gu)) problems.push("Write the story in English too, or empty it in every language.");
  if (doc.pictures.length === 0) problems.push("Add at least one photograph or film of the finished piece.");
  if (doc.completedOn && doc.completedOn > today) problems.push("The finish date is in the future. Choose the day the piece was finished, or leave it empty.");
  return [...problems, ...addressProblems(doc.slug), ...consentProblems(doc, today)];
}

/** What a picture is called in the sentences about it, by its place in the list. */
export const pictureName = (index: number) => `Picture ${index + 1}`;

/**
 * What is wrong with the pictures themselves, going by what the library says
 * of them. One that is not in `library` is no longer there, which is said in
 * the same words as for an article.
 */
export function creationPictureProblems(ids: readonly string[], library: CreationPictures): string[] {
  const problems = ids.flatMap((id, index) => {
    const item = library[id];
    if (!item) return [];
    if (item.visualization) return [`${pictureName(index)} is a design visualization. A creation shows photographs and films of finished pieces only, so take it out.`];
    return item.alt.en.trim() ? [] : [`${pictureName(index)} has no description. Open it in the library and write one.`];
  });
  const first = library[ids[0] ?? ""];
  if (first && !first.picture) problems.push("The first picture is a film without a still, so lists would have nothing to show. Put a photograph first.");
  return problems;
}

/** True when two lists hold the same ids in the same order. */
const sameOrder = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((id, index) => id === b[index]);

/** The parts that differ between two versions of a creation, as plain labels. Empty when nothing differs. */
export function changedCreationParts(before: CreationDoc, after: CreationDoc): string[] {
  return changedLabels([
    ["Title", before.title.en !== after.title.en],
    ["Story", before.story.en !== after.story.en],
    ["Pictures", !sameOrder(before.pictures, after.pictures)],
    ["Made from the design", before.productId !== after.productId],
    ["Finish date", before.completedOn !== after.completedOn],
    ["Featured", before.featured !== after.featured],
    ["Address", before.slug !== after.slug],
    ...changedConsentParts(before, after),
    ["Translations", translationsDiffer([[before.title, after.title], [before.story, after.story]])],
  ]);
}
