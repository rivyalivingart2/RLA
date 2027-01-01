import { collectionsOf, groupByCategory } from "./listing";
import type { Product } from "./types";

/**
 * Which pieces the home page shows, and where. `products` is the catalogue in
 * its order. A piece marked Featured in Studio comes first for its collection
 * and its category; where none is, the first in catalogue order is taken. No
 * piece is shown twice while its category has another.
 */
export function homePicks(products: Product[]) {
  const categories = groupByCategory(products);

  // The hero shows the first piece that has a wide picture of it in a room.
  const hero = products.find((product) => product.images.some((image) => image.role === "scene")) ?? products[0];

  // The collections, each with its categories and one piece to stand for it.
  const collections = collectionsOf(products).map((collection) => {
    const own = categories.filter((group) => group.products[0].collection.slug === collection.slug);
    const pieces = own.flatMap((group) => group.products);
    const others = pieces.filter((product) => product.id !== hero?.id);
    return { ...collection, categories: own, face: featuredFirst(others) ?? pieces[0], total: pieces.length };
  });

  // One piece from each category, skipping the ones already shown above.
  const used = new Set([hero?.id, ...collections.map((collection) => collection.face?.id)]);
  const unused = (group: { products: Product[] }) => group.products.filter((product) => !used.has(product.id));
  const row = categories.map((group) => featuredFirst(unused(group)) ?? group.products[0]);

  const flowers = categories.find((group) => group.category.slug === "flower-preservation");
  const closing = flowers && unused(flowers).find((product) => !row.includes(product));

  return { hero, collections, row, closing };
}

const featuredFirst = (products: Product[]): Product | undefined => products.find((product) => product.featured) ?? products[0];
