import { and, asc, eq, like } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { categories, collections, media, productFields, productImages, productVariants, products, redirects, type LocalizedText } from "@/db/schema";
import { mediaPicture } from "@/features/media/address";
import type { CatalogueField, CatalogueImage, CatalogueProduct, CatalogueVariant } from "./types";

type Database = PgDatabase<PgQueryResultHKT, Record<string, unknown>>;

/**
 * Reads every published product with its category, collection, pictures,
 * order-form questions and the sizes and options on offer, in catalogue
 * order. A product whose category or collection is hidden is left out.
 * Works with any Postgres driver, so the tests can run it against an
 * in-memory database.
 */
export async function loadCatalogue(db: Database): Promise<CatalogueProduct[]> {
  const placeOf = <T extends typeof categories | typeof collections>({ slug, name, sortOrder }: T) => ({ slug, name, sortOrder });
  const { id, slug, name, subtitle, story, material, dimensions, priceInr, deliveryDays, featured } = products;
  const [productRows, imageRows, fieldRows, variantRows] = await Promise.all([
    db
      // Only what is shown, and above all not the drafts that wait in Studio: see src/features/content/load.ts.
      .select({ product: { id, slug, name, subtitle, story, material, dimensions, priceInr, deliveryDays, featured }, category: placeOf(categories), collection: placeOf(collections) })
      .from(products)
      .innerJoin(categories, eq(products.categoryId, categories.id))
      .innerJoin(collections, eq(categories.collectionId, collections.id))
      .where(and(eq(products.status, "published"), eq(categories.visible, true), eq(collections.visible, true)))
      .orderBy(asc(products.sortOrder), asc(products.id)),
    db
      .select({ image: productImages, media })
      .from(productImages)
      .innerJoin(media, eq(productImages.mediaId, media.id))
      .orderBy(asc(productImages.sortOrder), asc(productImages.id)),
    db.select().from(productFields).orderBy(asc(productFields.sortOrder), asc(productFields.id)),
    db.select().from(productVariants).where(eq(productVariants.active, true)).orderBy(asc(productVariants.sortOrder), asc(productVariants.id)),
  ]);

  const images = new Map<string, CatalogueImage[]>();
  for (const row of imageRows) {
    const picture = mediaPicture(row.media);
    if (!picture) continue;
    const list = images.get(row.image.productId) ?? [];
    list.push({ ...picture, alt: row.media.alt, role: row.image.role, visualization: row.media.visualization });
    images.set(row.image.productId, list);
  }

  const fields = new Map<string, CatalogueField[]>();
  for (const row of fieldRows) {
    const list = fields.get(row.productId) ?? [];
    list.push({
      key: row.key,
      type: row.type,
      label: row.label,
      hint: row.hint ?? undefined,
      options: row.options,
      required: row.required,
      maxLength: row.maxLength ?? undefined,
      min: row.min ?? undefined,
      max: row.max ?? undefined,
      visibleWhen: row.visibleWhen ?? undefined,
    });
    fields.set(row.productId, list);
  }

  const variants = new Map<string, CatalogueVariant[]>();
  for (const row of variantRows) {
    const list = variants.get(row.productId) ?? [];
    list.push({ id: row.id, name: row.name, priceInr: row.priceInr ?? undefined });
    variants.set(row.productId, list);
  }

  return productRows.map(({ product, category, collection }) => ({
    id: product.id,
    slug: product.slug,
    name: product.name,
    subtitle: product.subtitle,
    story: product.story,
    material: product.material,
    dimensions: product.dimensions,
    category: { slug: category.slug, name: category.name, sortOrder: category.sortOrder },
    collection: { slug: collection.slug, name: collection.name, sortOrder: collection.sortOrder },
    images: images.get(product.id) ?? [],
    fields: fields.get(product.id) ?? [],
    variants: variants.get(product.id) ?? [],
    priceInr: product.priceInr ?? undefined,
    deliveryDays: product.deliveryDays ?? undefined,
    featured: product.featured,
  }));
}

/**
 * What the owner wrote in Studio about each collection that is shown on the
 * website, by the collection's address. A collection with no description is
 * left out, and the pages then show the site's own short text for it.
 */
export async function loadCollectionDescriptions(db: Database): Promise<Record<string, LocalizedText>> {
  const rows = await db.select({ slug: collections.slug, description: collections.description }).from(collections).where(eq(collections.visible, true));
  return Object.fromEntries(rows.flatMap((row) => (row.description ? [[row.slug, row.description]] : [])));
}

/** Where an address that is no longer used leads now, and whether for good. */
export type MovedAddress = { to: string; permanent: boolean };

/**
 * Where each product address that is no longer used leads now, without the
 * language part: { "/shop/old-name": { to: "/shop/new-name", permanent: false } }.
 * Publishing a product at a new address in Studio writes these, so a link
 * that visitors already have keeps working.
 */
export async function loadMovedAddresses(db: Database): Promise<Record<string, MovedAddress>> {
  const rows = await db.select().from(redirects).where(like(redirects.fromPath, "/shop/%"));
  return Object.fromEntries(rows.map((row) => [row.fromPath, { to: row.toPath, permanent: row.permanent }]));
}

/** The product at an address (the part after /shop/), or the one that had that address before. `moved` is what `loadMovedAddresses` gives. */
export function findProduct(products: CatalogueProduct[], moved: Record<string, MovedAddress>, slug: string): CatalogueProduct | undefined {
  const at = (path: string) => products.find((product) => `/shop/${product.slug}` === path);
  return at(`/shop/${slug}`) ?? at(moved[`/shop/${slug}`]?.to ?? "");
}
