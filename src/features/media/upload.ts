import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import type { Db } from "@/db/client";
import { media, type LocalizedText } from "@/db/schema";
import { isUuid } from "@/features/products/doc";
import type { Staff } from "@/features/staff/store";
import {
  deleteFiles,
  deleteFolder,
  fileInfo,
  holdBeginning,
  holdFile,
  libraryStorageCapBytes,
  openFile,
  overwriteRange,
  readFileRange,
  renameFile,
  storeChunk,
  storeFile,
  storedBytes,
  storedParts,
  wasStopped,
} from "@/lib/storage";
import { prepareCopies, type PreparedImage } from "./images";
import { chunkLength, chunksOf, fileProblem, uploadLimits, type MediaKind, type UploadProblem } from "./rules";
import { correctAdded, getMedia, mediaFolder, type MediaItem } from "./studio";
import { videoBeginning, videoType, withoutNotes } from "./video";

/**
 * An upload to the library, in three steps: start it, send its parts, finish
 * it. Until it is finished the file waits under the name of the person who
 * sends it, so nobody else can add to it, finish it or take it back. The
 * id of the upload becomes the id of the library item, so an upload that is
 * finished twice is still one item.
 */
const allWaiting = "uploads/pending/";
const waitingFolder = (staff: Staff) => `${allWaiting}${staff.id}/`;
const waitingKey = (staff: Staff, uploadId: string) => `${waitingFolder(staff)}${uploadId}`;
/** What a waiting file is kept as: the kind it was announced as. Its real type is not known before its bytes are read. */
const waitingType = (kind: MediaKind) => `${kind}/*`;

type Refused = { ok: false; problem: UploadProblem };
const refuse = (problem: UploadProblem): Refused => ({ ok: false, problem });

/**
 * Starts an upload. `chunks` parts of `chunkBytes` are to follow (the last may
 * be shorter). The size announced counts as used room from now on. Uploads
 * that were left unfinished for a day are removed first, whoever began them:
 * they are shown nowhere, and that person may never come back.
 */
export async function startUpload(
  db: Db,
  staff: Staff,
  file: { kind: MediaKind; name: string; type: string; size: number },
  now = new Date(),
): Promise<{ ok: true; uploadId: string; chunkBytes: number; chunks: number } | Refused> {
  const problem = fileProblem(file);
  if (problem) return refuse(problem);
  await deleteFolder(db, allWaiting, new Date(now.getTime() - uploadLimits.waitingHours * 60 * 60 * 1000));
  const uploadId = randomUUID();
  const chunks = chunksOf(file.size);
  const opened = await openFile(db, { key: waitingKey(staff, uploadId), contentType: waitingType(file.kind), bytes: file.size, chunks }, { folder: waitingFolder(staff), most: uploadLimits.waiting, capBytes: libraryStorageCapBytes });
  return opened === "ok" ? { ok: true, uploadId, chunkBytes: uploadLimits.chunkBytes, chunks } : refuse(opened);
}

/**
 * Keeps one part of this person's upload. Sending a part again replaces it.
 * `unknown`: there is no such upload, it has no such part, or it is finished.
 * `size`: the part is not as long as it has to be.
 */
export async function addPart(db: Db, staff: Staff, uploadId: string, position: number, data: Buffer): Promise<"ok" | "unknown" | "size"> {
  if (!isUuid(uploadId)) return "unknown";
  const key = waitingKey(staff, uploadId);
  const info = await fileInfo(db, key);
  if (!info || !Number.isInteger(position) || position < 0 || position >= info.chunks) return "unknown";
  if (data.length !== chunkLength(info.bytes, position)) return "size";
  return (await storeChunk(db, key, position, data)) ? "ok" : "unknown";
}

/** What the person says about the file when adding it to the library. */
export type UploadDetails = {
  uploadId: string;
  alt: LocalizedText;
  caption: LocalizedText | null;
  visualization: boolean;
  /** A video's size in pixels as the browser measured it, and a still taken from it. */
  width?: number;
  height?: number;
  poster?: Uint8Array;
};
/** `missing` names the parts that have not arrived, so that only those are sent again. */
export type FinishResult =
  | { ok: true; item: MediaItem; /** True when it had been added before. */ again: boolean; /** True when what was said of it then has been put right now. */ corrected?: true }
  | (Refused & { missing?: number[] });

/** Whether an upload of this person is in the library already. */
async function isAdded(db: Db, staff: Staff, uploadId: string): Promise<boolean> {
  const rows = await db.select({ id: media.id }).from(media).where(and(eq(media.id, uploadId), eq(media.createdBy, staff.id))).limit(1);
  return rows.length > 0;
}

/**
 * The item an upload became, for its own sender: when the answer got lost on
 * the way they try again, perhaps after changing what they had written. What
 * they say now is what counts.
 */
async function finishedBefore(db: Db, staff: Staff, details: UploadDetails): Promise<FinishResult> {
  if (!(await isAdded(db, staff, details.uploadId))) return refuse("unknown");
  const corrected = await correctAdded(db, staff, details.uploadId, details);
  const item = await getMedia(db, staff, details.uploadId);
  return item ? { ok: true, item, again: true, ...(corrected ? { corrected } : {}) } : refuse("unknown");
}

