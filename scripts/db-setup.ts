/**
 * Brings this site's database up to date: applies new migrations, then loads
 * the starting catalogue if the products table is empty. Safe to run again.
 * `npm run build` runs it first, on any host. Without DATABASE_URL it does nothing.
 *
 *   npm run db:setup
 */
import { readFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { migrate } from "drizzle-orm/neon-http/migrator";
import { seedProductsIfEmpty } from "../src/db/seed";

try {
  process.loadEnvFile(".env.local");
} catch {
  // No .env.local: DATABASE_URL comes from the environment, if at all.
}

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.log("db:setup skipped: DATABASE_URL is not set.");
    return;
  }
  const db = drizzle(neon(url));
  await migrate(db, { migrationsFolder: "db/migrations" });
  const added = await seedProductsIfEmpty(db, JSON.parse(readFileSync("db/seed/catalogue.json", "utf8")));
  console.log(
    added > 0
      ? `db:setup: database is up to date, ${added} starting products loaded.`
      : "db:setup: database is up to date.",
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
