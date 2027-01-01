import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { listCaption, ListNote, PictureMark, SitePicture } from "@/components/site/picture";
import { buttonVariants } from "@/components/ui/button";
import { priceLine } from "@/features/products/price";
import { toSummary } from "@/features/products/summary";
import type { Product } from "@/features/products/types";
import { cn } from "@/lib/utils";
import { HeadingWords, type HomeSectionProps } from "./section";

type ArrivalsProps = HomeSectionProps & {
  /** The newest first, 2 to 8 of them. */
  pieces: Product[];
};

/**
 * How the section is divided on a wide screen, by the number of pieces: the
 * newest stands at the left and the heading and the others at the right, and
 * neither side ends before the other. `rows` is for tablets, where the newest
 * stands beside the heading and as many others as fit.
 */
function layoutOf(count: number) {
  if (count === 2) return { rows: "md:row-span-2", newest: "lg:col-[1/8]", side: "lg:col-[8/-1]", others: "lg:grid-cols-1" };
  if (count === 3) return { rows: "md:row-span-3", newest: "lg:col-[1/6]", side: "lg:col-[6/-1]", others: "lg:grid-cols-2" };
  if (count === 4) return { rows: "md:row-span-4", newest: "lg:col-[1/5]", side: "lg:col-[5/-1]", others: "lg:grid-cols-3" };
  if (count === 5) return { rows: "md:row-span-4", newest: "lg:col-[1/5]", side: "lg:col-[5/-1]", others: "lg:grid-cols-2" };
  return { rows: "md:row-span-4", newest: "lg:col-[1/6]", side: "lg:col-[6/-1]", others: "lg:grid-cols-2" };
}

/** One of the others: a small picture with its words beside it, or above them where up to three stand side by side. */
function otherOf(count: number) {
  if (count === 2) return { link: "md:block", picture: "lg:aspect-square", words: "md:mt-3", sizes: "(min-width: 1024px) 40vw, (min-width: 768px) 46vw, 6rem" };
  if (count === 3) return { link: "md:grid-cols-[10rem_minmax(0,1fr)] lg:block", picture: "", words: "lg:mt-3", sizes: "(min-width: 1024px) 28vw, (min-width: 768px) 10rem, 6rem" };
  if (count === 4) return { link: "md:grid-cols-[7rem_minmax(0,1fr)] lg:block", picture: "", words: "lg:mt-3", sizes: "(min-width: 1024px) 20vw, 7rem" };
  if (count === 5) return { link: "md:grid-cols-[7rem_minmax(0,1fr)] lg:grid-cols-[8rem_minmax(0,1fr)] xl:grid-cols-[10rem_minmax(0,1fr)]", picture: "", words: "", sizes: "(min-width: 1280px) 10rem, 8rem" };
  return { link: "md:grid-cols-[7rem_minmax(0,1fr)] lg:grid-cols-[6rem_minmax(0,1fr)] lg:gap-3 xl:grid-cols-[8rem_minmax(0,1fr)] xl:gap-4", picture: "", words: "", sizes: "(min-width: 1280px) 8rem, 7rem" };
}

/**
 * The designs that joined the shop last. The newest stands large at the left;
 * the heading hangs at the top right, and the others stand under it on the
 * same base line. On a phone they follow each other.
 */
