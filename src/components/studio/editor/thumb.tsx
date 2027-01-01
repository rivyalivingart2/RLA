import { Film } from "lucide-react";
import { FillPicture } from "@/components/studio/fill-picture";
import { PlayMark } from "@/components/studio/play-mark";
import type { LocalizedText } from "@/db/schema";
import { cn } from "@/lib/utils";

/** A library picture as an editor shows it. `src` is null for a picture that cannot be shown yet; `srcSet` names the ready copies of an upload. `alt` is its description in the library, which the one in a draft may differ from. */
export type EditorPicture = { src: string | null; srcSet?: string; alt: LocalizedText; focalX?: number; focalY?: number; visualization: boolean };

type ThumbProps = {
  /** The picture, or nothing when the library no longer has it. */
  picture: EditorPicture | undefined;
  /** How wide the picture is drawn, for the browser to fetch a file of the right size: "96px". */
  sizes: string;
  /** The size and shape of the frame. */
  className?: string;
  /** For a film: `picture` is its still, and gets a play mark. */
  film?: boolean;
};

/**
 * A library picture at a small size, or a plain frame that says why there is
 * nothing to see. It has no description of its own: what it shows is written
 * beside it. Made of spans, so it may stand inside a button.
 */
export function Thumb({ picture, sizes, className, film = false }: ThumbProps) {
  const frame = cn("relative block shrink-0 overflow-hidden rounded-(--radius-image) border border-line bg-surface", className);
  if (!picture?.src) {
    return (
      <span className={cn(frame, "grid place-items-center p-2 text-center text-(length:--text-small) leading-snug", picture ? "text-muted" : "text-warning")}>
        {picture && film ? (
          <span className="flex flex-col items-center gap-1">
            <Film aria-hidden="true" className="size-5" />
            No still
          </span>
        ) : picture ? (
          "Cannot be shown yet"
        ) : (
          "No longer in the library"
        )}
      </span>
    );
  }
  return (
    <span className={frame}>
      <FillPicture src={picture.src} srcSet={picture.srcSet} focalX={picture.focalX} focalY={picture.focalY} sizes={sizes} />
      {film ? <PlayMark /> : null}
    </span>
  );
}
