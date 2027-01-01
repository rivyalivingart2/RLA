"use client";

import { Search, SlidersHorizontal, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/choice";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Input, Select } from "@/components/ui/input";
import { categoriesOf, collectionsOf } from "@/features/products/listing";
import {
  filterProducts,
  filtersFromQuery,
  filtersToQuery,
  noFilters,
  sizeClasses,
  sortOrders,
  type ProductSummary,
  type ShopFilters,
  type SizeClass,
} from "@/features/products/summary";
import type { Dictionary } from "@/i18n/dictionaries";
import { listCaption, ListNote, SitePicture } from "./picture";
import { ProductCard } from "./product-card";
import { SaveButton } from "./save-button";

export type ShopLabels = Dictionary["shop"] & {
  save: string;
  unsave: string;
  quickView: string;
  seeDetails: string;
  close: string;
  priceOnRequest: string;
  visualization: string;
  material: string;
  dimensions: string;
  reference: string;
};

type ShopBrowserProps = {
  products: ProductSummary[];
  /** "/en/shop": product pages are under it. */
  shopHref: string;
  labels: ShopLabels;
  /** Prices already written in the page's language, by product reference. */
  prices: Record<string, string>;
  /** On a collection page the collection is fixed, so its filter is not offered. */
  showCollections?: boolean;
};

const fill = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match));

/**
 * The shop's list with search, filters, sorting and quick view. All 120
 * designs are already on the page, so every change is instant and works
 * offline; the choices are kept in the address so a filtered list can be
 * shared or returned to.
 */
