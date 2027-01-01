import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ShopBrowser } from "@/components/site/shop-browser";
import { getCollectionDescriptions } from "@/features/products/queries";
import { getShopData } from "@/features/products/shop-data";
import { collectionSeeds } from "@/features/products/types";
import { isLocale, type Locale } from "@/i18n/config";
import { format, getDictionary } from "@/i18n/dictionaries";
import { getText } from "@/i18n/server";

type Props = PageProps<"/[locale]/shop/collection/[slug]">;

/**
 * After a change in Studio the next visitor waits for the new page, and is never
 * handed the copy made when the site was last built.
 */
export const ensureStatic = "navigation";

/** The three collections, built ahead of time in each language. */
export function generateStaticParams() {
  return collectionSeeds.map((collection) => ({ slug: collection.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isLocale(locale)) return {};
  const t = getDictionary(locale);
  const { products } = await getShopData(locale, t);
  const collection = products.find((product) => product.collection.slug === slug)?.collection;
  if (!collection) return {};
  return { title: collection.name, description: await descriptionOf(locale, t, slug) };
}

/** What is said about a collection: the owner's own words from Studio, or else the site's short text for it. */
async function descriptionOf(locale: Locale, t: ReturnType<typeof getDictionary>, slug: string): Promise<string | undefined> {
  return (await getCollectionDescriptions(locale))[slug] ?? (t.home.collections as Record<string, string>)[slug];
}

export default async function CollectionPage({ params }: Props) {
  const { locale, t, href } = await getText();
  const { slug } = await params;
  const data = await getShopData(locale, t);
  const products = data.products.filter((product) => product.collection.slug === slug);
  if (products.length === 0) notFound();
  const collection = products[0].collection;
  const description = await descriptionOf(locale, t, slug);

  return (
    <div className="section">
      <div className="wrap">
        <nav aria-label={t.product.breadcrumb} className="text-(length:--text-small) text-muted">
          <Link href={href("/shop")} className="py-3.5 hover:text-accent-strong">
            <span className="link-underline">{t.nav.shop}</span>
          </Link>
          <span aria-hidden="true"> / </span>
          <span>{collection.name}</span>
        </nav>
        <h1 className="mt-4">{collection.name}</h1>
        <p className="type-lead mt-3 max-w-(--container-text) text-muted">{description ?? format(t.home.designs, { count: products.length })}</p>
        <div className="mt-8">
          <Suspense fallback={null}>
            <ShopBrowser products={products} prices={data.prices} labels={data.labels} shopHref={href("/shop")} showCollections={false} />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
