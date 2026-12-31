import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import type { SqlExecutor } from "../../src/db/migrate";

/** An in-memory Postgres for tests, with the same executor interface the real setup uses on Neon. */
export function createTestDatabase() {
  const client = new PGlite();
  const executor: SqlExecutor = {
    query: async (text) => (await client.query<Record<string, unknown>>(text)).rows,
    async transaction(statements) {
      await client.transaction(async (tx) => {
        for (const statement of statements) {
          if (typeof statement === "string") await tx.query(statement);
          else await tx.query(statement.text, statement.params);
        }
      });
    },
  };
  return { client, executor, db: drizzle(client) };
}
