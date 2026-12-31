import "server-only";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { pointAtLocalDatabase } from "./local";
import * as schema from "./schema";

let cached: ReturnType<typeof create> | undefined;

function create() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not set. Copy .env.example to .env.local and fill it in.");
  }
  pointAtLocalDatabase(url);
  return drizzle(neon(url), { schema });
}

/** Database connection, created on first use so the site can build without a database. */
export function getDb() {
  cached ??= create();
  return cached;
}

/** The type of the site's database connection, for code that is handed one. */
export type Db = ReturnType<typeof getDb>;
