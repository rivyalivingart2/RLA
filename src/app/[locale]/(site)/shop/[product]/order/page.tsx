import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { OrderForm } from "@/components/site/order-form";
import { SitePicture } from "@/components/site/picture";
import { getPage } from "@/features/content/queries";
import { orderQuestions, variantField } from "@/features/orders/schema";
import { priceText, variantPrice } from "@/features/products/price";
import { getMovedProduct, getProductBySlug, getProductSlugs } from "@/features/products/queries";
import { format } from "@/i18n/dictionaries";
import { getText } from "@/i18n/server";

type Props = PageProps<"/[locale]/shop/[product]/order">;

/**
 * After a change in Studio the next visitor waits for the new page, and is never
 * handed the copy made when the site was last built.
 */
export const ensureStatic = "navigation";

export async function generateStaticParams() {
  return (await getProductSlugs()).map((product) => ({ product }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, t } = await getText();
  const product = await getProductBySlug((await params).product, locale);
  return product ? { title: format(t.order.title, { name: product.name }), robots: { index: false } } : {};
}

/** The order form for one product: its own questions, then delivery and the customer's details. */
export default async function ProductOrderPage({ params }: Props) {
  const { locale, t, href } = await getText();
  const slug = (await params).product;
  const product = await getProductBySlug(slug, locale);
  if (!product) {
    // The product has a new address: its order form is at the new address too.
    const moved = await getMovedProduct(slug);
    if (moved) (moved.permanent ? permanentRedirect : redirect)(href(`${moved.to}/order`));
    notFound();
  }
  const image = product.images[0];
  const privacy = await getPage("privacy");
  // The sizes and options to choose from.
  // Prices are named only when at least one is set; otherwise every choice would say "Price on request".
  const prices = product.variants.map((variant) => variantPrice(variant, product));
  const priced = prices.some(Boolean);
  const options = product.variants.map((variant, index) => ({
    id: variant.id,
    label: priced ? `${variant.name} (${priceText(prices[index], locale, t.common.priceOnRequest)})` : variant.name,
  }));

  return (
    <div className="section">
      <div className="wrap grid gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,36rem)_minmax(0,24rem)] lg:justify-between">
        <div>
          <Link href={href(`/shop/${product.slug}`)} className="inline-flex min-h-11 items-center text-(length:--text-small) text-muted hover:text-accent-strong">
            <span className="link-underline">{product.name}</span>
          </Link>
          <h1 className="type-h2 mt-1">{format(t.order.title, { name: product.name })}</h1>
          <p className="mt-3 text-muted">{t.order.intro}</p>
          <noscript>
            <p className="mt-4 text-warning">{t.order.noScript}</p>
          </noscript>
          <div className="mt-8">
            <OrderForm
              locale={locale}
              product={product.slug}
              fields={orderQuestions(product.fields)}
              variants={{ name: variantField, options }}
              labels={t.order}
              privacyHref={privacy ? href("/policies/privacy") : undefined}
            />
          </div>
        </div>

        <aside className="order-first lg:sticky lg:top-28 lg:order-none lg:self-start">
          <figure className="flex items-center gap-4 lg:block">
            {image ? (
              <div className="relative aspect-[4/5] w-24 shrink-0 overflow-hidden rounded-(--radius-image) border border-line bg-surface lg:w-full">
                <SitePicture picture={image} alt={image.alt} sizes="(min-width: 1024px) 384px, 96px" frame={4 / 5} />
              </div>
            ) : null}
            <figcaption className="lg:mt-3">
              <span className="block font-serif text-xl">{product.name}</span>
              <span className="type-caption block">{product.id}</span>
              {image?.visualization ? <span className="type-caption mt-1 block">{t.common.visualization}</span> : null}
            </figcaption>
          </figure>
        </aside>
      </div>
    </div>
  );
}
