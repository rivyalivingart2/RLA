import type { Metadata } from "next";
import { SavedList } from "@/components/site/saved-list";
import { getShopData } from "@/features/products/shop-data";
import { getText } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  // Each visitor's list is their own, so there is nothing here for a search engine.
  return { title: (await getText()).t.saved.title, robots: { index: false, follow: false } };
}

export default async function SavedPage() {
  const { locale, t, href } = await getText();
  const { products, prices, labels } = await getShopData(locale, t);
  return (
    <div className="section">
      <div className="wrap">
        <h1>{t.saved.title}</h1>
        <p className="type-lead mt-3 text-muted">{t.saved.intro}</p>
        <div className="mt-8">
          <SavedList products={products} prices={prices} shopHref={href("/shop")} labels={{ ...labels, ...t.saved }} />
        </div>
      </div>
    </div>
  );
}
