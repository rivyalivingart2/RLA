import { and, count, eq, inArray, lt, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { storedFileChunks, storedFiles } from "@/db/schema";

/**
 * Private file storage: customers' reference photos and Studio uploads.
 *
 * Files are kept in this site's own database (the `stored_files` table), so
 * they do not depend on the host and are never reachable from `public/`.
 * This folder is the only place allowed to know where files are kept; a
 * host's own storage could be added here later without touching callers.
 *
 * A small file is one value. A large one is kept in parts of equal size (the
 * last may be shorter), because hosts refuse large requests and the database
 * sends and answers better in small pieces.
 */
export type PrivateFile = { key: string; contentType: string; data: Buffer };

/** What is known of a file without reading it. `chunkBytes` is the size of its parts, when it is kept in parts and the first has arrived. */
export type FileInfo = { contentType: string; bytes: number; chunks: number; chunkBytes?: number };

const MB = 1024 * 1024;

/** All files together may not pass this, to stay inside the free database plan. Customers' photos are taken up to here. */
export const privateStorageCapBytes = 300 * MB;
/** Uploads to the library stop when all files together have reached this, so that the last 50 MB stay free for customers' photos. */
export const libraryStorageCapBytes = 250 * MB;

/** How many parts of one file are read at the same time. */
const readTogether = 4;

/* -------------------------------------------------------------------------- */
/* Writing. Most of these are statements, to be run in one batch with the       */
/* record that points at the file.                                             */
/* -------------------------------------------------------------------------- */

/** The statement that stores one file. Run it in the same batch as the record that points at it. */
export function storeFile(db: Db, file: PrivateFile) {
  return db.insert(storedFiles).values({ key: file.key, contentType: file.contentType, bytes: file.data.length, data: file.data });
}

/**
 * Makes room for a file that will arrive in parts: an empty file that already
 * counts with its full size. Refused when all files together would pass
 * `capBytes` (`full`), or when `most` files wait under `folder` already
 * (`many`). Two people asking at the same moment are answered one after the
 * other, so together they cannot pass the limit.
 */
export async function openFile(
  db: Db,
  file: { key: string; contentType: string; bytes: number; chunks: number },
  { folder, most, capBytes }: { folder: string; most: number; capBytes: number },
): Promise<"ok" | "full" | "many"> {
  const inFolder = sql`starts_with(${storedFiles.key}, ${folder})`;
  const [, made, [waiting]] = await db.batch([
    db.execute(sql`select pg_advisory_xact_lock(hashtext('stored_files'))`),
    db.execute(sql`
      insert into ${storedFiles} ("key", "content_type", "bytes", "data", "chunks")
      select ${file.key}, ${file.contentType}, ${file.bytes}::integer, ''::bytea, ${file.chunks}::integer
      where (select coalesce(sum(${storedFiles.bytes}), 0) from ${storedFiles}) + ${file.bytes}::integer <= ${capBytes}::bigint
        and (select count(*) from ${storedFiles} where ${inFolder}) < ${most}::integer
      returning "key"`),
    db.select({ total: count() }).from(storedFiles).where(inFolder),
  ]);
  if (made.rows.length > 0) return "ok";
  return waiting.total >= most ? "many" : "full";
}

/**
 * Stores one part of a file made by `openFile`. Sending the same part again
 * replaces it. False when there is no such file, or it has no such part: the
 * check and the write are one statement, and it waits for anyone who holds
 * the file (`holdFile`), so a part can never end up in a finished file.
 */
export async function storeChunk(db: Db, key: string, position: number, data: Buffer): Promise<boolean> {
  const stored = await db.execute(sql`
    insert into ${storedFileChunks} ("file_key", "position", "data")
    select ${storedFiles.key}, ${position}::integer, ${data}::bytea from ${storedFiles}
    where ${storedFiles.key} = ${key} and ${storedFiles.chunks} > ${position}::integer
    for key share
    on conflict ("file_key", "position") do update set "data" = excluded."data"
    returning "position"`);
  return stored.rows.length > 0;
}

/**
 * The statement that holds a file until the end of the batch, and stops the
 * whole batch (a division by zero) when the file is no longer there. Put it
 * first, so that of two people finishing the same file only one can.
 */
export function holdFile(db: Db, key: string) {
  return db.execute(sql`select 1 / count(*) as held from (select 1 from ${storedFiles} where ${storedFiles.key} = ${key} for update) as file`);
}

/** The statement that stops the batch in the same way unless the file still begins with these bytes. For a file kept in parts. */
export function holdBeginning(db: Db, key: string, beginning: Buffer) {
  return db.execute(sql`
    select 1 / count(*) as held from ${storedFileChunks}
    where ${storedFileChunks.fileKey} = ${key} and ${storedFileChunks.position} = 0 and substring(${storedFileChunks.data} from 1 for ${beginning.length}::integer) = ${beginning}::bytea`);
}

/** True for the error of a batch that `holdFile` or `holdBeginning` stopped. */
export function wasStopped(error: unknown): boolean {
  const source: unknown = error instanceof Error && error.cause ? error.cause : error;
  return typeof source === "object" && source !== null && "code" in source && source.code === "22012";
}

/**
 * The statements that write over one stretch of a file kept in parts, from
 * `start` up to, not including, `end`: first `data`, then zeros. The file
 * keeps its size. There is one statement for each part the stretch lies in.
 */
export function overwriteRange(db: Db, key: string, chunkBytes: number, { start, end, data }: { start: number; end: number; data: Buffer }) {
  const first = Math.floor(start / chunkBytes);
  return Array.from({ length: Math.ceil(end / chunkBytes) - first }, (_, index) => {
    const position = first + index;
    const from = Math.max(start, position * chunkBytes);
    const length = Math.min(end, (position + 1) * chunkBytes) - from;
    const piece = data.subarray(from - start, from - start + length);
    return db
      .update(storedFileChunks)
      .set({ data: sql`overlay(${storedFileChunks.data} placing ${piece}::bytea || decode(repeat('00', ${length - piece.length}::integer), 'hex') from ${from - position * chunkBytes + 1}::integer for ${length}::integer)` })
      .where(and(eq(storedFileChunks.fileKey, key), eq(storedFileChunks.position, position)));
  });
}

/** The statement that gives a file its lasting name and type. Its parts follow. */
export function renameFile(db: Db, key: string, next: { key: string; contentType: string }) {
  return db.update(storedFiles).set(next).where(eq(storedFiles.key, key));
}

/** The statement that removes files and their parts. A name that is not there is passed over. */
export function deleteFiles(db: Db, keys: string[]) {
  return db.delete(storedFiles).where(inArray(storedFiles.key, keys)).returning({ key: storedFiles.key });
}

/** The statement that removes every file under a folder, such as `media/<id>/`, or only those made before a certain moment. */
export function deleteFolder(db: Db, folder: string, madeBefore?: Date) {
  return db.delete(storedFiles).where(and(sql`starts_with(${storedFiles.key}, ${folder})`, madeBefore && lt(storedFiles.createdAt, madeBefore)));
}

/* -------------------------------------------------------------------------- */
/* Reading                                                                     */
/* -------------------------------------------------------------------------- */

export async function storedBytes(db: Db): Promise<number> {
  const [row] = await db.select({ total: sql<string>`coalesce(sum(${storedFiles.bytes}), 0)` }).from(storedFiles);
  return Number(row?.total ?? 0);
}

/** Whether there is room for a customer's photos of this size. */
export const customerPhotosFit = async (db: Db, bytes: number): Promise<boolean> => (await storedBytes(db)) + bytes <= privateStorageCapBytes;

/** A file's type and size, or nothing when there is no such file. The file itself is not read. */
export async function fileInfo(db: Db, key: string): Promise<FileInfo | undefined> {
  const [row] = await db
    .select({ contentType: storedFiles.contentType, bytes: storedFiles.bytes, chunks: storedFiles.chunks, chunkBytes: sql<number | null>`octet_length(${storedFileChunks.data})` })
    .from(storedFiles)
    .leftJoin(storedFileChunks, and(eq(storedFileChunks.fileKey, storedFiles.key), eq(storedFileChunks.position, 0)))
    .where(eq(storedFiles.key, key))
    .limit(1);
  if (!row) return undefined;
  return { contentType: row.contentType, bytes: row.bytes, chunks: row.chunks, ...(row.chunks > 0 && row.chunkBytes ? { chunkBytes: row.chunkBytes } : {}) };
}

/** The sizes of the parts that have arrived, by their position. */
export async function storedParts(db: Db, key: string): Promise<Map<number, number>> {
  const rows = await db.select({ position: storedFileChunks.position, bytes: sql<number>`octet_length(${storedFileChunks.data})` }).from(storedFileChunks).where(eq(storedFileChunks.fileKey, key));
  return new Map(rows.map((row) => [row.position, row.bytes]));
}

/**
 * The bytes of a file from `start` up to, not including, `end`, as
 * `Buffer.subarray` counts them. Only the parts that hold them are read, each
 * with a query of its own. Nothing when the file, or a part of it, is not
 * there. `info` is the answer of `fileInfo`, for a caller that has it.
 */
export async function readFileRange(db: Db, key: string, start: number, end: number, info?: FileInfo): Promise<Buffer | undefined> {
  const file = info ?? (await fileInfo(db, key));
  if (!file) return undefined;
  const from = Math.min(Math.max(Math.trunc(start), 0), file.bytes);
  const to = Math.min(Math.max(Math.trunc(end), from), file.bytes);
  if (from === to) return Buffer.alloc(0);

  if (file.chunks === 0) {
    const [row] = await db
      .select({ data: sql<Buffer>`substring(${storedFiles.data} from ${from + 1}::integer for ${to - from}::integer)`.mapWith(storedFiles.data) })
      .from(storedFiles)
      .where(eq(storedFiles.key, key))
      .limit(1);
    return row?.data;
  }

  const size = file.chunkBytes;
  if (!size) return undefined;
  const positions = Array.from({ length: Math.floor((to - 1) / size) - Math.floor(from / size) + 1 }, (_, index) => Math.floor(from / size) + index);
  const pieces: Buffer[] = [];
  for (let next = 0; next < positions.length; next += readTogether) {
    const read = await Promise.all(
      positions.slice(next, next + readTogether).map(async (position) => {
        const first = Math.max(from - position * size, 0);
        const last = Math.min(to - position * size, size);
        const whole = first === 0 && last === size;
        const [row] = await db
          .select({ data: whole ? storedFileChunks.data : sql<Buffer>`substring(${storedFileChunks.data} from ${first + 1}::integer for ${last - first}::integer)`.mapWith(storedFileChunks.data) })
          .from(storedFileChunks)
          .where(and(eq(storedFileChunks.fileKey, key), eq(storedFileChunks.position, position)))
          .limit(1);
        return row?.data.length === last - first ? row.data : undefined;
      }),
    );
    for (const piece of read) {
      if (!piece) return undefined;
      pieces.push(piece);
    }
  }
  return pieces.length === 1 ? pieces[0] : Buffer.concat(pieces);
}

/** A whole file. Nothing when it is not there, or when some of its parts have not arrived. */
export async function readFile(db: Db, key: string): Promise<PrivateFile | undefined> {
  const [row] = await db.select().from(storedFiles).where(eq(storedFiles.key, key)).limit(1);
  if (!row) return undefined;
  if (row.chunks === 0) return { key: row.key, contentType: row.contentType, data: row.data };
  const data = await readFileRange(db, key, 0, row.bytes);
  return data && { key: row.key, contentType: row.contentType, data };
}
