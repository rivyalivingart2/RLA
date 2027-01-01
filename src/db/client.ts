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
  // Next.js keeps what is fetched during a build in .next/cache and hands it to the next build for 15 minutes, and hosts
  // keep that folder. What was hidden or deleted in between would be back on the website. So no answer is ever kept there.
  return drizzle(neon(url, { fetchOptions: { cache: "no-store" } }), { schema });
}

/** Database connection, created on first use so the site can build without a database. */
export function getDb() {
  cached ??= create();
  return cached;
}

/** The type of the site's database connection, for code that is handed one. */
export type Db = ReturnType<typeof getDb>;
