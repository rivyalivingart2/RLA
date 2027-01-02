import Link from "next/link";
import { PictureMark, SitePicture } from "@/components/site/picture";
import type { CreationSummary } from "@/features/creations/types";
import { groupOf, shapeOf } from "@/features/creations/wall";
import type { DrawnPicture } from "@/features/media/address";
import type { Dictionary } from "@/i18n/dictionaries";
import { cn } from "@/lib/utils";
import { frameClass, WordsBeside, zoomClass, type Place } from "./wall";

/** The name of a piece under its picture: small under a small one. At most two lines. */
export const nameClass = (small: boolean) =>
  cn("line-clamp-2 transition-colors duration-(--duration-micro) group-hover:text-accent-strong", small ? "text-(length:--text-body)" : "text-(length:--text-h3)", "leading-[1.3]");

/** A photograph with its own size in pixels, for the large view. The library knows that of a file of the site as well. */
export const withSize = ({ picture, width, height }: { picture: DrawnPicture; width?: number; height?: number }) => ({ ...picture, ...(width && height ? { width, height } : {}) });

type PieceLinkProps = { piece: CreationSummary; place: Place; href: (path: string) => string; t: Dictionary };

/** A finished piece as one link to its page: its picture and its name. A film shows its still, and says that it is one. */
function PieceLink({ piece, place: { shape, small, sizes }, href, t }: PieceLinkProps) {
  return (
    <Link href={href(`/creations/${piece.slug}`)} className="group flex grow flex-col">
      <span className={frameClass}>
        <SitePicture picture={piece.cover.picture} alt={piece.cover.alt} sizes={sizes} frame={shape} className={zoomClass} />
        {piece.cover.film ? <PictureMark>{t.creations.film}</PictureMark> : null}
      </span>
      <h3 className={cn("mt-3 wrap-break-word", nameClass(small))}>{piece.title}</h3>
    </Link>
  );
}

type PiecesBesideWordsProps = {
  /** One to three. */
  pieces: CreationSummary[];
  href: (path: string) => string;
  t: Dictionary;
} & Pick<Parameters<typeof WordsBeside>[0], "words" | "foot">;

/** One row of the wall with words at its left: the finished pieces on the home page, and others at the end of a piece's own page. */
export function PiecesBesideWords({ pieces, href, t, ...words }: PiecesBesideWordsProps) {
  const shapes = pieces.map(({ cover }) => shapeOf(cover));
  const group = groupOf(shapes);
  return group ? <WordsBeside {...words} group={group} shapes={shapes} height="section" draw={(place) => <PieceLink piece={pieces[place.index]} place={place} href={href} t={t} />} /> : null;
}
