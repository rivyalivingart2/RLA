import { ArrowRight, MessageCircle } from "lucide-react";
import Link from "next/link";
import type { CSSProperties } from "react";
import { HeroPicture } from "@/components/site/picture";
import { buttonVariants } from "@/components/ui/button";
import type { Product } from "@/features/products/types";
import { cn } from "@/lib/utils";
import type { HomeSectionProps } from "./section";

type HeroProps = HomeSectionProps & {
  /** The piece whose pictures are shown where the owner has chosen none. */
  piece?: Product;
};

/** What a part of the caption is about: the crop for wide screens, the one for phones, or both. */
type Crops = { wide: boolean; tall: boolean };

/** Shows a part of the caption only on the screens it is about. */
const onlyOn = ({ wide, tall }: Crops) => (wide && tall ? undefined : wide ? "max-md:hidden" : "md:hidden");

/** The opening: one picture across the whole screen, fading into the page below it. */
export function Hero({ section: { texts, pictures }, piece, t, href }: HeroProps) {
  const own = { wide: pictures.wide !== null, tall: pictures.tall !== null };
  // The wide room scene from tablets up, the main picture on a phone.
  const tall = pictures.tall ?? piece?.images[0] ?? pictures.wide;
  const wide = pictures.wide ?? piece?.images.find((image) => image.role === "scene") ?? piece?.images[0] ?? pictures.tall;
  // The name of the piece goes with its own pictures only, and the two crops can be of different kinds: each screen is told about the one it shows.
  const named: Crops = { wide: Boolean(piece) && !own.wide, tall: Boolean(piece) && !own.tall };
  const visualization: Crops = { wide: Boolean(wide?.visualization), tall: Boolean(tall?.visualization) };
  const namedMark: Crops = { wide: named.wide && visualization.wide, tall: named.tall && visualization.tall };
  const mark: Crops = { wide: !named.wide && visualization.wide, tall: !named.tall && visualization.tall };
  const some = (crops: Crops) => crops.wide || crops.tall;

  return (
    <section className="relative isolate flex min-h-[min(92svh,60rem)] flex-col justify-end overflow-hidden">
      {/* The picture and its shading fade out together at the bottom, so the page beneath shows through with no edge. */}
      <div aria-hidden="true" className="absolute inset-0 -z-10 [mask-image:linear-gradient(to_bottom,black_72%,transparent)]">
        {wide && tall ? <HeroPicture wide={wide} tall={tall} /> : null}
        <div className="absolute inset-0 bg-linear-to-t from-background/95 from-15% via-background/65 via-50% to-background/10" />
        <div className="absolute inset-0 bg-linear-to-r from-background/70 to-transparent to-60%" />
      </div>

      <div className="wrap pb-8 pt-40 sm:pb-12">
        {texts.eyebrow ? <p className="eyebrow follow">{texts.eyebrow}</p> : null}
        <h1 className="display mt-4">
          <span className="rise-mask">
            <span className="rise">{texts.heading}</span>
          </span>
          {texts.accent ? (
            <span className="rise-mask">
              <span className="rise accent-words" style={{ "--rise-order": 1 } as CSSProperties}>
                {texts.accent}
              </span>
            </span>
          ) : null}
        </h1>
        {texts.body ? (
          <p className="type-lead follow mt-5 max-w-xl" style={{ "--rise-order": 2 } as CSSProperties}>
            {texts.body}
          </p>
        ) : null}
        <div className="follow mt-7 flex flex-wrap gap-4" style={{ "--rise-order": 3 } as CSSProperties}>
          <Link href={href("/shop")} className={buttonVariants()}>
            {texts.shopButton} <ArrowRight className="nudge" aria-hidden="true" />
          </Link>
          <Link href={href("/contact")} className={buttonVariants({ variant: "outline" })}>
            <MessageCircle aria-hidden="true" /> {texts.talkButton}
          </Link>
        </div>
        {some(named) || some(mark) ? (
          <p className="type-caption mt-8">
            {piece && some(named) ? (
              <Link href={href(`/shop/${piece.slug}`)} className={cn("-my-3 inline-block py-3 hover:text-accent-strong", onlyOn(named))}>
                <span className="link-underline pb-0.5">{piece.name}</span>
              </Link>
            ) : null}
            {some(namedMark) ? <span className={onlyOn(namedMark)}>. {t.common.visualization}.</span> : null}
            {some(mark) ? <span className={onlyOn(mark)}>{t.common.visualization}.</span> : null}
          </p>
        ) : null}
      </div>
    </section>
  );
}
