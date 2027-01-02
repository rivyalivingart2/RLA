import { MessageCircle } from "lucide-react";
import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { listCaption, ListNote } from "@/components/site/picture";
import { ProductCard } from "@/components/site/product-card";
import { ProductGallery } from "@/components/site/product-gallery";
import { SaveButton } from "@/components/site/save-button";
import { buttonVariants } from "@/components/ui/button";
import { priceLine, priceText, startingPrice, variantPrice } from "@/features/products/price";
import { toSummary, type ProductSummary } from "@/features/products/summary";
import type { Product } from "@/features/products/types";
import type { Locale } from "@/i18n/config";
import { format, type Dictionary } from "@/i18n/dictionaries";
import { cn } from "@/lib/utils";

type ProductViewProps = {
  /** The product, with its text in the page's language. */
  product: Product;
  /** Other pieces of the same category, shown at the end of the page. See `similarPieces`. */
  similar: ProductSummary[];
  locale: Locale;
  /** The site's fixed text in the page's language. */
  t: Dictionary;
  /** Adds the language to an address of the public site: href("/shop") gives "/en/shop". */
  href: (path: string) => string;
  /** The chat link behind "Ask a question on WhatsApp". Left out when the shop has no WhatsApp number. */
  whatsapp?: string;
  /**
   * True when Studio draws the page to check a product before it is published.
   * The order button and the WhatsApp line are then drawn but do nothing, the
   * save button is left out, the other pieces cannot be pressed, and the
   * breadcrumb opens the public site in a new tab.
   */
  preview?: boolean;
  /** Drawn in place of the product's own gallery. The preview uses it while a picture cannot be shown yet. */
  gallery?: ReactNode;
  /** The reviews of the piece and the button to write one. Only the public page has them. */
  reviews?: ReactNode;
};

/** Up to four other pieces of the same category, for "More in ..." at the end of a product's page. */
export function similarPieces(product: Product, products: Product[]): ProductSummary[] {
  return products
    .filter((other) => other.category.slug === product.category.slug && other.id !== product.id)
    .slice(0, 4)
    .map(toSummary);
}

/** One step of the breadcrumb. In the preview it opens the public site in a new tab, so Studio is never left by accident. */
function Crumb({ to, preview, children }: { to: string; preview: boolean; children: ReactNode }) {
  // The space around the word makes it tall enough for a finger; the line under it stays at the word.
  const className = "py-3.5 hover:text-accent-strong";
  return preview ? (
    <a href={to} target="_blank" rel="noopener noreferrer" className={className}>
      <span className="link-underline">{children}</span>
    </a>
  ) : (
    <Link href={to} className={className}>
      <span className="link-underline">{children}</span>
    </Link>
  );
}

/**
 * The page of one product: its pictures, name, price, sizes and options, the
 * way to order it, what is settled with the customer, and other pieces like it.
 *
 * Everything it shows comes in as props. It reads no database and does not
 * look up the page's language, so the public page and the Studio preview draw
 * a product with the same component and cannot drift apart.
 */
