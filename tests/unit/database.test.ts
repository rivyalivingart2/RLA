import assert from "node:assert/strict";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { asc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import snapshot from "../../db/seed/catalogue.json" with { type: "json" };
import { products } from "../../src/db/schema";
import { seedProductsIfEmpty } from "../../src/db/seed";
import { parseProducts } from "../../src/features/products/types";

/** Runs the real migrations and seed against an in-memory Postgres. */
test("migrations apply, the catalogue loads once, and rows read back as products", async () => {
  const db = drizzle(new PGlite());
  await migrate(db, { migrationsFolder: "db/migrations" });

  assert.equal(await seedProductsIfEmpty(db, snapshot), snapshot.length);
  assert.equal(await seedProductsIfEmpty(db, snapshot), 0, "a second run changes nothing");

  const rows = await db.select().from(products).where(eq(products.visible, true)).orderBy(asc(products.sortOrder));
  const read = parseProducts(rows.map((row) => ({ ...row, scene: row.scene ?? undefined })));
  assert.equal(read.length, snapshot.length);
  assert.equal(read[0].slug, "river-channel");
  assert.deepEqual(read[0].fields, parseProducts(snapshot)[0].fields);
});
