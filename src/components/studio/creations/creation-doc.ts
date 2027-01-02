/*
 * What the Studio screens of creations know without being drawn: the parts of
 * the editor and which part a problem belongs to, what the library says of
 * the pictures, and the search for a design. Plain code, so it runs in the
 * browser and on the server, and is tested.
 */
import type { EditorPicture } from "@/components/studio/editor/thumb";
import { creationPictureProblems, creationProblems, pictureName, type CreationDoc } from "@/features/creations/doc";
import type { Design } from "@/features/creations/studio";
import type { CreationPicture, CreationPictures } from "@/features/creations/types";
import type { StudioMedia } from "@/features/media/studio";
import { plainWords } from "@/features/products/summary";

/** Why a design visualization cannot be one of the pictures, as a sentence. */
export const onlyRealPieces = "Creations show real photographs and films of finished pieces only.";

export type CreationPart = "title" | "pictures" | "details" | "permission" | "address";
export const creationParts: readonly { key: CreationPart; title: string }[] = [
  { key: "title", title: "Title and story" },
  { key: "pictures", title: "Pictures" },
  { key: "details", title: "Details" },
  { key: "permission", title: "Permission" },
  { key: "address", title: "Address" },
];

/** True for a problem of the source, the permission or the approval date, which a testimonial words in the same way. */
export const isAboutConsent = (problem: string) => /^(Write the|The) (source|permission)\b|\bapproval date\b/.test(problem);

/** The part of the editor a problem is about, going by its wording. */
export function creationPartOf(problem: string): CreationPart | undefined {
  if (isAboutConsent(problem)) return "permission";
  if (/^The title|English title|\bstory\b/.test(problem)) return "title";
  if (/^Picture \d|^The first picture|^A picture |photograph or film|pictures and films/.test(problem)) return "pictures";
  if (/\bfinish date\b|\bdesign\b/.test(problem)) return "details";
  return /\baddress\b/.test(problem) ? "address" : undefined;
}

/** Everything that stops publishing, as far as the page can tell: `library` is what it knows of the pictures. */
export const problemsOnPage = (doc: CreationDoc, library: CreationPictures, today: string): string[] => [
  ...creationProblems(doc, today),
  ...creationPictureProblems(doc.pictures, library),
  ...missingFrom(doc.pictures, library),
];

/** What is no longer in the library, as `publishRecord` words it. */
const missingFrom = (ids: readonly string[], library: CreationPictures): string[] => ids.flatMap((id, index) => (library[id] ? [] : [`${pictureName(index)} is no longer in the library. Choose another one, or take it out.`]));

/** What the person should know before publishing what the preview shows: only what the page itself cannot say. */
export const notesBeforePublishing = (doc: Pick<CreationDoc, "pictures">, library: CreationPictures): string[] => [
  ...(doc.pictures.length === 0 ? ["There is no picture yet, so the page has only its words. Add a photograph in the editor."] : []),
  ...creationPictureProblems(doc.pictures, library),
  ...missingFrom(doc.pictures, library),
];

/** The problems of one picture, in the words for its own row. */
export const problemsOfPicture = (problems: string[], index: number): string[] =>
  problems.filter((problem) => problem.startsWith(`${pictureName(index)} `) || (index === 0 && problem.startsWith("The first picture ")));

/** The problems of the list as a whole. */
export const problemsOfList = (problems: string[]): string[] => problems.filter((problem) => creationPartOf(problem) === "pictures" && !/^Picture \d|^The first picture/.test(problem));

/** A picture or a film as the window that chooses them gives it, in the shape the page gets from the server. */
export function asCreationPicture({ id, src, srcSet, videoSrc, width, height, focalX, focalY, alt, caption, visualization }: StudioMedia): CreationPicture {
  return {
    id,
    picture: src ? { src, ...(srcSet ? { srcSet, ...(width && height ? { width, height } : {}) } : {}), focalX, focalY } : null,
    ...(width && height ? { width, height } : {}),
    ...(videoSrc ? { film: { src: videoSrc } } : {}),
    alt,
    caption,
    visualization,
  };
}

/** The same picture for a small frame of Studio. */
export const asThumb = ({ picture, alt, visualization }: CreationPicture): EditorPicture => ({ ...picture, src: picture?.src ?? null, alt, visualization });

/** How many designs a search shows at most. */
export const designsShown = 6;

/** The designs whose name or reference holds every word that was typed. The form for an order added by hand finds its piece the same way. */
export function designsFound<Found extends Pick<Design, "id" | "name">>(designs: Found[], typed: string): Found[] {
  const words = plainWords(typed).split(" ").filter(Boolean);
  if (words.length === 0) return [];
  return designs.filter((design) => {
    const text = plainWords(`${design.id} ${design.name}`);
    return words.every((word) => text.includes(word));
  });
}
