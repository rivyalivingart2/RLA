import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ShopBrowser } from "@/components/site/shop-browser";
import { getShopData } from "@/features/products/shop-data";
import { getText } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getText();
  return { title: t.shop.title, description: t.shop.description };
}

export default async function ShopPage() {
  const { locale, t, href } = await getText();
  const { products, prices, labels } = await getShopData(locale, t);
  const collections = [...new Map(products.map((product) => [product.collection.slug, product.collection])).values()];

  return (
    <div className="section">
      <div className="wrap">
        <header className="grid items-end gap-x-12 gap-y-4 lg:grid-cols-[1fr_1fr]">
          <div>
            <h1>{t.shop.title}</h1>
            <p className="type-lead mt-3 max-w-(--container-text) text-muted">{t.shop.intro}</p>
          </div>
          <nav aria-label={t.shop.collections} className="type-nav flex flex-wrap gap-x-8 lg:justify-end">
            {collections.map((collection) => (
              <Link key={collection.slug} href={href(`/shop/collection/${collection.slug}`)} className="flex min-h-12 items-center text-foreground transition-colors duration-(--duration-micro) hover:text-accent-strong">
                <span className="link-underline pb-1">{collection.name}</span>
              </Link>
            ))}
          </nav>
        </header>
        <div className="mt-8">
          {/* The list reads its filters from the address, which is only known in the browser. */}
          <Suspense fallback={null}>
            <ShopBrowser products={products} prices={prices} labels={labels} shopHref={href("/shop")} />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