/** A side in pixels as the browser measured it, kept within reason: it is only a hint. */
const side = (measured: number | undefined) => (measured && Number.isFinite(measured) ? Math.min(Math.max(Math.round(measured), 16), 8192) : null);

/**
 * Adds a file whose parts have all arrived to the library. Its type is decided
 * by its bytes. A picture is saved as WebP copies and the original is dropped;
 * a video is kept as it came, without the notes a phone leaves in an MP4, such
 * as where it was taken. Everything is written in one transaction that
 * first takes hold of the waiting file, so of two at the same moment one adds
 * it and the other is given the same item.
 */
export async function finishUpload(db: Db, staff: Staff, details: UploadDetails): Promise<FinishResult> {
  const { uploadId: id, alt, caption, visualization } = details;
  if (!isUuid(id)) return refuse("unknown");
  const key = waitingKey(staff, id);
  const info = await fileInfo(db, key);
  if (!info) return finishedBefore(db, staff, details);

  const parts = await storedParts(db, key);
  const missing = Array.from({ length: info.chunks }, (_, position) => position).filter((position) => parts.get(position) !== chunkLength(info.bytes, position));
  if (missing.length > 0) return { ...refuse("missing"), missing };

  const about = { id, alt, caption, visualization, createdBy: staff.id };
  const copyKey = (copy: PreparedImage) => `${mediaFolder(id)}${copy.width}.webp`;
  const keep = (copies: PreparedImage[]) => copies.map((copy) => storeFile(db, { key: copyKey(copy), contentType: copy.contentType, data: copy.data }));
  const variantsOf = (copies: PreparedImage[]) => copies.map((copy) => ({ width: copy.width, storageKey: copyKey(copy) }));
  const sizeOf = (copies: PreparedImage[]) => copies.reduce((sum, copy) => sum + copy.data.length, 0);

  /** A file that can never be added is removed at once: it would only take up room. */
  const reject = async (problem: UploadProblem) => {
    await deleteFiles(db, [key]);
    return refuse(problem);
  };

  let statements: BatchItem<"pg">[];
  let added: number;
  if (info.contentType === waitingType("image")) {
    if (info.bytes > uploadLimits.imageBytes) return reject("pictureTooBig");
    const original = await readFileRange(db, key, 0, info.bytes, info);
    if (!original) return finishedBefore(db, staff, details);
    const prepared = await prepareCopies(original);
    if (!prepared.ok) return reject(prepared.problem);
    const { copies } = prepared;
    const largest = copies[copies.length - 1];
    added = sizeOf(copies) - info.bytes;
    statements = [
      ...keep(copies),
      db.insert(media).values({ ...about, kind: "image", storageKey: copyKey(largest), variants: variantsOf(copies), contentType: largest.contentType, width: largest.width, height: largest.height, bytes: sizeOf(copies) }),
      deleteFiles(db, [key]),
    ];
  } else {
    if (info.bytes > uploadLimits.videoBytes) return reject("videoTooBig");
    const beginning = await readFileRange(db, key, 0, videoBeginning, info);
    if (!beginning) return finishedBefore(db, staff, details);
    const type = videoType(beginning);
    if (!type) return reject("notVideo");
    // The still is a help, not a must: one that cannot be used is left out.
    const still = details.poster ? await prepareCopies(details.poster, 1) : undefined;
    const copies = still?.ok ? still.copies : [];
    const storageKey = `${mediaFolder(id)}video.${type.ending}`;
    added = sizeOf(copies);
    const notes = type.ending === "mp4" ? await withoutNotes((start, end) => readFileRange(db, key, start, end, info), info.bytes) : [];
    statements = [
      holdBeginning(db, key, beginning),
      ...notes.flatMap((stretch) => overwriteRange(db, key, info.chunkBytes ?? uploadLimits.chunkBytes, stretch)),
      renameFile(db, key, { key: storageKey, contentType: type.contentType }),
      ...keep(copies),
      db.insert(media).values({ ...about, kind: "video", storageKey, variants: variantsOf(copies), contentType: type.contentType, width: side(details.width), height: side(details.height), bytes: info.bytes }),
    ];
  }
  // Most pictures free room here, because their copies are smaller than the file that waits. That is never refused.
  if (added > 0 && (await storedBytes(db)) + added > libraryStorageCapBytes) return refuse("full");

  try {
    await db.batch([holdFile(db, key), ...statements]);
  } catch (error) {
    if (wasStopped(error)) return finishedBefore(db, staff, details);
    throw error;
  }
  const item = await getMedia(db, staff, id);
  return item ? { ok: true, item, again: false } : refuse("unknown");
}

/** Takes back an upload that is not finished. `finished` when it is in the library already, where the owner can delete it. */
export async function cancelUpload(db: Db, staff: Staff, uploadId: string): Promise<"cancelled" | "finished"> {
  if (!isUuid(uploadId)) return "cancelled";
  await deleteFiles(db, [waitingKey(staff, uploadId)]);
  return (await isAdded(db, staff, uploadId)) ? "finished" : "cancelled";
}
