import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { dateTime } from "@/components/studio/format";
import { ProductsNav } from "@/components/studio/products/products-nav";
import { ProductsTable, type ProductListCollection, type ProductListRow } from "@/components/studio/products/products-table";
import { StudioHeading } from "@/components/studio/studio-shell";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/notice";
import { getDb } from "@/db/client";
import { priceText } from "@/features/products/price";
import { listStudioProducts } from "@/features/products/studio";
import { listTaxonomy } from "@/features/products/taxonomy";
import { requireStaff } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Products" };

/** Every product with its status, to search, filter, sort and open. The owner can also hide several at once, or show them again. */
export default function StudioProductsPage() {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <Content />
    </Suspense>
  );
}

/** The heading and the list, once the products and their categories are read. */
async function Content() {
  const staff = await requireStaff();
  const db = getDb();
  const [products, taxonomy] = await Promise.all([listStudioProducts(db, staff), listTaxonomy(db, staff)]);

  // A hidden collection or category is still offered as a filter, and says that it is hidden.
  const named = (item: { name: { en: string }; visible: boolean }) => (item.visible ? item.name.en : `${item.name.en} (hidden)`);
  const collections: ProductListCollection[] = taxonomy.map((collection) => ({
    slug: collection.slug,
    name: named(collection),
    categories: collection.categories.map((category) => ({ slug: category.slug, name: named(category) })),
  }));
  // A row's category also says it when only the collection is hidden: either way its products are not on the website.
  const collectionOf = new Map(taxonomy.map((collection) => [collection.id, { slug: collection.slug, name: named(collection) }]));
  const categoryOf = new Map(
    taxonomy.flatMap(({ visible, categories }) =>
      categories.map((category) => [category.id, { slug: category.slug, name: category.visible && !visible ? `${category.name.en} (collection hidden)` : named(category) }] as const),
    ),
  );

  // The price and the date are put into words here, so the server and the browser cannot word them differently.
  const rows: ProductListRow[] = products.map((product) => ({
    id: product.id,
    name: product.name,
    material: product.material,
    categorySlug: categoryOf.get(product.categoryId)?.slug ?? "",
    categoryName: categoryOf.get(product.categoryId)?.name ?? product.categoryName,
    collectionSlug: collectionOf.get(product.collectionId)?.slug ?? "",
    collectionName: collectionOf.get(product.collectionId)?.name ?? product.collectionName,
    status: product.status,
    hasDraft: product.hasDraft,
    priceInr: product.priceInr,
    price: priceText(product.priceInr ?? undefined, "en", "Price on request"),
    featured: product.featured,
    sortOrder: product.sortOrder,
    changed: dateTime(product.updatedAt),
    changedAt: product.updatedAt.getTime(),
    picture: product.image?.src,
    visualization: product.image?.visualization,
  }));

  return (
    <>
      <StudioHeading
        title="Products"
        note={staff.role === "owner" ? "Open a product to edit it. Tick several to hide them or show them again." : "Open a product to edit it. Only the owner publishes and hides."}
      >
        <Link href="/studio/products/new" className={buttonVariants()}>
          <Plus aria-hidden="true" />
          New product
        </Link>
      </StudioHeading>
      <ProductsNav current="list" />
      <ProductsTable rows={rows} collections={collections} canPublish={staff.role === "owner"} />
    </>
  );
}

/** Holds the place of the heading and the list while the products are read. */
function ListSkeleton() {
  return (
    <div>
      <p role="status" className="sr-only">
        Loading the products
      </p>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-12 w-40" />
      </div>
      <div className="flex gap-2">
        <Skeleton className="h-11 w-24" />
        <Skeleton className="h-11 w-52" />
      </div>
      <Skeleton className="mt-6 h-12 w-full" />
      <div className="mt-6 flex flex-col gap-3">
        {Array.from({ length: 8 }, (_, index) => (
          <Skeleton key={index} className="h-14 w-full" />
        ))}
      </div>
    </div>
  );
}
