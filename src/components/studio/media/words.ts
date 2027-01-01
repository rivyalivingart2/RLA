/* What the library calls its items. Each of these is written here once, so that it reads the same everywhere. */
import type { MediaKind } from "@/features/media/rules";

/** What a picture or a film shows, as the library calls it. */
export const shows = (kind: MediaKind, visualization: boolean): string => (visualization ? "Design visualization" : `${kind === "video" ? "Film" : "Photo"} of a real finished piece`);

/** What the item is called in a sentence. */
export const nounOf = (kind: MediaKind): "picture" | "video" => (kind === "video" ? "video" : "picture");

/** Where a film of the library has its place on the website. */
export const filmsPlace = "A film can be shown in a creation: as a still with a play button, which visitors press.";
