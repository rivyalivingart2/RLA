import sharp from "sharp";
import { uploadLimits, type UploadProblem } from "./rules";

export type PreparedImage = { data: Buffer; contentType: "image/webp"; width: number; height: number };

const quality = 82;
/** The longest side the WebP format allows. */
const webpSide = 16_383;

/**
 * Whether a file begins as a JPG, a PNG or a WebP does. Asked before sharp is
 * given the file, because sharp opens far more formats than these, and only to
 * look at an SVG drawing that was made to be slow takes it half a minute.
 */
function beginsAsPicture(file: Uint8Array): boolean {
  const start = Buffer.from(file.subarray(0, 12)).toString("latin1");
  return start.startsWith("\xff\xd8\xff") || start.startsWith("\x89PNG\r\n\x1a\n") || (start.startsWith("RIFF") && start.endsWith("WEBP"));
}

/**
 * How a picture is opened for its pixels. "error" and not stricter: photos
 * from some phones have small faults that do not show, and may be sent. A file
 * that was cut off is still refused.
 */
const opened = { limitInputPixels: uploadLimits.pixels, failOn: "error" } as const;

/**
 * Makes an uploaded picture safe to keep: checks it really is a JPG, PNG or
 * WebP (by its contents, not its name), turns it the right way up, shrinks
 * it to at most `longestSide` pixels and saves it as WebP. Re-saving also
 * drops what a phone hides inside a photo, such as where it was taken.
 * Returns null when the file is not one of those pictures.
 */
export async function preparePhoto(input: Uint8Array, longestSide = 1800): Promise<PreparedImage | null> {
  if (!beginsAsPicture(input)) return null;
  try {
    const { data, info } = await sharp(input, opened)
      .autoOrient()
      .resize({ width: longestSide, height: longestSide, fit: "inside", withoutEnlargement: true })
      .webp({ quality })
      .toBuffer({ resolveWithObject: true });
    return { data, contentType: "image/webp", width: info.width, height: info.height };
  } catch {
    return null;
  }
}

export type PictureProblem = Extract<UploadProblem, "notPicture" | "tooSmall" | "tooManyPixels" | "tooNarrow" | "damaged">;

/** The widths a picture is saved at: those of the library below its own width, and its own when it is no wider than the largest of them. */
export function copyWidths(width: number): number[] {
  const largest = Math.max(...uploadLimits.widths);
  return [...uploadLimits.widths.filter((wanted) => wanted < width), ...(width <= largest ? [width] : [])];
}

/**
 * The copies of a picture for the library, smallest first: each a WebP, the
 * right way up, without what a phone hides inside a photo. The picture is
 * opened once, at the size of the largest copy, and every copy is made from
 * that, because opening a large photograph is the slow part.
 */
export async function prepareCopies(input: Uint8Array, minSide: number = uploadLimits.minSide): Promise<{ ok: true; copies: PreparedImage[] } | { ok: false; problem: PictureProblem }> {
  const refuse = (problem: PictureProblem) => ({ ok: false as const, problem });
  if (!beginsAsPicture(input)) return refuse("notPicture");
  let size: { width: number; height: number };
  try {
    // Only the beginning of the file is read here, so the pixel limit can be checked first and named.
    size = (await sharp(input, { limitInputPixels: false }).metadata()).autoOrient;
  } catch {
    return refuse("notPicture");
  }
  if (size.width * size.height > uploadLimits.pixels) return refuse("tooManyPixels");
  if (Math.min(size.width, size.height) < minSide) return refuse("tooSmall");
  const widths = copyWidths(size.width);
  const largest = Math.max(...widths);
  if ((size.height * largest) / size.width > webpSide) return refuse("tooNarrow");

  try {
    const { data, info } = await sharp(input, opened).autoOrient().resize({ width: largest }).raw().toBuffer({ resolveWithObject: true });
    const raw = { width: info.width, height: info.height, channels: info.channels };
    const copies = await Promise.all(
      widths.map(async (width): Promise<PreparedImage> => {
        const copy = await sharp(data, { raw }).resize({ width }).webp({ quality }).toBuffer({ resolveWithObject: true });
        return { data: copy.data, contentType: "image/webp", width: copy.info.width, height: copy.info.height };
      }),
    );
    return { ok: true, copies };
  } catch {
    return refuse("damaged");
  }
}
