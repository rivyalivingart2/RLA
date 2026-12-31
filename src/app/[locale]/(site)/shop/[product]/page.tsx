import { MessageCircle } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { buttonVariants } from "@/components/ui/button";
import { getProductBySlug, getProductSlugs } from "@/features/products/queries";
import { getContactDetails, whatsappChatUrl } from "@/features/settings/queries";
import { isLocale } from "@/i18n/config";
import { format } from "@/i18n/dictionaries";
import { getText } from "@/i18n/server";

type Props = PageProps<"/[locale]/shop/[product]">;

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
  const price = product.priceInr
    ? format(t.product.priceFrom, {
        price: new Intl.NumberFormat(`${locale}-IN`, { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(product.priceInr),
      })
    : t.product.priceOnRequestNote;

  return (
    <article className="wrap py-12">
      <nav aria-label={t.product.breadcrumb} className="text-sm text-muted">
        <Link href={href("/shop")} className="link-underline py-3 hover:text-accent-strong">
          {t.nav.shop}
        </Link>
        <span aria-hidden="true"> / </span>
        <Link href={`${href("/shop")}#${product.category.slug}`} className="link-underline py-3 hover:text-accent-strong">
          {product.category.name}
        </Link>
      </nav>

      <div className="mt-8 grid gap-10 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="grid gap-4 sm:grid-cols-2">
          {product.images.map((picture, index) => (
            <figure key={picture.src} className={index === 0 ? "sm:col-span-2" : undefined}>
              <div
                className={`relative overflow-hidden rounded-(--radius-image) border border-line bg-surface ${index === 0 ? "aspect-[4/5] sm:aspect-[5/4]" : "aspect-[4/5]"}`}
              >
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
          {product.images.some((picture) => picture.visualization) ? (
            <p className="type-caption sm:col-span-2">{t.product.visualizationNote}</p>
          ) : null}
        </div>

        <div className="lg:sticky lg:top-28 lg:self-start">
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
          <p className="mt-6 text-sm text-muted">{price}</p>
          {/* The order form arrives in phase 3. Until then a question on WhatsApp is the way to order. */}
          {whatsapp ? (
            <a href={whatsapp} target="_blank" rel="noopener noreferrer" className={`${buttonVariants()} mt-6 w-full sm:w-auto`}>
              <MessageCircle aria-hidden="true" /> {t.common.askOnWhatsApp}
            </a>
          ) : (
            <Link href={href("/contact")} className={`${buttonVariants()} mt-6 w-full sm:w-auto`}>
              {t.product.contactInstead}
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}