export function ShopBrowser({ products, shopHref, labels, prices, showCollections = true }: ShopBrowserProps) {
  const pathname = usePathname();
  const addressQuery = useSearchParams().toString();
  // The choices live here so the page answers at once; the address is kept in step with them.
  const [filters, setFilters] = useState(() => filtersFromQuery(new URLSearchParams(addressQuery)));
  const [quickView, setQuickView] = useState<ProductSummary | null>(null);

  function change(next: ShopFilters) {
    setFilters(next);
    const query = filtersToQuery(next);
    // Updates the address without asking the server for anything.
    window.history.replaceState(null, "", query ? `${pathname}?${query}` : pathname);
  }
  function toggle<K extends "collections" | "categories" | "sizes">(kind: K, value: ShopFilters[K][number]) {
    const current = filters[kind] as string[];
    const list = current.includes(value) ? current.filter((item) => item !== value) : [...current, value];
    change({ ...filters, [kind]: list });
  }

  const collections = collectionsOf(products);
  const allCategories = categoriesOf(products);
  // Only the categories of the chosen collections are offered.
  const categories = categoriesOf(products.filter((product) => filters.collections.length === 0 || filters.collections.includes(product.collection.slug)));
  const hasPrices = products.some((product) => product.priceInr !== undefined);
  const results = filterProducts(products, filters);
  const { note, markOf } = listCaption(results, labels);
  const quickCaption = quickView?.image?.visualization ? labels.visualization : quickView ? markOf(quickView) : undefined;
  const count = results.length === 1 ? labels.resultsOne : fill(labels.results, { count: results.length });

  const applied = [
    ...filters.collections.map((slug) => ({ kind: "collections" as const, value: slug, name: collections.find((item) => item.slug === slug)?.name ?? slug })),
    ...filters.categories.map((slug) => ({ kind: "categories" as const, value: slug, name: allCategories.find((item) => item.slug === slug)?.name ?? slug })),
    ...filters.sizes.map((size) => ({ kind: "sizes" as const, value: size, name: labels.sizes[size] })),
  ];
  const anyChoice = applied.length > 0 || filters.query.trim() !== "";

  const filterGroups = (
    <div className="flex flex-col gap-6">
      {showCollections ? (
        <FilterGroup title={labels.collection}>
          {collections.map((collection) => (
            <Checkbox
              key={collection.slug}
              className={dense}
              checked={filters.collections.includes(collection.slug)}
              onChange={() => toggle("collections", collection.slug)}
            >
              {collection.name}
            </Checkbox>
          ))}
        </FilterGroup>
      ) : null}
      <FilterGroup title={labels.category}>
        {categories.map((category) => (
          <Checkbox
            key={category.slug}
            className={dense}
            checked={filters.categories.includes(category.slug)}
            onChange={() => toggle("categories", category.slug)}
          >
            {category.name}
          </Checkbox>
        ))}
      </FilterGroup>
      <FilterGroup title={labels.size}>
        {sizeClasses.map((size: SizeClass) => (
          <Checkbox key={size} className={dense} checked={filters.sizes.includes(size)} onChange={() => toggle("sizes", size)}>
            {labels.sizes[size]}
          </Checkbox>
        ))}
      </FilterGroup>
    </div>
  );

  return (
    <div className="lg:grid lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-12">
      {/* Desktop: the filters stay beside the list. */}
      <aside aria-label={labels.filters} className="hidden lg:block">
        <div className="sticky top-28 max-h-[calc(100dvh-8rem)] overflow-y-auto pr-2">{filterGroups}</div>
      </aside>

      <div className="min-w-0">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <search className="relative flex-1">
            <Search aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-accent" />
            <Input
              type="search"
              aria-label={labels.search}
              placeholder={labels.searchPlaceholder}
              value={filters.query}
              onChange={(event) => change({ ...filters, query: event.target.value })}
              className="pl-11"
              enterKeyHint="search"
            />
          </search>
          <div className="flex gap-3">
            {/* Phone: the filters open in a sheet from the bottom edge. */}
            <Dialog>
              <DialogTrigger asChild>
                <Button variant="outline" className="shrink-0 lg:hidden">
                  <SlidersHorizontal aria-hidden="true" /> {labels.filters}
                  {applied.length > 0 ? <span className="tabular-nums">({applied.length})</span> : null}
                </Button>
              </DialogTrigger>
              <DialogContent title={labels.filters} closeLabel={labels.close}>
                {filterGroups}
                {/* Set a little below the edge, so nothing shows under it while the list is scrolled. */}
                <div className="sticky -bottom-3 -mx-2 -mb-2 mt-6 flex gap-3 bg-surface-raised px-2 pb-5 pt-4">
                  <DialogClose asChild>
                    <Button wide>{fill(labels.showResults, { count })}</Button>
                  </DialogClose>
                </div>
              </DialogContent>
            </Dialog>
            <div className="min-w-0 flex-1 sm:w-52 sm:flex-none">
              <Select
                aria-label={labels.sort}
                value={filters.sort}
                onChange={(event) => change({ ...filters, sort: event.target.value as ShopFilters["sort"] })}
              >
                {sortOrders
                  .filter((order) => hasPrices || !order.startsWith("price"))
                  .map((order) => (
                    <option key={order} value={order}>
                      {labels.sorts[order]}
                    </option>
                  ))}
              </Select>
            </div>
          </div>
        </div>

        <div className="mt-4 flex min-h-12 flex-wrap items-center gap-x-4 gap-y-2">
          <p aria-live="polite" className="text-(length:--text-small) text-muted">
            {count}
          </p>
          {applied.map((item) => (
            <button
              key={`${item.kind}${item.value}`}
              type="button"
              onClick={() => toggle(item.kind, item.value as never)}
              aria-label={fill(labels.remove, { name: item.name })}
              className="flex min-h-11 items-center gap-2 rounded-(--radius-button) border border-line-strong px-3 text-(length:--text-small) transition-colors duration-(--duration-micro) hover:border-gold hover:text-accent-strong"
            >
              {item.name} <X className="size-3.5" aria-hidden="true" />
            </button>
          ))}
          {anyChoice ? (
            <button
              type="button"
              onClick={() => change({ ...noFilters, sort: filters.sort })}
              className="min-h-11 text-(length:--text-small) text-accent-strong"
            >
              <span className="link-underline pb-0.5">{labels.clear}</span>
            </button>
          ) : null}
        </div>

        {results.length > 0 ? (
          <>
            <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 md:grid-cols-3 3xl:grid-cols-4">
              {results.map((product, index) => (
                <li key={product.id}>
                  <ProductCard
                    product={product}
                    href={`${shopHref}/${product.slug}`}
                    price={prices[product.id] ?? labels.priceOnRequest}
                    priority={index < 3}
                    sizes="(min-width: 1024px) 24vw, (min-width: 768px) 30vw, 46vw"
                    mark={markOf(product)}
                    heading="h2"
                  >
                    <SaveButton productId={product.id} labels={{ save: fill(labels.save, { name: product.name }), unsave: fill(labels.unsave, { name: product.name }) }} />
                    <button
                      type="button"
                      onClick={() => setQuickView(product)}
                      className="type-nav hidden min-h-10 rounded-full bg-scrim px-4 text-foreground opacity-0 backdrop-blur-sm transition-opacity duration-(--duration-hover) hover:text-accent-strong focus-visible:opacity-100 group-hover:opacity-100 lg:block"
                    >
                      {labels.quickView}
                    </button>
                  </ProductCard>
                </li>
              ))}
            </ul>
            <ListNote>{note}</ListNote>
          </>
        ) : (
          <div className="mt-10 max-w-(--container-text)">
            <p className="type-h3">{labels.none}</p>
            <p className="mt-2 text-muted">{labels.noneHelp}</p>
          </div>
        )}
      </div>

      <Dialog open={quickView !== null} onOpenChange={(open) => (open ? null : setQuickView(null))}>
        {quickView ? (
          <DialogContent title={quickView.name} description={quickView.subtitle} closeLabel={labels.close} className="sm:w-[min(52rem,calc(100vw-3rem))]">
            <div className="grid gap-6 sm:grid-cols-[0.9fr_1.1fr]">
              {quickView.image ? (
                <figure>
                  <div className="relative aspect-[4/5] overflow-hidden rounded-(--radius-image) border border-line bg-surface">
                    <SitePicture picture={quickView.image} alt={quickView.image.alt} sizes="(min-width: 640px) 22rem, 90vw" frame={4 / 5} />
                  </div>
                  {quickCaption ? <figcaption className="type-caption mt-2">{quickCaption}</figcaption> : null}
                </figure>
              ) : null}
              <div className="flex flex-col">
                <dl>
                  {[
                    { label: labels.reference, value: quickView.id },
                    { label: labels.category, value: quickView.category.name },
                    { label: labels.material, value: quickView.material },
                    { label: labels.dimensions, value: quickView.dimensions },
                  ].map((spec) => (
                    <div key={spec.label} className="flex justify-between gap-6 border-b border-line py-3 text-(length:--text-small)">
                      <dt className="text-muted">{spec.label}</dt>
                      <dd className="text-right">{spec.value}</dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-4 text-accent">{prices[quickView.id] ?? labels.priceOnRequest}</p>
                <div className="mt-6 flex items-center gap-3 sm:mt-auto sm:pt-6">
                  <Link href={`${shopHref}/${quickView.slug}`} className={buttonVariants({ wide: true })}>
                    {labels.seeDetails}
                  </Link>
                  <SaveButton
                    productId={quickView.id}
                    className="shrink-0 border border-line-strong bg-transparent"
                    labels={{ save: fill(labels.save, { name: quickView.name }), unsave: fill(labels.unsave, { name: quickView.name }) }}
                  />
                </div>
              </div>
            </div>
          </DialogContent>
        ) : null}
      </Dialog>
    </div>
  );
}

/** Tick boxes in a filter list are closer together than in a form; each row is still 44 px tall. */
const dense = "[&_label]:min-h-11 [&_label]:items-center [&_label]:py-2 [&_label>span:first-child]:mt-0 [&_label>span:last-child]:text-(length:--text-small)";

function FilterGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset>
      <legend className="text-(length:--text-small) font-semibold">{title}</legend>
      <div className="mt-1">{children}</div>
    </fieldset>
  );
}
