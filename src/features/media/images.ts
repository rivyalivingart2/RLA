import sharp from "sharp";
import { uploadLimits, type UploadProblem } from "./rules";

export type PreparedImage = { data: Buffer; contentType: "image/webp"; width: number; height: number };

const accepted = new Set(["jpeg", "png", "webp"]);
const quality = 82;
/** The longest side the WebP format allows. */
const webpSide = 16_383;

/**
 * Makes an uploaded picture safe to keep: checks it really is a JPG, PNG or
 * WebP (by its contents, not its name), turns it the right way up, shrinks
 * it to at most `longestSide` pixels and saves it as WebP. Re-saving also
 * drops what a phone hides inside a photo, such as where it was taken.
 * Returns null when the file is not one of those pictures.
 */
export async function preparePhoto(input: Uint8Array, longestSide = 1800): Promise<PreparedImage | null> {
  try {
    const image = sharp(input, { limitInputPixels: uploadLimits.pixels });
    const { format } = await image.metadata();
    if (!format || !accepted.has(format)) return null;
    const { data, info } = await image
      .rotate()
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
  let size: { width: number; height: number };
  try {
    // Only the beginning of the file is read here, so the pixel limit can be checked first and named.
    const { format, autoOrient } = await sharp(input, { limitInputPixels: false }).metadata();
    if (!accepted.has(format)) return refuse("notPicture");
    size = autoOrient;
  } catch {
    return refuse("notPicture");
  }
  if (size.width * size.height > uploadLimits.pixels) return refuse("tooManyPixels");
  if (Math.min(size.width, size.height) < minSide) return refuse("tooSmall");
  const widths = copyWidths(size.width);
  const largest = Math.max(...widths);
  if ((size.height * largest) / size.width > webpSide) return refuse("tooNarrow");

  try {
    // "error" and not stricter: photos from some phones have small faults that do not show, and may be added.
    const { data, info } = await sharp(input, { limitInputPixels: uploadLimits.pixels, failOn: "error" }).autoOrient().resize({ width: largest }).raw().toBuffer({ resolveWithObject: true });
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
