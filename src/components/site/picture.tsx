import Image, { getImageProps } from "next/image";
import type { ComponentProps, CSSProperties } from "react";
import { isSiteFile, type DrawnPicture } from "@/features/media/address";
import { cn } from "@/lib/utils";
import { FirstPicture } from "./first-picture";

/** What can be drawn: a picture of the library, or only an address, such as a file just chosen on this computer. */
type Source = Pick<DrawnPicture, "src"> & Partial<DrawnPicture>;

type SitePictureProps = {
  picture: Source;
  alt: string;
  /** How wide the frame is drawn, for the browser to fetch a file of the right size: "(min-width: 1024px) 30vw, 46vw". */
  sizes: string;
  /** The frame's width divided by its height, such as 4 / 5: the narrowest, if it changes with the screen. An upload comes in any shape, and one that is wider than its frame needs a larger copy. */
  frame?: number;
  /** Fetched at once, ahead of other pictures. Only for what is seen first on a page. */
  priority?: boolean;
  /** Nothing is cut: the whole picture stands inside the frame, drawn from the largest copy. For looking at a picture closely. */
  whole?: boolean;
  /** Anything but how the picture fits its frame, such as what happens on hover. */
  className?: string;
};

/**
 * Any picture of the site. It fills the frame around it, which must be
 * `relative` and have a size, and where it is cut the point chosen in Studio
 * stays in view.
 *
 * A file kept with the site goes through the Next.js image optimiser. An
 * upload does not: its copies are ready, and the optimiser would fetch them
 * over the network, which fails behind a host's login. A picture kept
 * elsewhere is shown as it is.
 */
export function SitePicture({ picture, alt, sizes, frame, priority = false, whole = false, className }: SitePictureProps) {
  const fit = cn(whole ? "object-contain" : "object-cover", className);
  const style = whole || centred(picture) ? undefined : { objectPosition: focusOf(picture) };
  if (isSiteFile(picture.src)) return <Image src={picture.src} alt={alt} fill sizes={sizes} priority={priority} className={fit} style={style} />;
  const upload = { ...uploadProps(picture, { sizes, frame, priority, whole }), className: cn("absolute inset-0 size-full", fit), style };
  // eslint-disable-next-line @next/next/no-img-element -- the ready copies are offered as they are
  return priority ? <FirstPicture {...upload} alt={alt} /> : <img {...upload} alt={alt} />;
}

/**
 * One picture of a piece in two crops, across the top of a page: the wide
 * one from tablets up, the tall one on a phone. It fills its frame like
 * `SitePicture`, is fetched first, and is decoration.
 */
export function HeroPicture({ wide, tall }: { wide: Source; tall: Source }) {
  const large = heroProps(wide, 4 / 5);
  const { srcSet, ...small } = heroProps(tall, 1 / 2);
  const focus = centred(wide) && centred(tall) ? undefined : ({ "--focus-wide": focusOf(wide), "--focus-tall": focusOf(tall) } as CSSProperties);
  return (
    <picture>
      <source media="(min-width: 768px)" srcSet={large.srcSet} sizes={large.sizes} />
      <source srcSet={srcSet} sizes={small.sizes} />
      {/* A plain img, for the site's own files built by getImageProps: this is how next/image offers two crops of one picture. */}
      <img
        {...small}
        alt=""
        fetchPriority="high"
        className={cn("absolute inset-0 size-full object-cover", focus && "object-(--focus-tall) md:object-(--focus-wide)")}
        style={focus ? { ...small.style, ...focus } : small.style}
      />
    </picture>
  );
}

function heroProps(picture: Source, frame: number): ComponentProps<"img"> {
  const sizes = "100vw";
  if (isSiteFile(picture.src)) return getImageProps({ src: picture.src, alt: "", fill: true, sizes, priority: true }).props;
  return { ...uploadProps(picture, { sizes, frame, priority: true }), alt: "" };
}

