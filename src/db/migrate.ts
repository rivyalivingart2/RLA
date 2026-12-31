/**
 * Applies the SQL files in db/migrations, each one as a single transaction:
 * a migration either runs completely or leaves the database exactly as it was.
 *
 * Drizzle's own migrator for Neon's HTTP driver sends the statements one by
 * one with no transaction, so a failure half-way would leave a half-changed
 * database. This runner keeps the same bookkeeping table
 * (drizzle.__drizzle_migrations), so the two can be mixed.
 */
import { readMigrationFiles } from "drizzle-orm/migrator";

export type Statement = string | { text: string; params: unknown[] };

/** The few database operations the migration and seed steps need, for any driver. */
export type SqlExecutor = {
  query(text: string): Promise<Record<string, unknown>[]>;
  /** Runs every statement in one transaction: all of them, or none. */
  transaction(statements: Statement[]): Promise<void>;
};

const TABLE = `"drizzle"."__drizzle_migrations"`;

/**
 * Applies every migration newer than the last one recorded, in order.
 * `limit` stops after that many files (used by tests to stop at an old schema).
 * Returns how many were applied.
 */
export async function applyMigrations(
  executor: SqlExecutor,
  options: { migrationsFolder: string; limit?: number },
): Promise<number> {
  const migrations = readMigrationFiles({ migrationsFolder: options.migrationsFolder }).slice(0, options.limit);

  await executor.query(`CREATE SCHEMA IF NOT EXISTS "drizzle"`);
  await executor.query(
    `CREATE TABLE IF NOT EXISTS ${TABLE} (id SERIAL PRIMARY KEY, hash text NOT NULL, created_at bigint)`,
  );
  const [last] = await executor.query(`SELECT created_at FROM ${TABLE} ORDER BY created_at DESC LIMIT 1`);
  const lastApplied = last ? Number(last.created_at) : -1;

  let applied = 0;
  for (const migration of migrations) {
    if (migration.folderMillis <= lastApplied) continue;
    await executor.transaction([
      ...migration.sql.filter((statement) => statement.trim() !== ""),
      {
        text: `INSERT INTO ${TABLE} ("hash", "created_at") VALUES ($1, $2)`,
        params: [migration.hash, migration.folderMillis],
      },
    ]);
    applied += 1;
  }
  return applied;
}
