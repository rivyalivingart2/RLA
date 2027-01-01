import type { CSSProperties } from "react";
import type { DocPicture } from "@/features/content/types";
import type { Locale } from "@/i18n/config";
import { pick } from "@/i18n/localized";
import { cn } from "@/lib/utils";
import { SitePicture } from "./picture";
import { pictureShape } from "./rich-look";
import { captionOf, pictureFrame } from "./rich-text";

/** How tall the cover may be, in rem, where four fifths of the screen are not less. A square one fills the text column; an upright one leaves room beside it for its caption. */
const tallestFor = (shape: number) => (shape < 0.9 ? 40 : 42);

/**
 * How wide the cover is: the text column and, from 1024 px, a little past both
 * its sides; less where it would be too tall for the screen, or would be drawn
 * at more than one and a half times its own size. Worked out before the
 * picture is there, so nothing moves when it arrives. What goes past the
 * column goes past it equally on both sides; a narrower one starts where the
 * words start.
 */
const width = cn(
  "[--past:0rem] lg:[--past:4rem] xl:[--past:6rem]",
  "[--wide:min(100%+2*var(--past),clamp(20rem,80svh,var(--tallest))*var(--shape),var(--own))]",
  "ml-[min(0px,(100%-var(--wide))/2)] w-(--wide)",
);

type ArticleCoverProps = {
  cover: DocPicture;
  locale: Locale;
  /** The caption written for the same picture in the text, when the text began with it. */
  written?: { text?: string; lang: Locale };
};

/**
 * The cover at the top of an article, in its own shape and never cut, except
 * for a very tall or a very wide one. The caption stands at its foot: beside an
 * upright picture, where there is room for it, and under any other.
 */
export function ArticleCover({ cover, locale, written }: ArticleCoverProps) {
  const shape = pictureShape(cover);
  const tallest = tallestFor(shape);
  const caption = captionOf(cover, locale, written);
  const atMost = (rem: number) => `${Math.round(Math.min(rem, tallest * shape))}rem`;
  const limits = { "--shape": shape, "--tallest": `${tallest}rem`, "--own": cover.width ? `${Math.round(cover.width * 1.5)}px` : "100rem" } as CSSProperties;
  return (
    <figure className="mt-8 flex flex-wrap items-end gap-x-5 gap-y-3" style={limits}>
      <div className={cn(pictureFrame, width, "shrink-0")} style={{ aspectRatio: shape }}>
        <SitePicture picture={cover} alt={pick(cover.alt, locale)} sizes={`(min-width: 1280px) ${atMost(54)}, (min-width: 1024px) ${atMost(50)}, (min-width: 736px) ${atMost(42)}, 92vw`} frame={shape} priority />
      </div>
      {caption ? <figcaption className="type-caption min-w-0 flex-1 basis-32">{caption}</figcaption> : null}
    </figure>
  );
}
