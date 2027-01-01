import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { SitePicture } from "@/components/site/picture";
import { buttonVariants } from "@/components/ui/button";
import type { homePicks } from "@/features/products/home";
import { format } from "@/i18n/dictionaries";
import { pieceCaption, type HomeSectionProps } from "./section";

type CollectionsProps = HomeSectionProps & {
  collections: ReturnType<typeof homePicks>["collections"];
  /** What the owner wrote about a collection in Studio, by its slug. It comes before the site's own short text for it. */
  described: Record<string, string>;
};

/** The three collections: picture and text side by side, swapping sides, each picture reaching into the next row. */
export function Collections({ section: { texts }, collections, described, t, href }: CollectionsProps) {
  return (
    <section aria-labelledby="collections" className="section">
      <div className="wrap">
        <h2 id="collections" className="reveal">
          {texts.heading}
        </h2>
        <div className="mt-8 flex flex-col gap-12 lg:gap-16">
          {collections.map((collection, index) => {
            const flip = index % 2 === 1;
            const picture = collection.face?.images[0];
            return (
              <div key={collection.slug} className="grid items-center gap-x-16 gap-y-5 lg:grid-cols-12">
                {picture ? (
                  <Link
                    href={href(`/shop/collection/${collection.slug}`)}
                    tabIndex={-1}
                    aria-hidden="true"
                    className={`reveal group relative block aspect-[5/4] overflow-hidden rounded-(--radius-card) border border-line bg-surface lg:col-span-6 lg:aspect-[4/3] ${flip ? "lg:order-2 lg:col-start-7" : ""}`}
                  >
                    <SitePicture
                      picture={picture}
                      alt=""
                      sizes="(min-width: 1024px) 46vw, 92vw"
                      frame={5 / 4}
                      className="transition-transform duration-700 ease-(--ease-luxury) group-hover:scale-[1.03] motion-reduce:transition-none"
                    />
                  </Link>
                ) : null}
                <div className={`reveal lg:col-span-5 ${flip ? "lg:order-1 lg:col-start-1" : "lg:col-start-8"}`}>
                  <p className="type-caption tabular-nums">{format(t.home.designs, { count: collection.total })}</p>
                  <h3 className="type-h2 mt-1">{collection.name}</h3>
                  <p className="mt-3 max-w-md text-muted">{described[collection.slug] ?? (t.home.collections as Record<string, string>)[collection.slug]}</p>
                  <ul className="mt-4 flex flex-wrap gap-x-6">
                    {collection.categories.map((group) => (
                      <li key={group.category.slug}>
                        <Link
                          href={`${href("/shop")}?category=${group.category.slug}`}
                          className="flex min-h-11 items-center text-(length:--text-small) transition-colors duration-(--duration-micro) hover:text-accent-strong"
                        >
                          <span className="link-underline pb-0.5">{group.category.name}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                  <Link href={href(`/shop/collection/${collection.slug}`)} className={`${buttonVariants({ variant: "outline" })} mt-4`}>
                    {texts.button} <ArrowRight className="nudge" aria-hidden="true" />
                  </Link>
                  {collection.face ? <p className="type-caption mt-4">{pieceCaption(collection.face, t)}</p> : null}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
