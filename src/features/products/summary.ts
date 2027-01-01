import { startingPrice } from "./price";
import type { Product } from "./types";

/**
 * How big a piece is, from its largest side: small under 30 cm, medium up to
 * 100 cm, large above that. Undefined when the dimensions are agreed per
 * order ("Dimensions tailored to your brief"). Give it the English text: the
 * Hindi and Gujarati words for the unit, and their digits, are not read here.
 */
export type SizeClass = "small" | "medium" | "large";
export const sizeClasses: SizeClass[] = ["small", "medium", "large"];

export function sizeClassOf(dimensions: string): SizeClass | undefined {
  const numbers = dimensions.match(/\d+(?:\.\d+)?/g)?.map(Number) ?? [];
  if (numbers.length === 0) return undefined;
  const unit = /\bmm\b/i.test(dimensions) ? 0.1 : 1; // everything else is in centimetres
  const largest = Math.max(...numbers) * unit;
  if (largest < 30) return "small";
  return largest <= 100 ? "medium" : "large";
}

/** The few facts of a product that lists, search and quick view need. Small enough to send to the browser for all products. */
export type ProductSummary = {
  id: string;
  slug: string;
  name: string;
  subtitle: string;
  material: string;
  dimensions: string;
  image?: { src: string; alt: string; visualization: boolean };
  category: Product["category"];
  collection: Product["collection"];
  size?: SizeClass;
  /** The price the lists show and sort by: see `startingPrice`. */
  priceInr?: number;
  /** True when that is the lowest price among its sizes and options. */
  priceFrom: boolean;
};

export function toSummary(product: Product): ProductSummary {
  const image = product.images[0];
  return {
    id: product.id,
    slug: product.slug,
    name: product.name,
    subtitle: product.subtitle,
    material: product.material,
    dimensions: product.dimensions,
    image: image ? { src: image.src, alt: image.alt, visualization: image.visualization } : undefined,
    category: product.category,
    collection: product.collection,
    size: product.size,
    ...startingPrice(product),
  };
}

export type SortOrder = "recommended" | "name" | "name-desc" | "price" | "price-desc";
export const sortOrders: SortOrder[] = ["recommended", "name", "name-desc", "price", "price-desc"];

export type ShopFilters = {
  /** Words typed in the search box. Matched against name, reference, material, subtitle and category. */
  query: string;
  collections: string[];
  categories: string[];
  sizes: SizeClass[];
  sort: SortOrder;
};

export const noFilters: ShopFilters = { query: "", collections: [], categories: [], sizes: [], sort: "recommended" };

/**
 * Text as a search compares it: lower case, without accents or punctuation,
 * so "Live-edge" matches "live edge". The vowel signs of Hindi and Gujarati
 * are marks too, but they are part of the word and stay. The two invisible
 * joiners that some keyboards add between letters go.
 */
export function plainWords(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f\u200c\u200d]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim();
}

/**
 * The products that match, in the chosen order.
 * Every search word must be found. Within one kind of filter any choice may
 * match (Tables or Seating); different kinds must all match (Tables and Large).
 */
export function filterProducts(products: ProductSummary[], filters: ShopFilters): ProductSummary[] {
  const words = plainWords(filters.query).split(" ").filter(Boolean);
  const matching = products.filter((product) => {
    if (filters.collections.length > 0 && !filters.collections.includes(product.collection.slug)) return false;
    if (filters.categories.length > 0 && !filters.categories.includes(product.category.slug)) return false;
    if (filters.sizes.length > 0 && !(product.size && filters.sizes.includes(product.size))) return false;
    if (words.length === 0) return true;
    const text = plainWords(`${product.name} ${product.id} ${product.material} ${product.subtitle} ${product.category.name}`);
    return words.every((word) => text.includes(word));
  });

  // Products without a price ("Price on request") go after priced ones in both price orders.
  const byPrice = (direction: 1 | -1) => (a: ProductSummary, b: ProductSummary) => {
    if (a.priceInr === undefined || b.priceInr === undefined) {
      return a.priceInr === b.priceInr ? 0 : a.priceInr === undefined ? 1 : -1;
    }
    return (a.priceInr - b.priceInr) * direction;
  };
  switch (filters.sort) {
    case "name":
      return [...matching].sort((a, b) => a.name.localeCompare(b.name));
    case "name-desc":
      return [...matching].sort((a, b) => b.name.localeCompare(a.name));
    case "price":
      return [...matching].sort(byPrice(1));
    case "price-desc":
      return [...matching].sort(byPrice(-1));
    default:
      return matching; // catalogue order
  }
}

/** Reads the filters from an address's query (?q=oak&category=tables&category=seating&size=large&sort=name). */
export function filtersFromQuery(query: URLSearchParams): ShopFilters {
  const sort = query.get("sort") as SortOrder | null;
  return {
    query: query.get("q") ?? "",
    collections: query.getAll("collection"),
    categories: query.getAll("category"),
    sizes: query.getAll("size").filter((size): size is SizeClass => sizeClasses.includes(size as SizeClass)),
    sort: sort && sortOrders.includes(sort) ? sort : "recommended",
  };
}

/** The query for a set of filters, empty when nothing is chosen. */
export function filtersToQuery(filters: ShopFilters): string {
  const query = new URLSearchParams();
  if (filters.query.trim()) query.set("q", filters.query.trim());
  for (const collection of filters.collections) query.append("collection", collection);
  for (const category of filters.categories) query.append("category", category);
  for (const size of filters.sizes) query.append("size", size);
  if (filters.sort !== "recommended") query.set("sort", filters.sort);
  return query.toString();
}
