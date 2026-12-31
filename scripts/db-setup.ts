/**
 * Brings this site's database up to date: applies new migrations (each one
 * completely or not at all), then loads the starting catalogue if the
 * products table is empty. Safe to run again.
 * `npm run build` runs it first, on any host. Without DATABASE_URL it does nothing.
 *
 *   npm run db:setup
 */
import { readFileSync } from "node:fs";
import { applyMigrations } from "../src/db/migrate";
import { neonExecutor } from "../src/db/neon-executor";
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
  const executor = neonExecutor(url);
  const applied = await applyMigrations(executor, { migrationsFolder: "db/migrations" });
  const added = await seedProductsIfEmpty(executor, JSON.parse(readFileSync("db/seed/catalogue.json", "utf8")));
  console.log(
    `db:setup: database is up to date (${applied} new migration${applied === 1 ? "" : "s"} applied` +
      (added > 0 ? `, ${added} starting products loaded).` : ")."),
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
