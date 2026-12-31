import { randomUUID } from "node:crypto";
import { drizzle } from "drizzle-orm/pg-proxy";
import { catalogueFromSeed } from "../features/products/types";
import type { SqlExecutor, Statement } from "./migrate";
import { categories, media, productFields, productImages, products, siteSettings } from "./schema";

/** Builds SQL only; it is never asked to run a query. */
const build = drizzle(async () => {
  throw new Error("This database object only builds SQL.");
});

function chunks<T>(rows: T[], size: number): T[][] {
  const result: T[][] = [];
  for (let start = 0; start < rows.length; start += size) result.push(rows.slice(start, start + size));
  return result;
}

/**
 * Loads the starting catalogue into an EMPTY products table, in one
 * transaction. If the table already holds products it does nothing, so
 * products edited in Studio are never overwritten.
 * Returns how many products were loaded.
 */
export async function seedProductsIfEmpty(executor: SqlExecutor, documents: unknown[]): Promise<number> {
  const [{ total }] = await executor.query(`SELECT count(*)::int AS total FROM "products"`);
  if (Number(total) > 0) return 0;

  const catalogue = catalogueFromSeed(documents);
  if (catalogue.length !== documents.length) {
    throw new Error(`${documents.length - catalogue.length} products in the seed file failed the product checks.`);
  }

  // The collections are created by the migrations.
  const collectionIds = new Map(
    (await executor.query(`SELECT "id", "slug" FROM "collections"`)).map((row) => [String(row.slug), String(row.id)]),
  );

  const categoryRows = new Map<string, typeof categories.$inferInsert>();
  const mediaRows = new Map<string, typeof media.$inferInsert & { id: string }>();
  const productRows: (typeof products.$inferInsert)[] = [];
  const imageRows: (typeof productImages.$inferInsert)[] = [];
  const fieldRows: (typeof productFields.$inferInsert)[] = [];
  const now = new Date();

  catalogue.forEach((product, index) => {
    const collectionId = collectionIds.get(product.collection.slug);
    if (!collectionId) throw new Error(`Collection ${product.collection.slug} is missing. Run the migrations first.`);

    let category = categoryRows.get(product.category.slug);
    if (!category) {
      category = {
        id: randomUUID(),
        collectionId,
        slug: product.category.slug,
        name: product.category.name,
        sortOrder: categoryRows.size,
      };
      categoryRows.set(product.category.slug, category);
    }

    productRows.push({
      id: product.id,
      slug: product.slug,
      categoryId: category.id!,
      name: product.name,
      subtitle: product.subtitle,
      story: product.story,
      material: product.material,
      dimensions: product.dimensions,
      priceInr: product.priceInr ?? null,
      status: "published",
      publishedAt: now,
      sortOrder: index,
    });

    product.images.forEach((image, position) => {
      let row = mediaRows.get(image.src);
      if (!row) {
        row = {
          id: randomUUID(),
          url: image.src,
          alt: image.alt,
          visualization: image.visualization,
          contentType: contentTypeOf(image.src),
        };
        mediaRows.set(image.src, row);
      }
      imageRows.push({ productId: product.id, mediaId: row.id, role: image.role, sortOrder: position + 1 });
    });

    product.fields.forEach((field, position) => {
      fieldRows.push({
        productId: product.id,
        key: field.key,
        type: field.type,
        label: field.label,
        hint: field.hint ?? null,
        options: field.options,
        required: field.required,
        maxLength: field.maxLength ?? null,
        min: field.min ?? null,
        max: field.max ?? null,
        visibleWhen: field.visibleWhen ?? null,
        sortOrder: position + 1,
      });
    });
  });

  const statements: Statement[] = [
    ...chunks([...categoryRows.values()], 100).map((rows) => build.insert(categories).values(rows)),
    ...chunks([...mediaRows.values()], 100).map((rows) => build.insert(media).values(rows)),
    ...chunks(productRows, 50).map((rows) => build.insert(products).values(rows)),
    ...chunks(imageRows, 200).map((rows) => build.insert(productImages).values(rows)),
    ...chunks(fieldRows, 100).map((rows) => build.insert(productFields).values(rows)),
    build.insert(siteSettings).values({ id: 1 }).onConflictDoNothing(),
  ].map((query) => {
    const { sql, params } = query.toSQL();
    return { text: sql, params };
  });

  await executor.transaction(statements);
  return productRows.length;
}

function contentTypeOf(path: string): string {
  const extension = path.toLowerCase().split(".").pop();
  if (extension === "webp") return "image/webp";
  if (extension === "png") return "image/png";
  if (extension === "avif") return "image/avif";
  return "image/jpeg";
}
