/**
 * Fills the products table of this site's own database from db/seed/catalogue.json.
 * Safe to run again: existing products are updated, none are deleted.
 *
 *   npm run db:seed
 */
import { readFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/neon-http";
import { products, siteSettings } from "../src/db/schema";
import { parseProducts } from "../src/features/products/types";

try {
  process.loadEnvFile(".env.local");
} catch {
  // No .env.local: DATABASE_URL must already be set.
}
const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set.");

const db = drizzle(neon(url));
const documents: unknown[] = JSON.parse(readFileSync("db/seed/catalogue.json", "utf8"));
const catalogue = parseProducts(documents);
if (catalogue.length !== documents.length) {
  throw new Error(`${documents.length - catalogue.length} products in the seed file failed the product checks.`);
}

for (const [index, product] of catalogue.entries()) {
  const row = { ...product, scene: product.scene ?? null, priceInr: product.priceInr ?? null, sortOrder: index };
  await db
    .insert(products)
    .values(row)
    .onConflictDoUpdate({ target: products.id, set: { ...row, updatedAt: sql`now()` } });
}
await db
  .insert(siteSettings)
  .values({ id: 1, whatsapp: process.env.WHATSAPP_NUMBER || null })
  .onConflictDoNothing();

console.log(`Seeded ${catalogue.length} products.`);
