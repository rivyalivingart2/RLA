import { MessageCircle } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ProductCard } from "@/components/site/product-card";
import { ProductGallery } from "@/components/site/product-gallery";
import { ProductReviews } from "@/components/site/product-reviews";
import { SaveButton } from "@/components/site/save-button";
import { buttonVariants } from "@/components/ui/button";
import { priceText } from "@/features/products/price";
import { getProductBySlug, getProductSlugs, getProducts } from "@/features/products/queries";
import { toSummary } from "@/features/products/summary";
import { getContactDetails, whatsappChatUrl } from "@/features/settings/queries";
import { isLocale } from "@/i18n/config";
import { format } from "@/i18n/dictionaries";
import { getText } from "@/i18n/server";

type Props = PageProps<"/[locale]/shop/[product]">;

/**
 * After a change in Studio the next visitor waits for the new page, and is never
 * handed the copy made when the site was last built.
 */
export const ensureStatic = "navigation";

/** Every product page is built ahead of time, in each language. */
export async function generateStaticParams() {
  return (await getProductSlugs()).map((product) => ({ product }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, product: slug } = await params;
  const product = isLocale(locale) ? await getProductBySlug(slug, locale) : undefined;
  if (!product) return {};
  return {
    title: `${product.name}, ${product.subtitle}`,
    description: product.story,
    openGraph: { images: product.images.slice(0, 1).map((image) => image.src) },
  };
}

export default async function ProductPage({ params }: Props) {
  const { locale, t, href } = await getText();
  const product = await getProductBySlug((await params).product, locale);
  if (!product) notFound();

  const contact = await getContactDetails();
  const whatsapp = whatsappChatUrl(
    contact.whatsapp,
    format(t.product.whatsAppMessage, { name: product.name, reference: product.id }),
  );
  const specs = [
    { label: t.product.reference, value: product.id },
    { label: t.product.category, value: product.category.name },
    { label: t.product.material, value: product.material },
    { label: t.product.dimensions, value: product.dimensions },
  ];
  // The questions a visitor always sees on this product's order form (not the follow-up ones).
  const questions = product.fields.filter((field) => !field.visibleWhen);
  const similar = (await getProducts(locale))
    .filter((other) => other.category.slug === product.category.slug && other.id !== product.id)
    .slice(0, 4)
    .map(toSummary);
  const saveLabels = { save: format(t.common.save, { name: product.name }), unsave: format(t.common.unsave, { name: product.name }) };

  return (
    <article className="section">
      <div className="wrap">
        <nav aria-label={t.product.breadcrumb} className="text-(length:--text-small) text-muted">
          <Link href={href("/shop")} className="link-underline py-3 hover:text-accent-strong">
            {t.nav.shop}
          </Link>
          <span aria-hidden="true"> / </span>
          <Link href={href(`/shop/collection/${product.collection.slug}`)} className="link-underline py-3 hover:text-accent-strong">
            {product.collection.name}
          </Link>
          <span aria-hidden="true"> / </span>
          <Link href={`${href("/shop")}?category=${product.category.slug}`} className="link-underline py-3 hover:text-accent-strong">
            {product.category.name}
          </Link>
        </nav>

        <div className="mt-6 grid gap-x-12 gap-y-8 lg:grid-cols-[1.15fr_0.85fr]">
          <ProductGallery
            images={product.images}
            productName={product.name}
            labels={{
              zoom: t.product.zoom,
              pictureOf: t.product.pictureOf,
              previous: t.common.previous,
              next: t.common.next,
              close: t.common.close,
              visualizationNote: t.product.visualizationNote,
            }}
          />

          <div className="lg:sticky lg:top-28 lg:self-start">
            <p className="type-caption">{product.subtitle}</p>
            <h1 className="mt-2">{product.name}</h1>
            <p className="type-lead mt-3 text-accent">{priceText(product.priceInr, locale, t.common.priceOnRequest)}</p>
            <p className="mt-5 text-muted">{product.story}</p>

            <div className="mt-6 flex items-center gap-3">
              <Link href={href(`/shop/${product.slug}/order`)} className={buttonVariants({ wide: true })}>
                {t.order.action}
              </Link>
              <SaveButton productId={product.id} labels={saveLabels} className="shrink-0 border border-line-strong bg-transparent" />
            </div>
            {whatsapp ? (
              <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex min-h-11 items-center gap-2 text-(length:--text-small) text-muted transition-colors duration-(--duration-micro) hover:text-accent-strong">
                <MessageCircle className="size-4" aria-hidden="true" />
                <span className="link-underline pb-0.5">{t.order.askInstead}</span>
              </a>
            ) : null}
            <p className="type-caption mt-3">
              {product.deliveryDays ? `${format(t.product.delivery, { days: product.deliveryDays })} ` : null}
              {t.product.priceOnRequestNote}
            </p>

            <dl className="mt-8">
              {specs.map((spec) => (
                <div key={spec.label} className="flex justify-between gap-6 border-b border-line py-3 text-(length:--text-small) first:border-t">
                  <dt className="text-muted">{spec.label}</dt>
                  <dd className="text-right">{spec.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>

        {questions.length > 0 ? (
          <section aria-labelledby="asked" className="mt-(--section-space) grid gap-x-12 gap-y-4 lg:grid-cols-[0.8fr_1.2fr]">
            <div>
              <h2 id="asked" className="type-h2">{t.product.asked}</h2>
              <p className="mt-3 max-w-md text-muted">{t.product.askedIntro}</p>
            </div>
            <ul className="grid gap-x-10 sm:grid-cols-2">
              {questions.map((question) => (
                <li key={question.key} className="border-b border-line py-4">
                  <p className="font-semibold leading-snug">{question.label}</p>
                  {question.options.length > 0 ? (
                    <p className="type-caption mt-1">{question.options.map((option) => option.label).join(", ")}</p>
                  ) : question.hint ? (
                    <p className="type-caption mt-1">{question.hint}</p>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <ProductReviews productId={product.id} productSlug={product.slug} />

        {similar.length > 0 ? (
          <section aria-labelledby="similar" className="mt-(--section-space)">
            <h2 id="similar" className="type-h2">{format(t.product.similar, { category: product.category.name })}</h2>
            <ul className="mt-8 grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 lg:grid-cols-4">
              {similar.map((other) => (
                <li key={other.id}>
                  <ProductCard product={other} href={href(`/shop/${other.slug}`)} price={priceText(other.priceInr, locale, t.common.priceOnRequest)} sizes="(min-width: 1024px) 22vw, 46vw" />
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </article>
  );
}
