/*
 * What the screens of creations and of testimonials have in common. Both show
 * what a customer allowed, and both are arranged by hand. Plain code, so it
 * runs in the browser and on the server, and is tested.
 */
import { editorHref, nouns } from "@/components/studio/content/content-doc";
import type { ContentStatus } from "@/db/schema";
import type { ConsentKind } from "@/features/content/records";

/** The list of creations or of testimonials in Studio. */
export const listHref = (kind: ConsentKind) => `/studio/${nouns[kind][1]}`;

/** What deleting takes away, for the question before it. */
export function goneForGood(kind: ConsentKind, status: ContentStatus): string {
  const gone = {
    creation:
      "Its page, its story, the permission and its whole history are deleted. This cannot be undone. Its pictures stay in the library, because something else may use them. Whoever has the address of one can open it until you delete it there too.",
    testimonial:
      "The quote, the name, the permission and the whole history are deleted. This cannot be undone. A photo stays in the library, because something else may use it. Whoever has its address can open it until you delete it there too.",
  }[kind];
  return status === "published" ? `${gone} To take it off the website only, hide it instead.` : gone;
}

/** What both hand to the frame of their editor. */
export const consentFrame = (kind: ConsentKind, record: { id: string; slug: string; status: ContentStatus }) => ({
  trail: [{ label: kind === "creation" ? "Creations" : "Testimonials", href: listHref(kind) }],
  href: editorHref(kind, record),
  deleteText: goneForGood(kind, record.status),
  forGood: true,
});
