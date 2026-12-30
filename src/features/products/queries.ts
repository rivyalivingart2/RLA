import "server-only";
import { asc, eq } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { getDb } from "@/db/client";
import { products } from "@/db/schema";
import snapshot from "../../../db/seed/catalogue.json";
import { parseProducts, type Product } from "./types";

/**
 * All visible products, in catalogue order.
 *
 * Reads this site's own database when DATABASE_URL is set. Without it (for
 * example on a computer with no .env.local) it shows the starting catalogue
 * in db/seed/catalogue.json.
 */
export async function getProducts(): Promise<Product[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("catalogue");

  if (!process.env.DATABASE_URL) {
    console.warn("DATABASE_URL is not set: showing the starting catalogue from db/seed.");
    return parseProducts(snapshot);
  }

  const rows = await getDb()
    .select()
    .from(products)
    .where(eq(products.visible, true))
    .orderBy(asc(products.sortOrder), asc(products.id));
  return parseProducts(rows.map((row) => ({ ...row, scene: row.scene ?? undefined })));
}

export async function getProductBySlug(slug: string): Promise<Product | undefined> {
  return (await getProducts()).find((product) => product.slug === slug);
}
