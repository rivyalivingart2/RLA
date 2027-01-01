/**
 * The collections and categories of a list of products, each once, in the
 * order the owner set in Studio. The home page and the shop's filters take
 * them from here. Plain code without the database, so the browser can use it.
 */
type Place = { slug: string; sortOrder: number };
type Placed = { category: Place; collection: Place };

/** The collections the products are in. Two with the same number keep the order their first products come in. */
export function collectionsOf<P extends Placed>(products: P[]): P["collection"][] {
  const found = new Map<string, P["collection"]>();
  for (const { collection } of products) if (!found.has(collection.slug)) found.set(collection.slug, collection);
  return [...found.values()].sort((a, b) => a.sortOrder - b.sortOrder);
}

/**
 * The categories the products are in, each with its products.
 *
 * A category's number counts through the whole shop, not only inside its
 * collection (`taxonomy.ts` keeps it that way). Should two have the same
 * number, the collection that comes first decides, then the first product.
 */
export function groupByCategory<P extends Placed>(products: P[]): { category: P["category"]; products: P[] }[] {
  const groups = new Map<string, P[]>();
  for (const product of products) {
    const group = groups.get(product.category.slug);
    if (group) group.push(product);
    else groups.set(product.category.slug, [product]);
  }
  return [...groups.values()]
    .sort(([a], [b]) => a.category.sortOrder - b.category.sortOrder || a.collection.sortOrder - b.collection.sortOrder)
    .map((group) => ({ category: group[0].category, products: group }));
}

/** The categories the products are in, without the products. */
export const categoriesOf = <P extends Placed>(products: P[]): P["category"][] => groupByCategory(products).map((group) => group.category);
