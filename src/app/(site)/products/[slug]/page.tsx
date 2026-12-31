import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getProductBySlug, getProducts } from "@/features/products/queries";

type Props = { params: Promise<{ slug: string }> };

/** Every product page is built ahead of time. */
export async function generateStaticParams() {
  return (await getProducts()).map((product) => ({ slug: product.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const product = await getProductBySlug((await params).slug);
  if (!product) return {};
  return {
    title: `${product.name}, ${product.subtitle}`,
    description: product.story,
    openGraph: { images: [product.image] },
  };
}

export default async function ProductPage({ params }: Props) {
  const product = await getProductBySlug((await params).slug);
  if (!product) notFound();

  const pictures = product.gallery.length > 0 ? product.gallery : [{ src: product.image, alt: product.name }];
  const specs = [
    { label: "Category", value: product.category },
    { label: "Material", value: product.material },
    { label: "Dimensions", value: product.dimensions },
  ];

  return (
    <article className="mx-auto w-full max-w-7xl px-5 py-12 sm:px-8">
      <nav aria-label="Breadcrumb" className="text-sm text-muted">
        <Link href="/products" className="hover:text-accent-strong">
          Creations
        </Link>
        <span aria-hidden="true"> / </span>
        <span>{product.category}</span>
      </nav>

      <div className="mt-8 grid gap-10 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="grid gap-4 sm:grid-cols-2">
          {pictures.map((picture, index) => (
            <figure key={picture.src} className={index === 0 ? "sm:col-span-2" : undefined}>
              <div className={`relative overflow-hidden rounded-[var(--radius-image)] border border-line bg-surface ${index === 0 ? "aspect-[4/5] sm:aspect-[5/4]" : "aspect-[4/5]"}`}>
                <Image
                  src={picture.src}
                  alt={picture.alt}
                  fill
                  priority={index === 0}
                  sizes={index === 0 ? "(min-width: 1024px) 55vw, 92vw" : "(min-width: 1024px) 27vw, 45vw"}
                  className="object-cover"
                />
              </div>
            </figure>
          ))}
          <p className="text-xs text-muted sm:col-span-2">
            Design visualization, for reference only. Not a photograph of a completed customer project.
          </p>
        </div>

        <div className="lg:sticky lg:top-8 lg:self-start">
          <p className="eyebrow">{product.subtitle}</p>
          <h1 className="mt-4">{product.name}</h1>
          <p className="mt-6 text-muted">{product.story}</p>
          <dl className="mt-8 border-t border-line">
            {specs.map((spec) => (
              <div key={spec.label} className="flex justify-between gap-6 border-b border-line py-3 text-sm">
                <dt className="text-muted">{spec.label}</dt>
                <dd className="text-right">{spec.value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-6 text-sm text-muted">
            {product.priceInr
              ? `From ${new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(product.priceInr)}. Made to order.`
              : "Made to order. The price is confirmed with you once the size and details are agreed."}
          </p>
          <Link href={`/order?product=${product.slug}`} className="button button-primary mt-6 w-full sm:w-auto">
            Order this piece
          </Link>
        </div>
      </div>
    </article>
  );
}
