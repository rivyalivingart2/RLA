import { neon, neonConfig } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { applyMigrations } from "../../src/db/migrate";
import { neonExecutor } from "../../src/db/neon-executor";
import * as schema from "../../src/db/schema";
import { createNeonEmulator } from "./neon-emulator";

/** The address of the in-memory database. */
export const url = "postgres://test:test@localhost:4444/test";

/**
 * A fresh in-memory database reached through Neon's own driver, with every
 * migration applied: the same code path the live site uses, with nothing
 * leaving this process. `limit` stops after that many migrations.
 */
export async function createNeonTestDatabase({ limit }: { limit?: number } = {}) {
  const emulator = createNeonEmulator();
  neonConfig.fetchFunction = emulator.fetchFunction;
  await applyMigrations(neonExecutor(url), { migrationsFolder: "db/migrations", limit });
  return { db: drizzle(neon(url), { schema }), emulator };
}