export function ProductView({ product, similar, locale, t, href, whatsapp, preview = false, gallery, reviews }: ProductViewProps) {
  // The way back to the lists this piece is in. A draft whose category is gone has only the shop.
  const trail = [
    { label: t.nav.shop, to: href("/shop") },
    ...(product.collection.slug ? [{ label: product.collection.name, to: href(`/shop/collection/${product.collection.slug}`) }] : []),
    ...(product.category.slug ? [{ label: product.category.name, to: `${href("/shop")}?category=${product.category.slug}` }] : []),
  ];
  const specs = [
    { label: t.product.reference, value: product.id },
    { label: t.product.category, value: product.category.name },
    { label: t.product.material, value: product.material },
    { label: t.product.dimensions, value: product.dimensions },
  ];
  // The questions a visitor always sees on this product's order form (not the follow-up ones).
  const questions = product.fields.filter((field) => !field.visibleWhen);
  // What is said about time and price under the order button. That the price is still to be agreed is true only while none is set,
  // and a "From ..." price line says itself that the piece is made to order.
  const starting = startingPrice(product);
  const delivery = product.deliveryDays === 1 ? t.product.deliveryOne : product.deliveryDays ? format(t.product.delivery, { days: product.deliveryDays }) : "";
  const terms = !starting.priceInr ? t.product.priceOnRequestNote : starting.priceFrom ? "" : t.product.madeToOrder;
  const small = [delivery, terms].filter(Boolean).join(" ");
  const similarCaption = listCaption(similar, t.shop);
  const saveLabels = { save: format(t.common.save, { name: product.name }), unsave: format(t.common.unsave, { name: product.name }) };
  const askLine = "mt-3 inline-flex min-h-11 items-center gap-2 text-(length:--text-small) text-muted transition-colors duration-(--duration-micro) hover:text-accent-strong";
  const ask = (
    <>
      <MessageCircle className="size-4" aria-hidden="true" />
      <span className="link-underline pb-0.5">{t.order.askInstead}</span>
    </>
  );

  return (
    <article className="section">
      <div className="wrap">
        <nav aria-label={t.product.breadcrumb} className="text-(length:--text-small) text-muted">
          {trail.map((step, index) => (
            <Fragment key={step.to}>
              {index > 0 ? <span aria-hidden="true"> / </span> : null}
              <Crumb to={step.to} preview={preview}>
                {step.label}
              </Crumb>
            </Fragment>
          ))}
        </nav>

        {/* The sizes and options make the text column longer. The pictures then stay together at the top, not spread out to match it. */}
        <div className={cn("mt-6 grid gap-x-12 gap-y-8 lg:grid-cols-[1.15fr_0.85fr]", product.variants.length > 0 && "lg:items-start")}>
          {gallery ?? (
            <ProductGallery
              images={product.images}
              productName={product.name}
              labels={{
                zoom: t.product.zoom,
                pictureOf: t.product.pictureOf,
                previous: t.common.previous,
                next: t.common.next,
                close: t.common.close,
                place: t.common.place,
                visualization: t.common.visualization,
                finishedPiece: t.shop.finishedPiece,
                visualizationNote: t.product.visualizationNote,
                visualizationNoteMixed: t.product.visualizationNoteMixed,
              }}
            />
          )}

          <div className="lg:sticky lg:top-28 lg:self-start">
            <p className="type-caption">{product.subtitle}</p>
            <h1 className="mt-2">{product.name}</h1>
            <p className="type-lead mt-3 text-accent">{priceLine(starting, locale, t)}</p>

            {product.variants.length > 0 ? (
              <div className="mt-4">
                <p id="variants" className="type-caption">
                  {t.product.variants}
                </p>
                <ul aria-labelledby="variants" className="mt-2">
                  {product.variants.map((variant, index) => {
                    const price = variantPrice(variant, product);
                    return (
                      <li key={`${index}-${variant.id}`} className="flex justify-between gap-6 border-b border-line py-2 text-(length:--text-small) first:border-t">
                        <span className="min-w-0">{variant.name}</span>
                        <span className={cn("shrink-0 text-right tabular-nums", price ? "text-accent" : "text-muted")}>{priceText(price, locale, t.common.priceOnRequest)}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null}

            <p className="mt-5 whitespace-pre-line text-muted">{product.story}</p>

            <div className="mt-6 flex items-center gap-3">
              {preview ? (
                // Ordering starts a real order, so the preview only shows where the button is.
                <span className={buttonVariants({ wide: true })}>{t.order.action}</span>
              ) : (
                <Link href={href(`/shop/${product.slug}/order`)} className={buttonVariants({ wide: true })}>
                  {t.order.action}
                </Link>
              )}
              {preview ? null : <SaveButton productId={product.id} labels={saveLabels} className="shrink-0 border border-line-strong bg-transparent" />}
            </div>
            {whatsapp ? (
              preview ? (
                <span className={askLine}>{ask}</span>
              ) : (
                <a href={whatsapp} target="_blank" rel="noopener noreferrer" className={askLine}>
                  {ask}
                </a>
              )
            ) : null}
            {small ? <p className="type-caption mt-3">{small}</p> : null}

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
              <h2 id="asked" className="type-h2">
                {t.product.asked}
              </h2>
              <p className="mt-3 max-w-md text-muted">{t.product.askedIntro}</p>
            </div>
            <ul className="grid gap-x-10 sm:grid-cols-2">
              {questions.map((question, index) => (
                <li key={`${index}-${question.key}`} className="border-b border-line py-4">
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

        {reviews}

        {similar.length > 0 ? (
          <section aria-labelledby="similar" className="mt-(--section-space)">
            <h2 id="similar" className="type-h2">
              {format(t.product.similar, { category: product.category.name })}
            </h2>
            {/* In the preview the other pieces are only looked at: pressing one would leave Studio. */}
            <ul inert={preview} className="mt-8 grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 lg:grid-cols-4">
              {similar.map((other) => (
                <li key={other.id}>
                  <ProductCard product={other} href={href(`/shop/${other.slug}`)} price={priceLine(other, locale, t)} sizes="(min-width: 1024px) 22vw, 46vw" mark={similarCaption.markOf(other)} />
                </li>
              ))}
            </ul>
            <ListNote>{similarCaption.note}</ListNote>
          </section>
        ) : null}
      </div>
    </article>
  );
}
