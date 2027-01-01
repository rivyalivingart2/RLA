/**
 * Tells what a video is by its first bytes, whatever its name or the browser
 * says, and finds the notes a phone leaves in one. The film itself is never
 * opened or changed.
 */
export type VideoType = { contentType: "video/mp4" | "video/webm"; ending: "mp4" | "webm" };

/** How many bytes from the start of a file are enough to tell. */
export const videoBeginning = 4096;

/** The main brands of MP4 files that browsers play. QuickTime films, sound files and HEIC or AVIF pictures use others. */
const mp4Brands = new Set(["isom", "iso2", "iso3", "iso4", "iso5", "iso6", "iso7", "iso8", "iso9", "mp41", "mp42", "mp71", "avc1", "M4V ", "M4VH", "M4VP", "MSNV", "XAVC", "dash"]);

/** An MP4 starts with a box named "ftyp" that holds its main brand. */
const isMp4 = (bytes: Buffer) => bytes.length >= 16 && bytes.readUInt32BE(0) >= 16 && bytes.toString("latin1", 4, 8) === "ftyp" && mp4Brands.has(bytes.toString("latin1", 8, 12));

/** A number of a WebM header: the zeros at the front of its first byte say how many bytes it takes. */
function webmNumber(bytes: Buffer, at: number, keepMark: boolean): { value: number; next: number } | undefined {
  const first = bytes[at];
  if (!first) return undefined;
  const length = Math.clz32(first) - 23;
  if (at + length > bytes.length) return undefined;
  let value = keepMark ? first : first & (0xff >> length);
  for (let index = 1; index < length; index += 1) value = value * 256 + bytes[at + index];
  return { value, next: at + length };
}

/** A WebM starts with a header (EBML) in which the entry "DocType" says webm. Other Matroska files have the same header with another word. */
function isWebm(bytes: Buffer): boolean {
  const header = webmNumber(bytes, 0, true);
  if (header?.value !== 0x1a45dfa3) return false;
  const size = webmNumber(bytes, header.next, false);
  if (!size) return false;
  const end = Math.min(size.next + size.value, bytes.length);
  for (let at = size.next; at < end; ) {
    const name = webmNumber(bytes, at, true);
    const length = name && webmNumber(bytes, name.next, false);
    if (!name || !length) return false;
    const next = length.next + length.value;
    // A text may be filled up with zeros at its end.
    if (name.value === 0x4282) return next <= end && bytes.toString("latin1", length.next, next).replace(/\0+$/, "") === "webm";
    at = next;
  }
  return false;
}

/** What kind of video the file is, or nothing when it is not one that the library takes. */
export function videoType(beginning: Buffer): VideoType | undefined {
  if (isMp4(beginning)) return { contentType: "video/mp4", ending: "mp4" };
  if (isWebm(beginning)) return { contentType: "video/webm", ending: "webm" };
  return undefined;
}

/* -------------------------------------------------------------------------- */
/* What a phone notes in a film, such as where it was taken.                   */
/* -------------------------------------------------------------------------- */

/** One box of an MP4: its name, where it starts, where what it holds starts, and where it ends. */
type Box = { name: string; start: number; body: number; end: number };

/** The boxes that hold notes about a film (its place, its maker, its phone). A player needs none of them. */
const notes = new Set(["udta", "meta", "uuid"]);
/** More boxes than any film has beside each other, so that a file made to be slow is not followed for ever. */
const mostBoxes = 100;

/** The box that starts at `at`, inside something that ends at `limit`. `head` holds its first 16 bytes. Nothing when there is no box to follow. */
function boxAt(head: Buffer, at: number, limit: number): Box | undefined {
  const long = head.length >= 8 && head.readUInt32BE(0) === 1;
  if (head.length < (long ? 16 : 8)) return undefined;
  // A length of 1 says that the real one follows the name, and 0 that the box goes on to the end.
  const length = long ? Number(head.readBigUInt64BE(8)) : head.readUInt32BE(0) || limit - at;
  const body = at + (long ? 16 : 8);
  return at + length < body ? undefined : { name: head.toString("latin1", 4, 8), start: at, body, end: Math.min(at + length, limit) };
}

/** The boxes of a film's index (`moov`) that hold notes: its own, and those of each of its tracks. */
function notesIn(index: Buffer, start: number, ofTrack = false): Box[] {
  const found: Box[] = [];
  for (let at = start, looked = 0; at < index.length && looked < mostBoxes; looked += 1) {
    const box = boxAt(index.subarray(at, at + 16), at, index.length);
    if (!box) break;
    if (notes.has(box.name)) found.push(box);
    if (box.name === "trak" && !ofTrack) found.push(...notesIn(index.subarray(0, box.end), box.body, true));
    at = box.end;
  }
  return found;
}

/**
 * What to write over an MP4 so that the notes in it are gone: each box of
 * notes becomes an empty one of the same size, named "free", which players
 * pass over. Nothing in the film moves. `read` gives the bytes from a point up
 * to, not including, another.
 */
export async function withoutNotes(read: (start: number, end: number) => Promise<Buffer | undefined>, bytes: number): Promise<{ start: number; end: number; data: Buffer }[]> {
  const found: Box[] = [];
  for (let at = 0, looked = 0; at < bytes && looked < mostBoxes; looked += 1) {
    const box = boxAt((await read(at, at + 16)) ?? Buffer.alloc(0), at, bytes);
    // After the first "moof" a film goes on in many small pieces, and its index lies before them.
    if (!box || box.name === "moof") break;
    if (notes.has(box.name)) found.push(box);
    if (box.name === "moov") {
      const index = (await read(box.start, box.end)) ?? Buffer.alloc(0);
      found.push(...notesIn(index, box.body - box.start).map((inside) => ({ ...inside, start: box.start + inside.start, body: box.start + inside.body, end: box.start + inside.end })));
    }
    at = box.end;
  }
  // First the name, then everything the box holds. Its length is left as it is, on either side of the name.
  return found.flatMap(({ start, body, end }) => [
    { start: start + 4, end: start + 8, data: Buffer.from("free") },
    ...(end > body ? [{ start: body, end, data: Buffer.alloc(0) }] : []),
  ]);
}
