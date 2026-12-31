import type { Metadata } from "next";
import { ProductCard } from "@/components/site/product-card";
import { getProducts } from "@/features/products/queries";
import { groupByCategory } from "@/features/products/types";
import { getText } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getText();
  return { title: t.shop.title, description: t.shop.description };
}

export default async function ShopPage() {
  const { locale, t, href } = await getText();
  const groups = groupByCategory(await getProducts(locale));

  return (
    <div className="wrap py-14">
      <h1>{t.shop.title}</h1>
      <p className="mt-4 max-w-2xl text-muted">{t.shop.intro}</p>
      <nav aria-label={t.common.categories} className="mt-8 flex flex-wrap gap-x-6 border-y border-line py-1 text-sm">
        {groups.map((group) => (
          <a key={group.category.slug} href={`#${group.category.slug}`} className="flex min-h-12 items-center gap-1.5 text-muted hover:text-accent-strong">
            {group.category.name} <span className="text-xs font-medium text-accent">{group.products.length}</span>
          </a>
        ))}
      </nav>
      {groups.map((group, groupIndex) => (
        <section key={group.category.slug} id={group.category.slug} className="scroll-mt-24 pt-14">
          <h2>{group.category.name}</h2>
          <div className="mt-8 grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
            {group.products.map((product, index) => (
              <ProductCard
                key={product.id}
                product={product}
                href={href(`/shop/${product.slug}`)}
                priority={groupIndex === 0 && index < 3}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
