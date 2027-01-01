/**
 * A product as its public page would show it, made from the document Studio
 * edits. The Studio preview hands the result to the same component the
 * public page uses, so what staff check is what visitors will get.
 *
 * Nothing here reads the database: the preview page passes in what it read.
 */
import type { Locale } from "@/i18n/config";
import { pick } from "@/i18n/localized";
import type { ProductDoc } from "./doc";
import type { StudioPicture } from "./studio";
import type { TaxonomyCollection } from "./taxonomy";
import { localizeProduct, type CatalogueProduct, type Product, type ProductImage } from "./types";

/** A picture of the document in one language. `src` is null while the picture has no address to be shown from. */
export type PreviewPicture = Omit<ProductImage, "src"> & { src: string | null };

const canBeShown = (picture: PreviewPicture): picture is ProductImage => picture.src !== null;

/** The document's category and that category's collection, when the category still exists. */
function placeOf(doc: ProductDoc, taxonomy: TaxonomyCollection[]) {
  for (const collection of taxonomy) {
    const category = collection.categories.find((item) => item.id === doc.categoryId);
    if (category) return { category, collection };
  }
  return undefined;
}

/**
 * Every picture of the document in its order, in one language: also the ones
 * that cannot be shown yet, which the preview draws as an empty frame.
 * `pictures` holds the library's entries by their id.
 */
export function picturesFromDoc(doc: ProductDoc, pictures: Record<string, StudioPicture>, locale: Locale): PreviewPicture[] {
  return doc.images.map((image) => {
    const picture = pictures[image.mediaId];
    return {
      src: picture?.src ?? null,
      ...(picture?.srcSet ? { srcSet: picture.srcSet, width: picture.width ?? undefined, height: picture.height ?? undefined } : {}),
      alt: pick(image.alt, locale),
      role: image.role,
      visualization: picture?.visualization ?? false,
      focalX: picture?.focalX ?? 50,
      focalY: picture?.focalY ?? 50,
    };
  });
}

/**
 * The document as a product in one language, in the shape the public page
 * takes. As on the website: text without a translation falls back to
 * English, only variants that are switched on are offered, and only pictures
 * that can be shown are included.
 *
 * `id` is the product's reference, such as DP001, which the document itself
 * does not hold. `taxonomy` is every collection with its categories. A
 * category that no longer exists leaves the category and the collection empty.
 */
export function productFromDoc(id: string, doc: ProductDoc, pictures: Record<string, StudioPicture>, taxonomy: TaxonomyCollection[], locale: Locale): Product {
  const place = placeOf(doc, taxonomy);
  const nowhere = { slug: "", name: { en: "" }, sortOrder: 0 };
  const product: CatalogueProduct = {
    id,
    slug: doc.slug,
    name: doc.name,
    subtitle: doc.subtitle,
    story: doc.story,
    material: doc.material,
    dimensions: doc.dimensions,
    category: place ? { slug: place.category.slug, name: place.category.name, sortOrder: place.category.sortOrder } : nowhere,
    collection: place ? { slug: place.collection.slug, name: place.collection.name, sortOrder: place.collection.sortOrder } : nowhere,
    images: [],
    fields: doc.fields,
    variants: doc.variants.filter((variant) => variant.active).map((variant) => ({ id: variant.id, name: variant.name, priceInr: variant.priceInr ?? undefined })),
    priceInr: doc.priceInr ?? undefined,
    deliveryDays: doc.deliveryDays ?? undefined,
    featured: doc.featured,
  };
  return { ...localizeProduct(product, locale), images: picturesFromDoc(doc, pictures, locale).filter(canBeShown) };
}

/**
 * What staff should know before publishing what the preview shows, in plain
 * English: where the website would differ from it, and what has to be put
 * right first. Empty when there is nothing to add.
 */
export function previewNotes(doc: ProductDoc, pictures: Record<string, StudioPicture>, taxonomy: TaxonomyCollection[]): string[] {
  const notes: string[] = [];

  if (doc.images.length === 0) notes.push("This product has no pictures yet. The empty frame shows where the main picture will go.");
  doc.images.forEach((image, index) => {
    if (!pictures[image.mediaId]) notes.push(`Picture ${index + 1} is no longer in the library. Remove it from the product in the editor.`);
  });
  const waiting = doc.images.filter((image) => pictures[image.mediaId]?.src === null).length;
  if (waiting === 1) notes.push("1 picture cannot be shown yet. It is drawn here as an empty frame with its description, and the website leaves it out until it can be shown.");
  if (waiting > 1) notes.push(`${waiting} pictures cannot be shown yet. Each is drawn here as an empty frame with its description, and the website leaves them out until they can be shown.`);

  const place = placeOf(doc, taxonomy);
  if (!place) notes.push("The category of this product no longer exists. Choose a category in the editor.");
  else if (!place.category.visible) notes.push(`The category "${place.category.name.en}" is hidden, so this product stays off the website until the category is shown again.`);
  else if (!place.collection.visible) notes.push(`The collection "${place.collection.name.en}" is hidden, so this product stays off the website until the collection is shown again.`);

  return notes;
}
