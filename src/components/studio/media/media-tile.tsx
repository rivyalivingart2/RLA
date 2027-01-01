import { Film, Play } from "lucide-react";
import Link from "next/link";
import { memo } from "react";
import { FillPicture } from "@/components/studio/fill-picture";
import { counted } from "@/components/studio/format";
import type { MediaItem } from "@/features/media/studio";
import { shows } from "./words";

/** What the grid needs of a library item. */
export type LibraryItem = Pick<MediaItem, "id" | "kind" | "src" | "srcSet" | "alt" | "visualization" | "focalX" | "focalY" | "useCount">;

/** The grid of the library: two in a row on a phone, and as many as fit at 10 rem or more on a wider screen. */
export const gridClasses = "grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(10rem,1fr))]";

/** One item of the library: a picture with its description under it, and the whole of it a link to its own page. Drawn again only when the server has something new about it. */
export const MediaTile = memo(function MediaTile({ item }: { item: LibraryItem }) {
  const words = item.alt.en.trim();
  const film = item.kind === "video";
  const what = shows(item.kind, item.visualization);
  const used = item.useCount > 0 ? `Used in ${counted(item.useCount, "place", "places")}` : "Not used";
  return (
    <Link href={`/studio/media/${item.id}`} className="group flex h-full flex-col gap-1.5 rounded-(--radius-image)">
      <span className="relative grid aspect-square w-full place-items-center overflow-hidden rounded-(--radius-image) border border-line bg-surface transition-colors duration-(--duration-micro) group-hover:border-gold">
        {item.src ? (
          <FillPicture src={item.src} srcSet={item.srcSet} focalX={item.focalX} focalY={item.focalY} sizes="(min-width: 640px) 200px, 46vw" />
        ) : (
          <span className="flex flex-col items-center gap-2 p-2 text-center text-(length:--text-small) text-muted">
            {film ? <Film aria-hidden="true" className="size-6" /> : null}
            {film ? "No still picture" : "Cannot be shown"}
          </span>
        )}
        {film && item.src ? (
          <span aria-hidden="true" className="absolute grid size-11 place-items-center rounded-full bg-scrim text-foreground">
            <Play className="size-5 translate-x-px" />
          </span>
        ) : null}
      </span>
      <span className={words ? "line-clamp-2 leading-snug wrap-anywhere transition-colors duration-(--duration-micro) group-hover:text-accent-strong" : "leading-snug text-warning"}>{words || "No description yet"}</span>
      <span className="type-caption text-balance leading-snug *:block">
        <span>{film && item.visualization ? `Video · ${what}` : what}</span> <span>{used}</span>
      </span>
    </Link>
  );
});
