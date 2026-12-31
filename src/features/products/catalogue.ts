import { asc, eq } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { categories, collections, media, productFields, productImages, products } from "@/db/schema";
import type { CatalogueField, CatalogueImage, CatalogueProduct } from "./types";

type Database = PgDatabase<PgQueryResultHKT, Record<string, unknown>>;

/**
 * Reads every published product with its category, collection, pictures and
 * order-form questions, in catalogue order. Works with any Postgres driver,
 * so the tests can run it against an in-memory database.
 */
export async function loadCatalogue(db: Database): Promise<CatalogueProduct[]> {
  const [productRows, imageRows, fieldRows] = await Promise.all([
    db
      .select({ product: products, category: categories, collection: collections })
      .from(products)
      .innerJoin(categories, eq(products.categoryId, categories.id))
      .innerJoin(collections, eq(categories.collectionId, collections.id))
      .where(eq(products.status, "published"))
      .orderBy(asc(products.sortOrder), asc(products.id)),
    db
      .select({ image: productImages, media })
      .from(productImages)
      .innerJoin(media, eq(productImages.mediaId, media.id))
      .orderBy(asc(productImages.sortOrder), asc(productImages.id)),
    db.select().from(productFields).orderBy(asc(productFields.sortOrder), asc(productFields.id)),
  ]);

  const images = new Map<string, CatalogueImage[]>();
  for (const row of imageRows) {
    if (!row.media.url) continue; // Studio uploads are served by the media feature, built in phase 4.
    const list = images.get(row.image.productId) ?? [];
    list.push({
      src: row.media.url,
      alt: row.media.alt,
      role: row.image.role,
      visualization: row.media.visualization,
      focalX: row.media.focalX,
      focalY: row.media.focalY,
    });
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

  return productRows.map(({ product, category, collection }) => ({
    id: product.id,
    slug: product.slug,
    name: product.name,
    subtitle: product.subtitle,
    story: product.story,
    material: product.material,
    dimensions: product.dimensions,
    category: { slug: category.slug, name: category.name },
    collection: { slug: collection.slug, name: collection.name },
    images: images.get(product.id) ?? [],
    fields: fields.get(product.id) ?? [],
    priceInr: product.priceInr ?? undefined,
    deliveryDays: product.deliveryDays ?? undefined,
    featured: product.featured,
  }));
}
