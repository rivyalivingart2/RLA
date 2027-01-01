import { collectionsOf, groupByCategory } from "./listing";
import type { Product } from "./types";

/**
 * Which pieces the home page shows, and where. `products` is the catalogue in
 * its order. A piece marked Featured in Studio comes first for its collection
 * and its category; where none is, the first in catalogue order is taken. No
 * piece is shown twice while its category has another.
 *
 * `arrivals` are the pieces that stand in New arrivals: give them only when
 * the page shows that section. They are then passed over everywhere else,
 * unless a category or a collection has nothing else, or the owner marked the
 * piece Featured.
 */
export function homePicks(products: Product[], arrivals: Pick<Product, "id">[] = []) {
  const categories = groupByCategory(products);
  const lately = new Set(arrivals.map((product) => product.id));
  const isFree = (product: Product) => product.featured || !lately.has(product.id);
  /** The piece that speaks for a list: a featured one, else the first that New arrivals does not show, else the first. */
  const best = (list: Product[]): Product | undefined => list.find((product) => product.featured) ?? list.find(isFree) ?? list[0];

  // The hero shows the first piece that has a wide picture of it in a room.
  const hero = products.find((product) => product.images.some((image) => image.role === "scene")) ?? products[0];

  // The collections, each with its categories and one piece to stand for it.
  const collections = collectionsOf(products).map((collection) => {
    const own = categories.filter((group) => group.products[0].collection.slug === collection.slug);
    const pieces = own.flatMap((group) => group.products);
    const others = pieces.filter((product) => product.id !== hero?.id);
    return { ...collection, categories: own, face: best(others) ?? pieces[0], total: pieces.length };
  });

  // One piece from each category, skipping the ones already shown above.
  const used = new Set([hero?.id, ...collections.map((collection) => collection.face?.id)]);
  const unused = (group: { products: Product[] }) => group.products.filter((product) => !used.has(product.id));
  const row = categories.map((group) => best(unused(group)) ?? group.products[0]);

  const flowers = categories.find((group) => group.category.slug === "flower-preservation");
  const left = flowers ? unused(flowers).filter((product) => !row.includes(product)) : [];
  const closing: Product | undefined = left.find(isFree) ?? left[0];

  return { hero, collections, row, closing };
}
