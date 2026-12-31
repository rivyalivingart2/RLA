import Image from "next/image";
import Link from "next/link";
import { ProductCard } from "@/components/site/product-card";
import { getProducts } from "@/features/products/queries";
import { categoryAnchor, groupByCategory } from "@/features/products/types";
import { siteConfig } from "@/lib/site-config";

const steps = [
  {
    title: "Choose a piece",
    text: "Pick a design from the collection as your starting point.",
  },
  {
    title: "Tell us your details",
    text: "Size, colours, where it will live, and when you need it. Add photos if they help.",
  },
  {
    title: "Confirm on WhatsApp",
    text: "Your request is saved with us and sent to our WhatsApp, where we reply with the next steps.",
  },
];

export default async function HomePage() {
  const products = await getProducts();
  const groups = groupByCategory(products);
  const hero = products[0];
  const featured = groups.slice(0, 6).map((group) => group.products[0]);

  return (
    <>
      <section className="band-hero">
        <div className="mx-auto grid w-full max-w-7xl items-center gap-10 px-5 py-14 sm:px-8 lg:grid-cols-[1.1fr_0.9fr] lg:py-24">
          <div>
            <p className="eyebrow">{siteConfig.slogan}</p>
            <h1 className="display mt-5">
              Memories, <span className="accent-words">Made Eternal.</span>
            </h1>
            <p className="mt-6 max-w-xl text-muted">
              Flowers, keepsakes, tables and wall art in resin, each made to
              order. Choose a design, tell us your story, colours and timing,
              and we take it from there.
            </p>
            <div className="mt-8 flex flex-wrap gap-4">
              <Link href="/products" className="button button-primary">
                See the creations
              </Link>
              <Link href="/contact" className="button button-outline">
                Talk to us
              </Link>
            </div>
          </div>
          {hero ? (
            <figure>
              <div className="relative aspect-[4/5] overflow-hidden rounded-[var(--radius-image)] border border-line bg-surface">
                <Image
                  src={hero.image}
                  alt={hero.gallery[0]?.alt ?? hero.name}
                  fill
                  priority
                  sizes="(min-width: 1024px) 42vw, 92vw"
                  className="object-cover"
                />
              </div>
              <figcaption className="mt-3 text-xs text-muted">
                {hero.name}. Design visualization.
              </figcaption>
            </figure>
          ) : null}
        </div>
      </section>

      <section className="band-black border-y border-line">
        <nav
          aria-label="Categories"
          className="mx-auto flex w-full max-w-7xl flex-wrap gap-x-6 gap-y-2 px-5 py-5 text-sm sm:px-8"
        >
          {groups.map((group) => (
            <Link
              key={group.category}
              href={`/products#${categoryAnchor(group.category)}`}
              className="text-muted hover:text-accent-strong"
            >
              {group.category}
            </Link>
          ))}
        </nav>
      </section>

      <section className="mx-auto w-full max-w-7xl px-5 py-16 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2>
            Personal stories.{" "}
            <span className="accent-words">Artful forms.</span>
          </h2>
          <Link
            href="/products"
            className="border-b border-control pb-1 text-sm hover:text-accent-strong"
          >
            All {products.length} designs
          </Link>
        </div>
        <div className="mt-10 grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
          {featured.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      </section>

      <section className="band-emerald border-t border-line">
        <div className="mx-auto w-full max-w-7xl px-5 py-16 sm:px-8">
          <h2>How ordering works</h2>
          <ol className="mt-10 grid gap-8 md:grid-cols-3">
            {steps.map((step, index) => (
              <li key={step.title} className="card p-6">
                <p className="eyebrow">Step {index + 1}</p>
                <h3 className="mt-3 text-2xl">{step.title}</h3>
                <p className="mt-2 text-sm text-muted">{step.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </>
  );
}
