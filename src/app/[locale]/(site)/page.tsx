import { ArrowRight, MessageCircle } from "lucide-react";
import Link from "next/link";
import { HeroPicture, listCaption, ListNote, SitePicture } from "@/components/site/picture";
import { ProductCard } from "@/components/site/product-card";
import { buttonVariants } from "@/components/ui/button";
import { homePicks } from "@/features/products/home";
import { priceLine } from "@/features/products/price";
import { getCollectionDescriptions, getProducts } from "@/features/products/queries";
import { toSummary } from "@/features/products/summary";
import type { Product } from "@/features/products/types";
import { format } from "@/i18n/dictionaries";
import { getText } from "@/i18n/server";

export default async function HomePage() {
  const { locale, t, href } = await getText();
  const products = await getProducts(locale);
  const { hero, collections: picked, row: picks, closing } = homePicks(products);
  const row = picks.map(toSummary);
  const rowCaption = listCaption(row, t.shop);
  const collections = picked.map((collection, index) => ({ ...collection, flip: index % 2 === 1 }));
  // What the owner wrote about a collection in Studio comes before the site's own short text for it.
  const described = await getCollectionDescriptions(locale);

  const heroWide = hero?.images.find((image) => image.role === "scene") ?? hero?.images[0];
  const heroTall = hero?.images[0];
  /** The name of a piece under its picture. A design visualization says so; a photograph of a finished piece does not. */
  const captionOf = (piece: Product) => (piece.images[0]?.visualization ? `${piece.name}. ${t.common.visualization}.` : piece.name);

  const steps = [
    { title: t.home.step1Title, text: t.home.step1Text },
    { title: t.home.step2Title, text: t.home.step2Text },
    { title: t.home.step3Title, text: t.home.step3Text },
  ];

  return (
    <>
      {/* Hero: one picture across the whole screen, fading into the page below it. */}
      <section className="relative isolate flex min-h-[min(92svh,60rem)] flex-col justify-end overflow-hidden">
        {/* The picture and its shading fade out together at the bottom, so the page beneath shows through with no edge. */}
        <div aria-hidden="true" className="absolute inset-0 -z-10 [mask-image:linear-gradient(to_bottom,black_72%,transparent)]">
          {/* The wide room scene from tablets up, the main picture on a phone. */}
          {heroWide && heroTall ? <HeroPicture wide={heroWide} tall={heroTall} /> : null}
          <div className="absolute inset-0 bg-linear-to-t from-background/95 from-15% via-background/65 via-50% to-background/10" />
          <div className="absolute inset-0 bg-linear-to-r from-background/70 to-transparent to-60%" />
        </div>

        <div className="wrap pb-8 pt-40 sm:pb-12">
          <p className="eyebrow follow">{t.site.slogan}</p>
          <h1 className="display mt-4">
            <span className="rise-mask">
              <span className="rise">{t.home.heroLead}</span>
            </span>
            <span className="rise-mask">
              <span className="rise accent-words" style={{ "--rise-order": 1 } as React.CSSProperties}>
                {t.home.heroAccent}
              </span>
            </span>
          </h1>
          <p className="type-lead follow mt-5 max-w-xl" style={{ "--rise-order": 2 } as React.CSSProperties}>
            {t.home.heroBody}
          </p>
          <div className="follow mt-7 flex flex-wrap gap-4" style={{ "--rise-order": 3 } as React.CSSProperties}>
            <Link href={href("/shop")} className={buttonVariants()}>
              {t.home.heroShop} <ArrowRight className="nudge" aria-hidden="true" />
            </Link>
            <Link href={href("/contact")} className={buttonVariants({ variant: "outline" })}>
              <MessageCircle aria-hidden="true" /> {t.home.heroTalk}
            </Link>
          </div>
          {hero ? (
            <p className="type-caption mt-8">
              <Link href={href(`/shop/${hero.slug}`)} className="-my-3 inline-block py-3 hover:text-accent-strong">
                <span className="link-underline pb-0.5">{hero.name}</span>
              </Link>
              {/* The two crops can be of different kinds: each screen is told about the one it shows. */}
              {heroWide?.visualization ? (
                <span className={heroTall?.visualization ? undefined : "hidden md:inline"}>. {t.common.visualization}.</span>
              ) : heroTall?.visualization ? (
                <span className="md:hidden">. {t.common.visualization}.</span>
              ) : null}
            </p>
          ) : null}
        </div>
      </section>

      {/* The three collections: picture and text side by side, swapping sides, each picture reaching into the next row. */}
      <section aria-labelledby="collections" className="section">
        <div className="wrap">
          <h2 id="collections" className="reveal">
            {t.home.collectionsTitle}
          </h2>
          <div className="mt-8 flex flex-col gap-12 lg:gap-16">
            {collections.map((collection) => (
              <div key={collection.slug} className="grid items-center gap-x-16 gap-y-5 lg:grid-cols-12">
                {collection.face?.images[0] ? (
                  <Link
                    href={href(`/shop/collection/${collection.slug}`)}
                    tabIndex={-1}
                    aria-hidden="true"
                    className={`reveal group relative block aspect-[5/4] overflow-hidden rounded-(--radius-card) border border-line bg-surface lg:col-span-6 lg:aspect-[4/3] ${collection.flip ? "lg:order-2 lg:col-start-7" : ""}`}
                  >
                    <SitePicture
                      picture={collection.face.images[0]}
                      alt=""
                      sizes="(min-width: 1024px) 46vw, 92vw"
                      frame={5 / 4}
                      className="transition-transform duration-700 ease-(--ease-luxury) group-hover:scale-[1.03] motion-reduce:transition-none"
                    />
                  </Link>
                ) : null}
                <div className={`reveal lg:col-span-5 ${collection.flip ? "lg:order-1 lg:col-start-1" : "lg:col-start-8"}`}>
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
                    {t.home.seeCollection} <ArrowRight className="nudge" aria-hidden="true" />
                  </Link>
                  {collection.face ? (
                    <p className="type-caption mt-4">
                      {captionOf(collection.face)}
                    </p>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* One piece from each category, in a row that scrolls sideways. */}
      <section aria-labelledby="each" className="section glow-emerald">
        <div className="wrap flex flex-wrap items-end justify-between gap-4">
          <div className="reveal">
            <h2 id="each">
              {t.home.eachLead} <span className="accent-words">{t.home.eachAccent}</span>
            </h2>
            <p className="mt-3 text-muted">{format(t.home.eachBody, { count: row.length })}</p>
          </div>
          <Link href={href("/shop")} className={buttonVariants({ variant: "outline" })}>
            {format(t.home.eachAll, { count: products.length })} <ArrowRight className="nudge" aria-hidden="true" />
          </Link>
        </div>
        <ul
          tabIndex={0}
          aria-labelledby="each"
          className="bleed-row mt-8 flex snap-x snap-mandatory gap-4 overflow-x-auto pb-4 [scrollbar-width:thin] sm:gap-6"
        >
          {row.map((product) => (
            <li key={product.id} className="w-[62vw] shrink-0 snap-start sm:w-64">
              <ProductCard
                product={product}
                href={href(`/shop/${product.slug}`)}
                price={priceLine(product, locale, t)}
                sizes="(min-width: 640px) 16rem, 62vw"
                mark={rowCaption.markOf(product)}
              />
            </li>
          ))}
        </ul>
        <div className="wrap">
          <ListNote className="mt-4">{rowCaption.note}</ListNote>
        </div>
      </section>

      {/* How ordering works: a real sequence, so it is numbered, along one gold line. */}
      <section aria-labelledby="ordering" className="section">
        <div className="wrap grid gap-x-16 gap-y-8 lg:grid-cols-[0.8fr_1.2fr]">
          <div className="reveal lg:sticky lg:top-32 lg:self-start">
            <h2 id="ordering">
              {t.home.stepsLead} <span className="accent-words">{t.home.stepsAccent}</span>
            </h2>
            <p className="mt-3 max-w-md text-muted">{t.home.stepsBody}</p>
          </div>
          <ol className="border-l border-line-strong">
            {steps.map((step, index) => (
              <li key={step.title} className="reveal relative pb-10 pl-8 last:pb-0 sm:pl-12">
                <span aria-hidden="true" className="absolute -left-px top-3 h-px w-5 bg-gold sm:w-8" />
                <p aria-hidden="true" className="font-serif text-(length:--text-h1) leading-none text-accent tabular-nums">
                  {index + 1}
                </p>
                <h3 className="mt-3">{step.title}</h3>
                <p className="mt-2 max-w-lg text-muted">{step.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Closing call: a picture across the page, fading out at its top and bottom edges. */}
      <section aria-labelledby="custom" className="relative isolate overflow-hidden py-[calc(var(--section-space)*1.75)]">
        {closing?.images[0] ? (
          <div aria-hidden="true" className="absolute inset-0 -z-10 [mask-image:linear-gradient(to_bottom,transparent,black_22%,black_78%,transparent)]">
            <SitePicture picture={closing.images[0]} alt="" sizes="100vw" frame={1 / 2} />
            <div className="absolute inset-0 bg-linear-to-r from-background/95 from-20% via-background/75 via-55% to-background/30" />
          </div>
        ) : null}
        <div className="wrap reveal">
          <h2 id="custom" className="max-w-2xl">
            {t.home.customLead} <span className="accent-words">{t.home.customAccent}</span>
          </h2>
          <p className="type-lead mt-4 max-w-xl">{t.home.customBody}</p>
          <Link href={href("/custom-order")} className={`${buttonVariants()} mt-7`}>
            {t.home.customAction} <ArrowRight className="nudge" aria-hidden="true" />
          </Link>
          {closing ? (
            <p className="type-caption mt-8">
              {captionOf(closing)}
            </p>
          ) : null}
        </div>
      </section>
    </>
  );
}
