/**
 * Tells what a video is by its first bytes, whatever its name or the browser
 * says. The video itself is never opened or changed.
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
