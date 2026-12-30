import "server-only";
import { and, asc, eq, isNotNull } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { getDb } from "@/db/client";
import { catalogue } from "@/db/schema";
import snapshot from "../../../db/seed/catalogue.json";
import { parseProducts, type Product } from "./types";

/**
 * All published, visible products.
 *
 * Reads the database when DATABASE_URL is set. Without it (for example on a
 * computer with no .env.local) it falls back to the snapshot in
 * db/seed/catalogue.json, taken from the old database on 27 October 2026.
 */
export async function getProducts(): Promise<Product[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("catalogue");

  if (!process.env.DATABASE_URL) {
    console.warn("DATABASE_URL is not set: showing the catalogue snapshot from db/seed.");
    return parseProducts(snapshot);
  }

  const rows = await getDb()
    .select({ published: catalogue.published })
    .from(catalogue)
    .where(and(eq(catalogue.visible, true), isNotNull(catalogue.published)))
    .orderBy(asc(catalogue.productId));
  return parseProducts(rows.map((row) => row.published));
}

export async function getProductBySlug(slug: string): Promise<Product | undefined> {
  return (await getProducts()).find((product) => product.slug === slug);
}
