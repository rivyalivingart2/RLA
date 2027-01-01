import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { media } from "@/db/schema";
import { isUuid } from "@/features/products/doc";
import { fileInfo, readFile, readFileRange, type FileInfo } from "@/lib/storage";
import { uploadLimits } from "./rules";
import { mediaFolder } from "./studio";

/**
 * An item's files never change, so a browser may keep them for a year. A
 * host's shared cache may keep them for a week only, because it goes on giving
 * out a picture that was deleted. The question before deleting says so.
 */
const keepPublic = "public, max-age=31536000, s-maxage=604800, immutable";
/**
 * For a part of a video: a shared cache could mistake the part for the whole
 * file, so only the visitor's own browser keeps it. Playing a film again then
 * costs the website nothing.
 */
const keepPrivate = "private, max-age=31536000, immutable";

/**
 * The most of a video that one answer holds: three parts, 6 MB. The browser
 * asks for the rest by itself. Chrome keeps a film for the next visit only
 * when everything after the first answer fits in the second, so a short film
 * (under 10 MB, as the uploader advises) is read from the database once.
 */
const mostInAnswer = 3 * uploadLimits.chunkBytes;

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

/** A file from `start` up to, not including, `end`, read and sent part by part, so that it is never in memory as a whole. Reading stops when the visitor leaves. */
function streamed(db: Db, key: string, info: FileInfo, start = 0, end = info.bytes): ReadableStream<Uint8Array> {
  const size = info.chunkBytes ?? uploadLimits.chunkBytes;
  let at = start;
  const source: UnderlyingDefaultSource<Uint8Array> = {
    async pull(controller) {
      const piece = await readFileRange(db, key, at, Math.min((Math.floor(at / size) + 1) * size, end), info);
      if (!piece) return controller.error(new Error("A part of the file is not there"));
      at += piece.length;
      if (piece.length > 0) controller.enqueue(new Uint8Array(piece));
      if (at >= end) controller.close();
    },
  };
  // 0: no part is read before the one in front of it is on its way, as the visitor may be gone by then.
  return new ReadableStream(source, { highWaterMark: 0 });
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

  const end = Math.min(range.end + 1, range.start + mostInAnswer);
  return new Response(streamed(db, key, info, range.start, end), {
    status: 206,
    headers: { ...whole, "Cache-Control": keepPrivate, "Content-Length": String(end - range.start), "Content-Range": `bytes ${range.start}-${end - 1}/${info.bytes}` },
  });
}