export function Arrivals({ section: { texts }, pieces, locale, t, href }: ArrivalsProps) {
  const [newest, ...others] = pieces;
  const summaries = pieces.map(toSummary);
  const caption = listCaption(summaries, t.shop);
  const layout = layoutOf(pieces.length);
  const other = otherOf(pieces.length);

  const main = newest.images[0];
  // Of two pieces the newest stands in a wide frame, where its picture in a room fits better. Both must be of the same kind, because one line speaks for them.
  const scene = pieces.length === 2 ? newest.images.find((image) => image.role === "scene" && image.visualization === main?.visualization) : undefined;
  const newestMark = caption.markOf(summaries[0]);
  const zoom = "transition-transform duration-700 ease-(--ease-luxury) motion-reduce:transition-none";

  return (
    <section aria-labelledby="arrivals" className="section">
      <div className="wrap">
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-12 lg:grid-rows-[auto_1fr]">
          <div className={cn("reveal md:col-start-2 md:row-start-1 lg:pl-6", layout.side)}>
            <h2 id="arrivals">
              <HeadingWords texts={texts} />
            </h2>
            {texts.body ? <p className="mt-3 max-w-md text-muted">{texts.body}</p> : null}
          </div>

          <article className={cn("reveal md:col-start-1 md:row-start-1 lg:row-span-2", layout.rows, layout.newest)}>
            <Link href={href(`/shop/${newest.slug}`)} className="tilt-card group flex h-full flex-col">
              {/* As tall as what stands beside it, and at least upright. Beside two to four others at least square: an upright one would leave a large empty place under the heading. */}
              <div
                className={cn(
                  "shine relative aspect-[4/5] grow overflow-hidden rounded-(--radius-image) border border-line bg-surface transition-colors duration-(--duration-hover) group-hover:border-gold",
                  pieces.length === 2 ? "lg:aspect-auto lg:min-h-80" : pieces.length < 6 && "lg:aspect-square",
                )}
              >
                {main ? <SitePicture picture={main} alt={main.alt} sizes="(min-width: 1024px) 42vw, (min-width: 768px) 46vw, 92vw" frame={4 / 5} className={cn(zoom, "group-hover:scale-[1.05]", scene && "lg:hidden")} /> : null}
                {scene ? <SitePicture picture={scene} alt={scene.alt} sizes="(min-width: 1280px) 70vw, 90vw" frame={1} className={cn(zoom, "group-hover:scale-[1.05] max-lg:hidden")} /> : null}
                {newestMark ? <PictureMark bottom>{newestMark}</PictureMark> : null}
              </div>
              <h3 className="type-h2 mt-4 transition-colors duration-(--duration-micro) group-hover:text-accent-strong">{newest.name}</h3>
              <p className="type-caption mt-2">{newest.subtitle}</p>
              <p className="mt-1 text-(length:--text-small) text-accent">{priceLine(summaries[0], locale, t)}</p>
            </Link>
          </article>

          {/* On a phone and a tablet each piece takes its own place in the grid around it. */}
          <ul role="list" className={cn("max-lg:contents lg:grid lg:row-start-2 lg:gap-6 lg:self-end lg:pl-6", layout.side, layout.others)}>
            {others.map((piece, index) => {
              const picture = piece.images[0];
              const mark = caption.markOf(summaries[index + 1]);
              return (
                <li key={piece.id} className="min-w-0">
                  <Link href={href(`/shop/${piece.slug}`)} className={cn("group grid grid-cols-[6rem_minmax(0,1fr)] items-center gap-4", other.link)}>
                    <div className={cn("relative aspect-[4/5] overflow-hidden rounded-(--radius-image) border border-line bg-surface", other.picture)}>
                      {picture ? <SitePicture picture={picture} alt={picture.alt} sizes={other.sizes} frame={4 / 5} className={cn(zoom, "group-hover:scale-[1.03]")} /> : null}
                    </div>
                    <div className={cn("min-w-0 wrap-break-word", other.words)}>
                      <h3 className="transition-colors duration-(--duration-micro) group-hover:text-accent-strong">{piece.name}</h3>
                      <p className="type-caption mt-1">{piece.subtitle}</p>
                      {mark ? <p className="type-caption mt-1 text-foreground">{mark}</p> : null}
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="mt-8 flex flex-col items-start gap-x-8 gap-y-5 md:flex-row md:items-center md:justify-between">
          <ListNote className="mt-0 max-md:order-last">{caption.note}</ListNote>
          <Link href={href("/shop")} className={cn(buttonVariants({ variant: "outline" }), "shrink-0 md:ml-auto")}>
            {texts.button} <ArrowRight className="nudge" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}
