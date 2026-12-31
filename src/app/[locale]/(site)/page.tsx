import { ArrowRight, MessageCircle } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { BotanicalLeafIcon, PreservedFlowerIcon, ResinDropIcon, ResinPieceIcon } from "@/components/icons";
import { ProductCard } from "@/components/site/product-card";
import { buttonVariants } from "@/components/ui/button";
import { getProducts } from "@/features/products/queries";
import { groupByCategory } from "@/features/products/types";
import { format } from "@/i18n/dictionaries";
import { getText } from "@/i18n/server";

export default async function HomePage() {
  const { locale, t, href } = await getText();
  const products = await getProducts(locale);
  const groups = groupByCategory(products);
  const hero = products[0];
  const heroImage = hero?.images[0];
  const featured = groups.slice(0, 6).map((group) => group.products[0]);
  const flowers = groups.find((group) => group.category.slug === "flower-preservation")?.products[0] ?? hero;
  const flowersImage = flowers?.images[0];

  const steps = [
    { icon: ResinPieceIcon, title: t.home.step1Title, text: t.home.step1Text },
    { icon: PreservedFlowerIcon, title: t.home.step2Title, text: t.home.step2Text },
    { icon: MessageCircle, title: t.home.step3Title, text: t.home.step3Text },
  ];

  return (
    <>
      {/* Hero: the picture itself, blurred, is the backdrop, and fades out into the next section. */}
      <section className="section glow-navy pt-8 lg:pt-10">
        {heroImage ? (
          <div
            aria-hidden="true"
            className="absolute inset-x-0 -top-24 bottom-0 -z-10 overflow-hidden [mask-image:linear-gradient(to_bottom,black_45%,transparent)]"
          >
            <Image src={heroImage.src} alt="" fill sizes="100vw" className="drift object-cover opacity-25 blur-2xl" />
          </div>
        ) : null}
        <div className="wrap grid items-center gap-8 lg:grid-cols-[1.1fr_0.9fr] lg:gap-12">
          <div>
            <p className="eyebrow flex items-center gap-3">
              <BotanicalLeafIcon className="size-5" />
              {t.site.slogan}
            </p>
            <h1 className="display mt-4">
              {t.home.heroLead} <span className="accent-words">{t.home.heroAccent}</span>
            </h1>
            <p className="mt-5 max-w-xl text-muted">{t.home.heroBody}</p>
            <div className="mt-7 flex flex-wrap gap-4">
              <Link href={href("/shop")} className={buttonVariants()}>
                {t.home.heroShop} <ArrowRight className="nudge" aria-hidden="true" />
              </Link>
              <Link href={href("/contact")} className={buttonVariants({ variant: "outline" })}>
                <MessageCircle aria-hidden="true" /> {t.home.heroTalk}
              </Link>
            </div>
          </div>
          {hero && heroImage ? (
            <figure>
              <div className="relative aspect-[5/4] overflow-hidden rounded-(--radius-card) border border-line bg-surface lg:aspect-[4/5] lg:max-h-[34rem] lg:w-full">
                <Image
                  src={heroImage.src}
                  alt={heroImage.alt}
                  fill
                  priority
                  sizes="(min-width: 1024px) 42vw, 92vw"
                  className="object-cover"
                />
              </div>
              <figcaption className="type-caption mt-2">
                {hero.name}. {t.common.visualization}.
              </figcaption>
            </figure>
          ) : null}
        </div>

        <nav
          aria-label={t.common.categories}
          className="wrap mt-8 flex gap-2 overflow-x-auto pb-2 [scrollbar-width:none] sm:flex-wrap sm:overflow-visible"
        >
          {groups.map((group) => (
            <Link
              key={group.category.slug}
              href={`${href("/shop")}#${group.category.slug}`}
              className="flex min-h-12 shrink-0 items-center rounded-full border border-line bg-surface/60 px-4 text-(length:--text-small) text-muted backdrop-blur transition-colors duration-(--duration-hover) hover:border-gold hover:text-accent-strong"
            >
              {group.category.name}
            </Link>
          ))}
        </nav>
      </section>

      <section className="section glow-emerald">
        <div className="wrap">
          <div className="reveal flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="eyebrow flex items-center gap-3">
                <ResinDropIcon className="size-5" />
                {t.home.collectionLabel}
              </p>
              <h2 className="mt-3">
                {t.home.collectionLead} <span className="accent-words">{t.home.collectionAccent}</span>
              </h2>
            </div>
            <Link href={href("/shop")} className={buttonVariants({ variant: "outline" })}>
              {format(t.home.collectionAll, { count: products.length })} <ArrowRight className="nudge" aria-hidden="true" />
            </Link>
          </div>
          <div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-6 sm:gap-y-10 lg:grid-cols-3">
            {featured.map((product) => (
              <ProductCard key={product.id} product={product} href={href(`/shop/${product.slug}`)} />
            ))}
          </div>
        </div>
      </section>

      <section className="section glow-emerald-right">
        <div className="wrap">
          <div className="reveal">
            <p className="eyebrow flex items-center gap-3">
              <BotanicalLeafIcon className="size-5" />
              {t.home.stepsLabel}
            </p>
            <h2 className="mt-3">
              {t.home.stepsLead} <span className="accent-words">{t.home.stepsAccent}</span>
            </h2>
          </div>
          <ol className="mt-8 grid gap-5 md:grid-cols-3">
            {steps.map((step, index) => (
              <li key={step.title} className="card reveal p-6">
                <div className="flex items-center justify-between text-accent">
                  <step.icon className="size-8" aria-hidden="true" />
                  <span className="eyebrow">{format(t.home.step, { number: index + 1 })}</span>
                </div>
                <h3 className="mt-5">{step.title}</h3>
                <p className="mt-2 text-sm text-muted">{step.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Closing call: a product picture as the background, darkened and faded at both edges. */}
      <section className="section glow-gold">
        <div className="wrap">
          <div className="reveal relative isolate overflow-hidden rounded-(--radius-card) border border-line px-6 py-12 sm:px-12 sm:py-16">
            {flowersImage ? (
              <Image
                src={flowersImage.src}
                alt=""
                fill
                sizes="(min-width: 1280px) 1216px, 92vw"
                className="-z-20 object-cover"
              />
            ) : null}
            <div
              aria-hidden="true"
              className="absolute inset-0 -z-10 bg-linear-100 from-background/95 from-25% via-forest/70 via-55% to-forest/15"
            />
            <p className="eyebrow flex items-center gap-3">
              <PreservedFlowerIcon className="size-5" />
              {t.home.customLabel}
            </p>
            <h2 className="mt-3 max-w-2xl">
              {t.home.customLead} <span className="accent-words">{t.home.customAccent}</span>
            </h2>
            <p className="mt-4 max-w-xl text-muted">{t.home.customBody}</p>
            <Link href={href("/contact")} className={`${buttonVariants()} mt-7`}>
              {t.home.customAction} <ArrowRight className="nudge" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
