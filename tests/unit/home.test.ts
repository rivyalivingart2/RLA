import assert from "node:assert/strict";
import { test } from "node:test";
import snapshot from "../../db/seed/catalogue.json" with { type: "json" };
import { homePicks } from "../../src/features/products/home";
import { categoriesOf, collectionsOf, groupByCategory } from "../../src/features/products/listing";
import { catalogueFromSeed, localizeProduct, type Product } from "../../src/features/products/types";

const products = catalogueFromSeed(snapshot).map((product) => localizeProduct(product, "en"));
const slugs = (places: { slug: string }[]) => places.map((place) => place.slug);

/** The order the public site had before it followed Studio, when it went by the first product of each. */
const collectionOrder = ["furniture-and-spatial-art", "memory-art", "personal-art-and-gifts"];
const categoryOrder = [
  "tables", "consoles", "seating", "baby-keepsakes", "spatial-art", "flower-preservation", "preservation-clocks", "ceremony-trays",
  "invitation-memories", "nameplates", "home-objects", "jewellery", "festive", "accessories", "desk-objects",
];

test("with the starting catalogue, collections and categories stand where they always stood", () => {
  assert.deepEqual(slugs(collectionsOf(products)), collectionOrder);
  assert.deepEqual(slugs(categoriesOf(products)), categoryOrder);
  const firstSeen = (places: { slug: string }[]) => [...new Set(slugs(places))];
  assert.deepEqual(firstSeen(products.map((product) => product.collection)), collectionOrder, "the same as going by the first product of each");
  assert.deepEqual(firstSeen(products.map((product) => product.category)), categoryOrder);
});

test("collections and categories follow the order set in Studio, whatever order the products come in", () => {
  const places = { furniture: { slug: "furniture", sortOrder: 1 }, memory: { slug: "memory", sortOrder: 0 } };
  const piece = (id: string, collection: keyof typeof places, category: string, sortOrder: number) => ({ id, collection: places[collection], category: { slug: category, sortOrder } });
  const pieces = [piece("a", "furniture", "tables", 3), piece("b", "memory", "frames", 1), piece("c", "furniture", "seating", 2), piece("d", "furniture", "tables", 3)];
  assert.deepEqual(slugs(collectionsOf(pieces)), ["memory", "furniture"]);
  assert.deepEqual(slugs(categoriesOf(pieces)), ["frames", "seating", "tables"]);
  assert.deepEqual(groupByCategory(pieces).map((group) => group.products.map((product) => product.id)), [["b"], ["c"], ["a", "d"]], "the products of a category keep their own order");

  // Two categories with the same number: the collection that comes first decides, then the first product.
  const tied = [piece("a", "furniture", "tables", 1), piece("b", "furniture", "seating", 1), piece("c", "memory", "frames", 1)];
  assert.deepEqual(slugs(categoriesOf(tied)), ["frames", "tables", "seating"]);
  assert.deepEqual(categoriesOf([]), []);
});

/** What the home page shows, by the products' references. */
function shownAtHome(catalogue: Product[], arrivals?: string[]) {
  const { hero, collections, row, closing } = homePicks(catalogue, arrivals?.map((id) => ({ id })));
  return { hero: hero?.id, faces: collections.map((collection) => collection.face?.id), row: row.map((product) => product.id), closing: closing?.id };
}

test("with no product marked Featured, the home page is as it always was", () => {
  assert.ok(products.every((product) => !product.featured), "nothing in the starting catalogue is featured");
  assert.deepEqual(shownAtHome(products), {
    hero: "DP001",
    faces: ["DP013", "DP107", "DP119"],
    row: ["DP002", "DP035", "DP048", "DP108", "DP069", "DP085", "DP091", "DP095", "DP099", "DP103", "DP114", "DP109", "DP111", "DP112", "DP113"],
    closing: "DP086",
  });
  assert.deepEqual(homePicks(products).collections.map((collection) => [collection.slug, slugs(collection.categories.map((group) => group.category)), collection.total]), [
    ["furniture-and-spatial-art", ["tables", "consoles", "seating", "spatial-art"], 84],
    ["memory-art", ["baby-keepsakes", "flower-preservation", "preservation-clocks", "ceremony-trays", "invitation-memories", "nameplates"], 24],
    ["personal-art-and-gifts", ["home-objects", "jewellery", "festive", "accessories", "desk-objects"], 12],
  ]);
  assert.deepEqual(shownAtHome([]), { hero: undefined, faces: [], row: [], closing: undefined });
});

test("a featured product stands for its collection, or else for its category", () => {
  const feature = (...ids: string[]) => shownAtHome(products.map((product) => ({ ...product, featured: ids.includes(product.id) })));
  const usual = shownAtHome(products);

  // DP050 is a seat: it becomes the picture of the furniture collection, so its category shows its usual piece.
  const one = feature("DP050");
  assert.deepEqual(one.faces, ["DP050", "DP107", "DP119"]);
  assert.deepEqual(one.row, usual.row.map((id) => (id === "DP002" ? "DP013" : id)), "the table that stood for the collection is free for its category");

  // A second one in another category of the same collection leads its category.
  const two = feature("DP050", "DP070");
  assert.deepEqual(two.faces, one.faces);
  assert.equal(two.row[categoryOrder.indexOf("spatial-art")], "DP070");

  // The piece in the hero is not shown a second time.
  assert.deepEqual(feature("DP001"), usual);
});

test("a piece in New arrivals is shown nowhere else on the page while there is another", () => {
  const usual = shownAtHome(products);
  assert.deepEqual(shownAtHome(products, []), usual, "without arrivals the page stays as it is");

  // The usual face of a collection, the usual piece of a category and the piece of the closing call, all new.
  const arrivals = ["DP013", "DP035", "DP085", "DP086"];
  const page = shownAtHome(products, arrivals);
  assert.deepEqual([page.faces, page.row, page.closing].flat().filter((id) => arrivals.includes(id!)), []);
  assert.equal(page.hero, usual.hero, "the opening keeps its piece");
  assert.equal(page.row.length, usual.row.length);
  assert.equal(new Set([page.hero, ...page.faces, ...page.row, page.closing]).size, 1 + 3 + 15 + 1, "and nothing else comes twice either");

  // A featured piece wins also when it is new.
  const featured = products.map((product) => ({ ...product, featured: product.id === "DP035" }));
  assert.equal(shownAtHome(featured, arrivals).faces[0], "DP035");

  // A category, a collection or the flowers with nothing else show it again rather than nothing.
  const consoles = products.filter((product) => product.category.slug === "consoles").map((product) => product.id);
  assert.equal(shownAtHome(products, consoles).row[categoryOrder.indexOf("consoles")], usual.row[categoryOrder.indexOf("consoles")]);
  assert.deepEqual(shownAtHome(products, products.map((product) => product.id)), usual);
});
