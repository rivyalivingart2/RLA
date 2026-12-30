import type { Metadata } from "next";
import Link from "next/link";
import { ProductCard } from "@/components/site/product-card";
import { getProducts } from "@/features/products/queries";
import { categoryAnchor, groupByCategory } from "@/features/products/types";

export const metadata: Metadata = {
  title: "Creations",
  description: "Every Rivya Living Art design, by category: tables, wall art, keepsakes and more.",
};

export default async function ProductsPage() {
  const groups = groupByCategory(await getProducts());

  return (
    <div className="mx-auto w-full max-w-7xl px-5 py-14 sm:px-8">
      <h1 className="text-5xl sm:text-6xl">Creations</h1>
      <p className="mt-4 max-w-2xl text-muted">
        Each design is a starting point. Sizes, colours and details are agreed with you before anything is made.
      </p>
      <nav aria-label="Categories" className="mt-8 flex flex-wrap gap-x-6 gap-y-2 border-y border-line py-4 text-sm">
        {groups.map((group) => (
          <Link key={group.category} href={`#${categoryAnchor(group.category)}`} className="text-muted hover:text-bronze-hover">
            {group.category} <span className="font-mono text-xs text-bronze">{group.products.length}</span>
          </Link>
        ))}
      </nav>
      {groups.map((group, groupIndex) => (
        <section key={group.category} id={categoryAnchor(group.category)} className="scroll-mt-8 pt-14">
          <h2 className="text-4xl">{group.category}</h2>
          <div className="mt-8 grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
            {group.products.map((product, index) => (
              <ProductCard key={product.id} product={product} priority={groupIndex === 0 && index < 3} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
