import Image, { getImageProps } from "next/image";
import type { ComponentProps, CSSProperties } from "react";
import { isSiteFile, type DrawnPicture } from "@/features/media/address";
import { cn } from "@/lib/utils";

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
  // eslint-disable-next-line @next/next/no-img-element -- the ready copies are offered as they are
  return <img {...uploadProps(picture, { sizes, frame, priority, whole })} alt={alt} className={cn("absolute inset-0 size-full", fit)} style={style} />;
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
 * own (`VisualizationMark`) and the note explains the mark.
 */
export function visualizationCaption(pictures: { visualization: boolean }[], labels: { visualizationNote: string; visualizationNoteMixed: string }): { marked: boolean; note?: string } {
  const some = pictures.some((picture) => picture.visualization);
  const marked = some && pictures.some((picture) => !picture.visualization);
  return { marked, note: marked ? labels.visualizationNoteMixed : some ? labels.visualizationNote : undefined };
}

/** "Design visualization", on the picture itself, in the top corner: the gallery's button to see it larger is at the bottom. Its frame must be `relative`. */
export function VisualizationMark({ children }: { children: string }) {
  return <span className="type-caption absolute left-2 top-2 max-w-[calc(100%-1rem)] rounded-(--radius-button) bg-scrim px-2 py-1 text-left text-foreground backdrop-blur-sm">{children}</span>;
}
