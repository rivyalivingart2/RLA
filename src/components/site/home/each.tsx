import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { listCaption, ListNote } from "@/components/site/picture";
import { ProductCard } from "@/components/site/product-card";
import { buttonVariants } from "@/components/ui/button";
import { priceLine } from "@/features/products/price";
import { toSummary } from "@/features/products/summary";
import type { Product } from "@/features/products/types";
import { format } from "@/i18n/dictionaries";
import { HeadingWords, type HomeSectionProps } from "./section";

type EachProps = HomeSectionProps & {
  /** One piece from each category. */
  pieces: Product[];
  /** How many designs the shop has. */
  total: number;
};

/** One piece from each category, in a row that scrolls sideways. */
export function Each({ section: { texts }, pieces, total, locale, t, href }: EachProps) {
  const row = pieces.map(toSummary);
  const caption = listCaption(row, t.shop);
  return (
    <section aria-labelledby="each" className="section glow-emerald">
      <div className="wrap flex flex-wrap items-end justify-between gap-4">
        <div className="reveal">
          <h2 id="each">
            <HeadingWords texts={texts} />
          </h2>
          {texts.body ? <p className="mt-3 text-muted">{format(texts.body, { count: row.length })}</p> : null}
        </div>
        <Link href={href("/shop")} className={buttonVariants({ variant: "outline" })}>
          {format(texts.button, { count: total })} <ArrowRight className="nudge" aria-hidden="true" />
        </Link>
      </div>
      <ul
        tabIndex={0}
        aria-labelledby="each"
        className="bleed-row mt-8 flex snap-x snap-mandatory gap-4 overflow-x-auto pb-4 [scrollbar-width:thin] sm:gap-6"
      >
        {row.map((product) => (
          <li key={product.id} className="w-[62vw] shrink-0 snap-start sm:w-64">
            <ProductCard product={product} href={href(`/shop/${product.slug}`)} price={priceLine(product, locale, t)} sizes="(min-width: 640px) 16rem, 62vw" mark={caption.markOf(product)} />
          </li>
        ))}
      </ul>
      <div className="wrap">
        <ListNote className="mt-4">{caption.note}</ListNote>
      </div>
    </section>
  );
}
