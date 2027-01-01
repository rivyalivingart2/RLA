/* What the library calls its items. Each of these is written here once, so that it reads the same everywhere. */
import type { MediaKind } from "@/features/media/rules";

/** What a picture or a film shows, as the library calls it. */
export const shows = (kind: MediaKind, visualization: boolean): string => (visualization ? "Design visualization" : `${kind === "video" ? "Film" : "Photo"} of a real finished piece`);

/** What the item is called in a sentence. */
export const nounOf = (kind: MediaKind): "picture" | "video" => (kind === "video" ? "video" : "picture");

/** True of every video for now. Goes once a page of the website can show a film from the library. */
export const videosWait = "Videos can be kept here, but no page of the website shows them yet.";
