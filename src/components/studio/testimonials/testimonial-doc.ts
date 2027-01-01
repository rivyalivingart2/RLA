/*
 * What the Studio screens of testimonials know without being drawn: the parts
 * of the editor, which part a problem belongs to, and the photo. Plain code,
 * so it runs in the browser and on the server, and is tested.
 */
import type { DocPicture } from "@/features/content/types";
import type { StudioMedia } from "@/features/media/studio";
import { testimonialPhotoProblems, testimonialProblems, type TestimonialDoc } from "@/features/testimonials/doc";
import { isAboutConsent } from "../creations/creation-doc";

/** Why a design visualization cannot be the photo, as a sentence. */
export const onlyRealPhoto = "A testimonial shows a real photograph only.";

export type TestimonialPart = "quote" | "person" | "permission" | "looks";
export const testimonialParts: readonly { key: TestimonialPart; title: string }[] = [
  { key: "quote", title: "What the customer said" },
  { key: "person", title: "Who said it" },
  { key: "permission", title: "Permission" },
  { key: "looks", title: "This is how it looks" },
];

/** The part of the editor a problem is about, going by its wording. Nothing is ever wrong with how it looks. */
export function testimonialPartOf(problem: string): TestimonialPart | undefined {
  if (isAboutConsent(problem)) return "permission";
  if (/^(Write the|The) quote\b/.test(problem)) return "quote";
  return /\bname\b|\bdetail\b|\brating\b|\bphoto\b|^A picture /.test(problem) ? "person" : undefined;
}

/** The library's pictures the page knows of, by their id. */
export type Photos = Record<string, DocPicture>;

/** Everything that stops publishing, as far as the page can tell. */
export const problemsOnPage = (doc: TestimonialDoc, photos: Photos, today: string): string[] => {
  const photo = photos[doc.photoId ?? ""];
  // As `publishRecord` words it.
  const gone = doc.photoId && !photo ? ["The customer's photo is no longer in the library. Choose another one, or take it out."] : [];
  return [...testimonialProblems(doc, today), ...testimonialPhotoProblems(photo), ...gone];
};

/** A picture as the window that chooses it gives it, in the shape the page gets from the server. Nothing for one that cannot be shown. */
export function asPhoto({ src, srcSet, width, height, alt, caption, focalX, focalY, visualization }: StudioMedia): DocPicture | undefined {
  return src ? { src, ...(srcSet ? { srcSet } : {}), ...(width && height ? { width, height } : {}), alt, caption, focalX, focalY, visualization } : undefined;
}
