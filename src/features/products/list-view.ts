/**
 * What the product list of Studio shows: the search, the filters, the order
 * and the page a person chose, as they are written in the address, and the
 * products they leave. Plain code, so the browser runs it and it is tested.
 */
import type { DataSort } from "@/components/studio/data-table";
import type { ProductListCollection, ProductListRow } from "@/components/studio/products/products-table";
import type { ProductStatus } from "@/db/schema";
import { plainWords } from "./summary";

/** What the person asked to see. All of it is kept in the address. */
export type ListView = {
  q: string;
  status: ProductStatus | "";
  /** The address parts (slugs) of the chosen collection and category. */
  collection: string;
  category: string;
  featured: "yes" | "no" | "";
  /** Only products with unpublished changes. */
  draft: boolean;
  sort: DataSort;
  page: number;
};

/** The longest search. */
export const searchLimit = 100;
/** Every status, in the order the list sorts and offers them. */
export const listStatuses: readonly ProductStatus[] = ["published", "draft", "hidden"];

/**
 * Reads the view from the address. Anything unknown is ignored, so an old or
 * mistyped link still opens the list. `sortable` names the columns the list
 * can be sorted by.
 */
export function readView(params: URLSearchParams, collections: ProductListCollection[], sortable: string[]): ListView {
  const one = (key: string) => params.get(key) ?? "";
  const collection = collections.find((item) => item.slug === one("collection"));
  // A category counts only inside the chosen collection.
  const category = (collection ? [collection] : collections).flatMap((item) => item.categories).find((item) => item.slug === one("category"));
  const featured = one("featured");
  const page = Number(one("page"));
  return {
    q: one("q").slice(0, searchLimit),
    status: listStatuses.find((value) => value === one("status")) ?? "",
    collection: collection?.slug ?? "",
    category: category?.slug ?? "",
    featured: featured === "yes" || featured === "no" ? featured : "",
    draft: one("draft") === "yes",
    sort: sortable.includes(one("sort")) ? { column: one("sort"), descending: one("dir") === "desc" } : null,
    page: Number.isInteger(page) && page > 0 ? page : 1,
  };
}

/** Writes the view as the part of the address after the question mark. What is not set is left out. */
export function writeView(view: ListView): string {
  const params = new URLSearchParams();
  if (view.q) params.set("q", view.q);
  if (view.status) params.set("status", view.status);
  if (view.collection) params.set("collection", view.collection);
  if (view.category) params.set("category", view.category);
  if (view.featured) params.set("featured", view.featured);
  if (view.draft) params.set("draft", "yes");
  if (view.sort) {
    params.set("sort", view.sort.column);
    if (view.sort.descending) params.set("dir", "desc");
  }
  if (view.page > 1) params.set("page", String(view.page));
  return params.toString();
}

/** The facts of a row that the search and the filters look at. */
type Searched = Pick<ProductListRow, "id" | "name" | "material" | "status" | "collectionSlug" | "categorySlug" | "featured" | "hasDraft">;

/** The rows a view asks for, in the order they came. Every word typed must be somewhere in the name, the reference or the material. */
export function rowsInView<Row extends Searched>(rows: Row[], { q, status, collection, category, featured, draft }: Omit<ListView, "sort" | "page">): Row[] {
  const words = plainWords(q).split(" ").filter(Boolean);
  return rows.filter((row) => {
    if (status && row.status !== status) return false;
    if (collection && row.collectionSlug !== collection) return false;
    if (category && row.categorySlug !== category) return false;
    if (featured && row.featured !== (featured === "yes")) return false;
    if (draft && !row.hasDraft) return false;
    if (words.length === 0) return true;
    const text = plainWords(`${row.name} ${row.id} ${row.material}`);
    return words.every((word) => text.includes(word));
  });
}
