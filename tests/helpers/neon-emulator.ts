import { PGlite, types } from "@electric-sql/pglite";

/**
 * A stand-in for Neon's HTTP endpoint, backed by an in-memory Postgres.
 *
 * The site talks to its database with Neon's driver, which posts each query
 * to an address ending in `/sql` and reads the values back as text. This
 * answers the same requests, so tests and a local copy of the site run the
 * very same database code as the live site, without touching Neon.
 * It holds nothing once the process stops.
 */
type Query = { query: string; params?: (string | null)[] };
type Body = Query | { queries: Query[] };
type Runner = Pick<PGlite, "query">;

// Neon sends every value as text and wants text back; the driver does the converting.
const asText: Record<number, (value: string) => string> = {};
for (const oid of Object.values(types)) if (typeof oid === "number") asText[oid] = (value) => value;

async function run(runner: Runner, { query, params }: Query) {
  const result = await runner.query<(string | null)[]>(query, params ?? [], { rowMode: "array", parsers: asText, serializers: asText });
  return {
    command: query.trim().split(/\s+/, 1)[0]?.toUpperCase() ?? "",
    rowCount: result.affectedRows || result.rows.length,
    rows: result.rows,
    fields: result.fields.map((field) => ({ name: field.name, dataTypeID: field.dataTypeID })),
    rowAsArray: true,
  };
}

export function createNeonEmulator() {
  const client = new PGlite();

  /** Answers one request body the way Neon does: one result, or `results` for a transaction. */
  async function handle(body: Body): Promise<{ status: number; json: unknown }> {
    try {
      if ("queries" in body) {
        const results: unknown[] = [];
        await client.transaction(async (tx) => {
          for (const query of body.queries) results.push(await run(tx, query));
        });
        return { status: 200, json: { results } };
      }
      return { status: 200, json: await run(client, body) };
    } catch (error) {
      const failure = error as { message?: string; code?: string; detail?: string; constraint?: string };
      return { status: 400, json: { message: failure.message ?? String(error), code: failure.code, detail: failure.detail, constraint: failure.constraint } };
    }
  }

  /** A `fetch` for the Neon driver that goes straight to this database, for tests. */
  const fetchFunction = async (_address: unknown, init?: { body?: unknown }) => {
    const { status, json } = await handle(JSON.parse(String(init?.body)));
    return new Response(JSON.stringify(json), { status, headers: { "content-type": "application/json" } });
  };

  return { client, handle, fetchFunction };
}
