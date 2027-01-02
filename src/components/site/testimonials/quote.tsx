import type { ReactNode } from "react";
import { SitePicture } from "@/components/site/picture";
import { Stars } from "@/components/site/stars";
import type { Testimonial } from "@/features/testimonials/types";
import type { Locale } from "@/i18n/config";
import { format, type Dictionary } from "@/i18n/dictionaries";
import { cn } from "@/lib/utils";

/*
 * What a customer said, drawn as words alone: no card, no box, no stand-in
 * portrait. The length decides the size, so a short one and a long one weigh
 * the same. The parts follow the width of the place they stand in, not that
 * of the screen, so Studio shows both sizes side by side. That place needs
 * the class `@container`; `Quote` brings its own.
 */

/** The size of a quote by its length. */
export const quoteSize = (quote: string): "short" | "medium" | "long" => (quote.length <= 180 ? "short" : quote.length <= 360 ? "medium" : "long");

const sizes = { short: "type-quote-short", medium: "type-quote-medium", long: "type-quote-long" };

/** The words, between golden quotation marks. Where there is room the first mark hangs outside the line, so that the letters stand on one edge. */
export function QuoteWords({ testimonial: { quote, quoteLang }, className }: { testimonial: Pick<Testimonial, "quote" | "quoteLang">; className?: string }) {
  const parts = quote
    .split(/\n\s*\n/)
    .map((part) => part.trim())
    .filter(Boolean);
  return (
    <blockquote lang={quoteLang} className={cn(sizes[quoteSize(quote)], "min-w-0 space-y-[0.6em] wrap-break-word", className)}>
      {parts.map((part, index) => (
        <p
          key={index}
          className={cn(
            "relative whitespace-pre-line",
            index === 0 && "before:text-accent before:content-['“'] @min-[44rem]:before:absolute @min-[44rem]:before:right-full @min-[44rem]:before:pr-[0.06em]",
            index === parts.length - 1 && "after:text-accent after:content-['”']",
          )}
        >
          {part}
        </p>
      ))}
    </blockquote>
  );
}

/** Who said it: the name as the customer agreed to be named, and only what there is of a detail, stars and a photo. */
export function QuoteSignature({ testimonial: { name, detail, rating, photo }, t, className }: { testimonial: Testimonial; t: Dictionary; className?: string }): ReactNode {
  return (
    <figcaption className={cn("flex min-w-0 items-end gap-4 @min-[44rem]:flex-col @min-[44rem]:items-start", className)}>
      {photo ? (
        <span className="relative block aspect-[4/5] w-22 shrink-0 overflow-hidden rounded-(--radius-image) border border-line bg-surface @min-[44rem]:w-[clamp(6rem,13cqi,10rem)]">
          <SitePicture picture={photo} alt={photo.alt} sizes="(min-width: 768px) 10rem, 5.5rem" frame={4 / 5} />
        </span>
      ) : null}
      {/* Anywhere: this column can be narrower than one long surname. */}
      <span className="block min-w-0 wrap-anywhere">
        {rating ? <Stars rating={rating} label={format(t.reviews.ratingOf, { rating })} className="mb-1.5" /> : null}
        <span className="block font-semibold">{name}</span>
        {detail ? <span className="type-caption block">{detail}</span> : null}
      </span>
    </figcaption>
  );
}

type QuoteProps = {
  testimonial: Testimonial;
  /** The language of the page. */
  locale: Locale;
  /** The site's fixed text in the page's language. */
  t: Dictionary;
  /** The name stands at the left and the words at the right, where there is room for both side by side. Every second one of a list. */
  flip?: boolean;
};

/** One testimonial. Where there is room the name stands beside the words, on their last line; else under them. */
export function Quote({ testimonial, locale, t, flip = false }: QuoteProps) {
  const long = quoteSize(testimonial.quote) === "long";
  const words = flip
    ? long
      ? "@min-[44rem]:col-[5/-1] @min-[60rem]:col-[6/-1]"
      : "@min-[44rem]:col-[4/-1]"
    : long
      ? "@min-[44rem]:col-[1/9] @min-[60rem]:col-[1/8]"
      : "@min-[44rem]:col-[1/10]";
  const name = flip
    ? long
      ? "@min-[44rem]:col-[1/5] @min-[60rem]:col-[1/6]"
      : "@min-[44rem]:col-[1/4]"
    : long
      ? "@min-[44rem]:col-[9/-1] @min-[60rem]:col-[8/-1]"
      : "@min-[44rem]:col-[10/-1]";
  return (
    <div className="@container" lang={locale}>
      <figure className="grid gap-5 @min-[44rem]:grid-cols-12 @min-[44rem]:items-end @min-[44rem]:gap-x-6">
        <QuoteWords testimonial={testimonial} className={cn("@min-[44rem]:row-start-1", words)} />
        <QuoteSignature testimonial={testimonial} t={t} className={cn("@min-[44rem]:row-start-1", name)} />
      </figure>
    </div>
  );
}
