"use client";

import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import type { ProductSummary } from "@/features/products/summary";
import { useSaved } from "@/features/saved/store";
import type { ShopLabels } from "./shop-browser";
import { ProductCard } from "./product-card";
import { SaveButton } from "./save-button";

type SavedListProps = {
  products: ProductSummary[];
  prices: Record<string, string>;
  shopHref: string;
  labels: ShopLabels & { empty: string; emptyHelp: string; browse: string };
};

const fill = (text: string, name: string) => text.replace("{name}", name);

/** The pieces this browser has saved, newest first. */
export function SavedList({ products, prices, shopHref, labels }: SavedListProps) {
  const ids = useSaved();
  const saved = [...ids].reverse().flatMap((id) => products.find((product) => product.id === id) ?? []);

  if (saved.length === 0) {
    return (
      <div className="max-w-(--container-text)">
        <p className="type-h3">{labels.empty}</p>
        <p className="mt-2 text-muted">{labels.emptyHelp}</p>
        <Link href={shopHref} className={`${buttonVariants()} mt-6`}>
          {labels.browse}
        </Link>
      </div>
    );
  }
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 md:grid-cols-3 lg:grid-cols-4">
      {saved.map((product) => (
        <li key={product.id}>
          <ProductCard product={product} href={`${shopHref}/${product.slug}`} price={prices[product.id] ?? labels.priceOnRequest} sizes="(min-width: 1024px) 22vw, (min-width: 768px) 30vw, 46vw">
            <SaveButton productId={product.id} labels={{ save: fill(labels.save, product.name), unsave: fill(labels.unsave, product.name) }} />
          </ProductCard>
        </li>
      ))}
    </ul>
  );
}
