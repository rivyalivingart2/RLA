import { count } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { parseProducts } from "../features/products/types";
import { products, siteSettings } from "./schema";

type Database = PgDatabase<PgQueryResultHKT, Record<string, unknown>>;

/**
 * Loads the starting catalogue into an EMPTY products table.
 * If the table already holds products it does nothing, so products edited
 * in Studio are never overwritten.
 */
export async function seedProductsIfEmpty(db: Database, documents: unknown[]): Promise<number> {
  const [{ total }] = await db.select({ total: count() }).from(products);
  if (total > 0) return 0;

  const catalogue = parseProducts(documents);
  if (catalogue.length !== documents.length) {
    throw new Error(`${documents.length - catalogue.length} products in the seed file failed the product checks.`);
  }
  const rows = catalogue.map((product, index) => ({
    ...product,
    scene: product.scene ?? null,
    priceInr: product.priceInr ?? null,
    sortOrder: index,
  }));
  for (let start = 0; start < rows.length; start += 25) {
    await db.insert(products).values(rows.slice(start, start + 25));
  }
  await db.insert(siteSettings).values({ id: 1 }).onConflictDoNothing();
  return rows.length;
}
