import { ArrowRight, MessageCircle } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import {
  BotanicalLeafIcon,
  PreservedFlowerIcon,
  ResinDropIcon,
  ResinPieceIcon,
} from "@/components/icons";
import { ProductCard } from "@/components/site/product-card";
import { getProducts } from "@/features/products/queries";
import { categoryAnchor, groupByCategory } from "@/features/products/types";
import { siteConfig } from "@/lib/site-config";

const steps = [
  {
    icon: ResinPieceIcon,
    title: "Choose a piece",
    text: "Pick a design from the collection as your starting point.",
  },
  {
    icon: PreservedFlowerIcon,
    title: "Tell us your details",
    text: "Size, colours, where it will live, and when you need it. Add photos if they help.",
  },
  {
    icon: MessageCircle,
    title: "Confirm on WhatsApp",
    text: "Your request is saved with us and sent to our WhatsApp, where we reply with the price and next steps.",
  },
];

export default async function HomePage() {
  const products = await getProducts();
  const groups = groupByCategory(products);
  const hero = products[0];
  const featured = groups.slice(0, 6).map((group) => group.products[0]);
  const flowers =
    groups.find((group) => group.category === "Flower preservation")
      ?.products[0] ?? hero;

  return (
    <>
      {/* Hero: the picture itself, blurred, is the backdrop, and fades out into the next section. */}
      <section className="section glow-navy pt-8 lg:pt-10">
        {hero ? (
          <div
            aria-hidden="true"
            className="absolute inset-x-0 -top-24 bottom-0 -z-10 overflow-hidden [mask-image:linear-gradient(to_bottom,black_45%,transparent)]"
          >
            <Image
              src={hero.image}
              alt=""
              fill
              sizes="100vw"
              className="drift object-cover opacity-25 blur-2xl"
            />
          </div>
        ) : null}
        <div className="mx-auto grid w-full max-w-7xl items-center gap-8 px-5 sm:px-8 lg:grid-cols-[1.1fr_0.9fr] lg:gap-12">
          <div>
            <p className="eyebrow flex items-center gap-3">
              <BotanicalLeafIcon className="size-5" />
              {siteConfig.slogan}
            </p>
            <h1 className="display mt-4">
              Memories, <span className="accent-words">Made Eternal.</span>
            </h1>
            <p className="mt-5 max-w-xl text-muted">
              Flowers, keepsakes, tables and wall art in resin, each made to
              order. Choose a design, tell us your story, colours and timing,
              and we take it from there.
            </p>
            <div className="mt-7 flex flex-wrap gap-4">
              <Link href="/products" className="button button-primary">
                See the creations{" "}
                <ArrowRight className="nudge size-4" aria-hidden="true" />
              </Link>
              <Link href="/contact" className="button button-outline">
                <MessageCircle className="size-4" aria-hidden="true" /> Talk to
                us
              </Link>
            </div>
          </div>
          {hero ? (
            <figure>
              <div className="relative aspect-[5/4] overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface lg:aspect-[4/5] lg:max-h-[34rem] lg:w-full">
                <Image
                  src={hero.image}
                  alt={hero.gallery[0]?.alt ?? hero.name}
                  fill
                  priority
                  sizes="(min-width: 1024px) 42vw, 92vw"
                  className="object-cover"
                />
              </div>
              <figcaption className="mt-2 text-xs text-muted">
                {hero.name}. Design visualization.
              </figcaption>
            </figure>
          ) : null}
        </div>

        <nav
          aria-label="Categories"
          className="mx-auto mt-8 flex w-full max-w-7xl gap-2 overflow-x-auto px-5 pb-2 [scrollbar-width:none] sm:flex-wrap sm:overflow-visible sm:px-8"
        >
          {groups.map((group) => (
            <Link
              key={group.category}
              href={`/products#${categoryAnchor(group.category)}`}
              className="shrink-0 rounded-full border border-line bg-[rgb(16_37_31/0.6)] px-4 py-2 text-[0.8125rem] text-muted backdrop-blur transition-colors hover:border-gold hover:text-accent-strong"
            >
              {group.category}
            </Link>
          ))}
        </nav>
      </section>

      <section className="section glow-emerald">
        <div className="mx-auto w-full max-w-7xl px-5 sm:px-8">
          <div className="reveal flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="eyebrow flex items-center gap-3">
                <ResinDropIcon className="size-5" />
                The collection
              </p>
              <h2 className="mt-3">
                Personal stories.{" "}
                <span className="accent-words">Artful forms.</span>
              </h2>
            </div>
            <Link href="/products" className="button button-outline">
              All {products.length} designs{" "}
              <ArrowRight className="nudge size-4" aria-hidden="true" />
            </Link>
          </div>
          <div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-6 sm:gap-y-10 lg:grid-cols-3">
            {featured.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </div>
      </section>

      <section className="section glow-emerald-right">
        <div className="mx-auto w-full max-w-7xl px-5 sm:px-8">
          <div className="reveal">
            <p className="eyebrow flex items-center gap-3">
              <BotanicalLeafIcon className="size-5" />
              Made to order
            </p>
            <h2 className="mt-3">
              How ordering <span className="accent-words">works</span>
            </h2>
          </div>
          <ol className="mt-8 grid gap-5 md:grid-cols-3">
            {steps.map((step, index) => (
              <li key={step.title} className="card reveal p-6">
                <div className="flex items-center justify-between text-accent">
                  <step.icon className="size-8" aria-hidden="true" />
                  <span className="eyebrow">Step {index + 1}</span>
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
        <div className="mx-auto w-full max-w-7xl px-5 sm:px-8">
          <div className="reveal relative isolate overflow-hidden rounded-[var(--radius-card)] border border-line px-6 py-12 sm:px-12 sm:py-16">
            {flowers ? (
              <Image
                src={flowers.image}
                alt=""
                fill
                sizes="(min-width: 1280px) 1216px, 92vw"
                className="-z-20 object-cover"
              />
            ) : null}
            <div
              aria-hidden="true"
              className="absolute inset-0 -z-10 bg-[linear-gradient(100deg,rgb(5_9_8/0.94)_25%,rgb(7_28_23/0.7)_55%,rgb(7_28_23/0.15))]"
            />
            <p className="eyebrow flex items-center gap-3">
              <PreservedFlowerIcon className="size-5" />
              Custom orders
            </p>
            <h2 className="mt-3 max-w-2xl">
              Your flowers, your story.{" "}
              <span className="accent-words">Kept in resin.</span>
            </h2>
            <p className="mt-4 max-w-xl text-muted">
              Tell us what you would like to preserve or create. We suggest the
              right piece and confirm the price with you on WhatsApp.
            </p>
            <Link href="/contact" className="button button-primary mt-7">
              Start a custom order{" "}
              <ArrowRight className="nudge size-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
