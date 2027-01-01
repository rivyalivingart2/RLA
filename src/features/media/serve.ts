import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { media } from "@/db/schema";
import { isUuid } from "@/features/products/doc";
import { fileInfo, readFile, readFileRange, type FileInfo } from "@/lib/storage";
import { uploadLimits } from "./rules";
import { mediaFolder } from "./studio";

/** An item's files never change, so a browser may keep them for a year, and a host's shared cache for a month. */
const keepPublic = "public, max-age=31536000, s-maxage=2592000, immutable";
/** For a part of a video: a shared cache could mistake the part for the whole file, so only the visitor's own browser keeps it. */
const keepPrivate = "private, max-age=31536000, immutable";

const gone = () => new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });

/** The names an upload's files have: `960.webp`, `video.mp4`. */
const fileName = /^(?:\d{1,5}\.webp|video\.(?:mp4|webm))$/;

/** The one part of a file a Range header asks for, `end` included. `none` when there is no range to follow, `impossible` when it starts after the file's end. */
function askedRange(header: string | null, bytes: number): { start: number; end: number } | "none" | "impossible" {
  const [, from, to] = /^bytes=(\d*)-(\d*)$/.exec(header?.trim() ?? "") ?? [];
  if (!from && !to) return "none";
  if (!from) return Number(to) === 0 ? "impossible" : { start: Math.max(bytes - Number(to), 0), end: bytes - 1 };
  if (to && Number(to) < Number(from)) return "none";
  if (Number(from) >= bytes) return "impossible";
  return { start: Number(from), end: to ? Math.min(Number(to), bytes - 1) : bytes - 1 };
}

/** A whole file, read and sent piece by piece, so that it is never in memory as a whole. Reading stops when the visitor leaves. */
function streamed(db: Db, key: string, info: FileInfo): ReadableStream<Uint8Array> {
  let sent = 0;
  return new ReadableStream({
    async pull(controller) {
      const piece = await readFileRange(db, key, sent, sent + (info.chunkBytes ?? uploadLimits.chunkBytes), info);
      if (!piece) return controller.error(new Error("A part of the file is not there"));
      sent += piece.length;
      if (piece.length > 0) controller.enqueue(new Uint8Array(piece));
      if (sent >= info.bytes) controller.close();
    },
  });
}

/**
 * Answers a request for a file of the library: /uploads/<media id>/<file>.
 * Only a file that a library item names, and that lies in that item's own
 * folder, is ever sent. Customers' photos have no library item, so no address
 * leads to them.
 */
export async function serveUpload(db: Db, request: Request, { id, file }: { id: string; file: string }): Promise<Response> {
  if (!isUuid(id) || !fileName.test(file)) return gone();
  const [item] = await db.select({ storageKey: media.storageKey, variants: media.variants }).from(media).where(eq(media.id, id)).limit(1);
  const key = `${mediaFolder(id)}${file}`;
  if (!item || ![item.storageKey, ...item.variants.map((copy) => copy.storageKey)].includes(key)) return gone();

  const etag = `"${id}/${file}"`;
  const headers = { ETag: etag, "Cache-Control": keepPublic, "X-Content-Type-Options": "nosniff", "Content-Disposition": "inline" };
  // The browser has this very file already.
  if (request.headers.get("if-none-match")?.includes(etag)) return new Response(null, { status: 304, headers });

  const video = file.startsWith("video.");
  if (!video && request.method !== "HEAD") {
    const picture = await readFile(db, key);
    if (!picture) return gone();
    return new Response(new Uint8Array(picture.data), { headers: { ...headers, "Content-Type": picture.contentType, "Content-Length": String(picture.data.length) } });
  }

  const info = await fileInfo(db, key);
  if (!info) return gone();
  // Next.js 16.5 takes Content-Length off what a route handler answers. A browser learns a video's size from Content-Range.
  const whole = { ...headers, "Content-Type": info.contentType, "Content-Length": String(info.bytes), ...(video ? { "Accept-Ranges": "bytes" } : {}) };
  if (request.method === "HEAD") return new Response(null, { headers: whole });

  // A browser that kept part of another version of the file is given the whole.
  const keptOther = request.headers.has("if-range") && request.headers.get("if-range") !== etag;
  const range = keptOther ? "none" : askedRange(request.headers.get("range"), info.bytes);
  if (range === "impossible") return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${info.bytes}`, "Accept-Ranges": "bytes", "Cache-Control": "no-store" } });
  if (range === "none") return new Response(streamed(db, key, info), { headers: whole });

  // At most one part's worth in each answer. A browser asks for the rest by itself.
  const end = Math.min(range.end, range.start + uploadLimits.chunkBytes - 1);
  const data = await readFileRange(db, key, range.start, end + 1, info);
  if (!data) return gone();
  return new Response(new Uint8Array(data), {
    status: 206,
    headers: { ...whole, "Cache-Control": keepPrivate, "Content-Length": String(data.length), "Content-Range": `bytes ${range.start}-${end}/${info.bytes}` },
  });
}