/** What an img needs for a picture that brings its own copies. `sizes` and `srcSet` stand before `src`, or Safari fetches the largest copy first. */
function uploadProps({ src, srcSet, width, height }: Source, { sizes, frame, priority, whole = false }: Pick<SitePictureProps, "sizes" | "frame" | "priority" | "whole">) {
  return {
    loading: priority ? ("eager" as const) : ("lazy" as const),
    fetchPriority: priority ? ("high" as const) : undefined,
    decoding: "async" as const,
    width,
    height,
    // Without a choice of copies the browser takes `src`, which is the largest.
    ...(srcSet && !whole ? { sizes: drawnSizes(sizes, width && height && frame ? width / height / frame : 1), srcSet } : {}),
    src,
  };
}

/** The sizes of a frame, for a picture that is so many times wider than its frame shows: 46vw becomes 92vw for twice as wide. */
function drawnSizes(sizes: string, wider: number): string {
  if (wider <= 1) return sizes;
  // Only the width at the end of each choice: the one in "(min-width: 1024px)" belongs to the screen.
  return sizes.replace(/([\d.]+)(vw|px|rem)(?=\s*(?:,|$))/g, (_, size: string, unit: string) => `${Math.round(Number(size) * wider)}${unit}`);
}

const centred = ({ focalX = 50, focalY = 50 }: Source) => focalX === 50 && focalY === 50;
const focusOf = ({ focalX = 50, focalY = 50 }: Source) => `${focalX}% ${focalY}%`;

/**
 * How a group of pictures says which of them are design visualizations. One
 * note under the pictures speaks for all of them. Where photographs of real
 * finished pieces are among them, each visualization carries a mark of its
 * own (`galleryMark`) and the note explains it.
 */
export function visualizationCaption(pictures: { visualization: boolean }[], labels: { visualizationNote: string; visualizationNoteMixed: string }): { marked: boolean; note?: string } {
  const some = pictures.some((picture) => picture.visualization);
  const marked = some && pictures.some((picture) => !picture.visualization);
  return { marked, note: marked ? labels.visualizationNoteMixed : some ? labels.visualizationNote : undefined };
}

/**
 * What stands on one picture of a product's own pictures. A photograph of the
 * real finished piece always says so. A visualization says so where both kinds
 * hang together; otherwise the note under them speaks for all.
 */
export const galleryMark = (picture: { visualization: boolean }, marked: boolean, labels: { visualization: string; finishedPiece: string }): string | undefined =>
  picture.visualization ? (marked ? labels.visualization : undefined) : labels.finishedPiece;

type Piece = { image?: { visualization: boolean } };

/**
 * The same for a list of pieces. One line under the list speaks for all its
 * pictures (`ListNote`). Here it is the photographs of real finished pieces
 * that carry a mark, where there are any: they are the few, and a mark on
 * nearly every card would be noise. `markOf` gives the mark of a piece's card.
 */
export function listCaption(products: Piece[], labels: { finishedPiece: string; picturesNote: string; picturesNoteMixed: string }): { note?: string; markOf: (product: Piece) => string | undefined } {
  const { marked, note } = visualizationCaption(
    products.flatMap(({ image }) => image ?? []),
    { visualizationNote: labels.picturesNote, visualizationNoteMixed: labels.picturesNoteMixed },
  );
  return { note, markOf: ({ image }) => (marked && image && !image.visualization ? labels.finishedPiece : undefined) };
}

/** The line under a list of pieces that says what their pictures are. Nothing when there is nothing to say. */
export function ListNote({ children, className }: { children?: string; className?: string }) {
  return children ? <p className={cn("type-caption mt-8 max-w-(--container-text)", className)}>{children}</p> : null;
}

/**
 * What a picture is, on the picture itself: "Design visualization" or "Photo
 * of a real finished piece". In the top corner, or
 * at the bottom where the top has buttons. Its frame must be `relative`.
 * Nothing when there is nothing to say.
 */
export function PictureMark({ children, bottom = false }: { children?: string; bottom?: boolean }) {
  if (!children) return null;
  return (
    <span className={cn("type-caption absolute left-2 max-w-[calc(100%-1rem)] rounded-(--radius-button) bg-scrim px-2 py-1 text-left text-foreground backdrop-blur-sm", bottom ? "bottom-2" : "top-2")}>{children}</span>
  );
}
