import { eq, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { storedFiles } from "@/db/schema";

/**
 * Private file storage: customers' reference photos and Studio uploads.
 *
 * Files are kept in this site's own database (the `stored_files` table), so
 * they do not depend on the host and are never reachable from `public/`.
 * This folder is the only place allowed to know where files are kept; a
 * host's own storage could be added here later without touching callers.
 */
export type PrivateFile = { key: string; contentType: string; data: Buffer };

/** All private files together may not pass this, to stay inside the free database plan. */
export const privateStorageCapBytes = 300 * 1024 * 1024;

/** The statement that stores one file. Run it in the same batch as the record that points at it. */
export function storeFile(db: Db, file: PrivateFile) {
  return db.insert(storedFiles).values({ key: file.key, contentType: file.contentType, bytes: file.data.length, data: file.data });
}

export async function storedBytes(db: Db): Promise<number> {
  const [row] = await db.select({ total: sql<string>`coalesce(sum(${storedFiles.bytes}), 0)` }).from(storedFiles);
  return Number(row?.total ?? 0);
}

export async function readFile(db: Db, key: string): Promise<PrivateFile | undefined> {
  const [row] = await db.select().from(storedFiles).where(eq(storedFiles.key, key)).limit(1);
  if (!row) return undefined;
  return { key: row.key, contentType: row.contentType, data: row.data };
}
