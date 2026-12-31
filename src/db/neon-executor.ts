import { neon } from "@neondatabase/serverless";
import { pointAtLocalDatabase } from "./local";
import type { SqlExecutor } from "./migrate";

/**
 * Runs migration and seed statements on Neon over HTTPS. Neon's `transaction()`
 * sends all the statements in one request and runs them as one transaction.
 */
export function neonExecutor(url: string): SqlExecutor {
  pointAtLocalDatabase(url);
  const sql = neon(url);
  return {
    query: (text) => sql.query(text) as Promise<Record<string, unknown>[]>,
    async transaction(statements) {
      await sql.transaction(
        statements.map((statement) =>
          typeof statement === "string" ? sql.query(statement) : sql.query(statement.text, statement.params),
        ),
      );
    },
  };
}
