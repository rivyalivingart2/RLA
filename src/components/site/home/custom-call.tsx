import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { SitePicture } from "@/components/site/picture";
import { buttonVariants } from "@/components/ui/button";
import type { Product } from "@/features/products/types";
import { HeadingWords, pieceCaption, type HomeSectionProps } from "./section";

type CustomCallProps = HomeSectionProps & {
  /** The piece that is shown where the owner has chosen no picture. */
  piece?: Product;
};

/** The call to order something of one's own: a picture across the page, fading out at its top and bottom edges. */
export function CustomCall({ section: { texts, pictures }, piece, t, href }: CustomCallProps) {
  const own = pictures.picture;
  const picture = own ?? piece?.images[0];
  const caption = own ? (own.visualization ? `${t.common.visualization}.` : undefined) : piece && pieceCaption(piece, t);
  return (
    <section aria-labelledby="custom" className="relative isolate overflow-hidden py-[calc(var(--section-space)*1.75)]">
      {picture ? (
        <div aria-hidden="true" className="absolute inset-0 -z-10 [mask-image:linear-gradient(to_bottom,transparent,black_22%,black_78%,transparent)]">
          <SitePicture picture={picture} alt="" sizes="100vw" frame={1 / 2} />
          <div className="absolute inset-0 bg-linear-to-r from-background/95 from-20% via-background/75 via-55% to-background/30" />
        </div>
      ) : null}
      <div className="wrap reveal">
        <h2 id="custom" className="max-w-2xl">
          <HeadingWords texts={texts} />
        </h2>
        {texts.body ? <p className="type-lead mt-4 max-w-xl">{texts.body}</p> : null}
        <Link href={href("/custom-order")} className={`${buttonVariants()} mt-7`}>
          {texts.button} <ArrowRight className="nudge" aria-hidden="true" />
        </Link>
        {caption ? <p className="type-caption mt-8">{caption}</p> : null}
      </div>
    </section>
  );
}
