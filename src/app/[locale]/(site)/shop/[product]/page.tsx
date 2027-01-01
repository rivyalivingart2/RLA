import type { Metadata } from "next";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { ProductReviews } from "@/components/site/product-reviews";
import { ProductView, similarPieces } from "@/components/site/product-view";
import { getMovedProduct, getProductBySlug, getProductSlugs, getProducts } from "@/features/products/queries";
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

/** One product of the shop. The page itself is drawn by ProductView, which the Studio preview uses as well. */
export default async function ProductPage({ params }: Props) {
  const { locale, t, href } = await getText();
  const slug = (await params).product;
  const product = await getProductBySlug(slug, locale);
  if (!product) {
    // A product given a new address in Studio: whoever opens the old one is sent on to the new one.
    const moved = await getMovedProduct(slug);
    if (moved) (moved.permanent ? permanentRedirect : redirect)(href(moved.to));
    notFound();
  }

  const contact = await getContactDetails();
  const whatsapp = whatsappChatUrl(
    contact.whatsapp,
    format(t.product.whatsAppMessage, { name: product.name, reference: product.id }),
  );

  return (
    <ProductView
      product={product}
      similar={similarPieces(product, await getProducts(locale))}
      locale={locale}
      t={t}
      href={href}
      whatsapp={whatsapp}
      reviews={<ProductReviews productId={product.id} productSlug={product.slug} />}
    />
  );
}
