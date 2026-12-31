import sharp from "sharp";

export type PreparedImage = { data: Buffer; contentType: "image/webp"; width: number; height: number };

const accepted = new Set(["jpeg", "png", "webp"]);

/**
 * Makes an uploaded picture safe to keep: checks it really is a JPG, PNG or
 * WebP (by its contents, not its name), turns it the right way up, shrinks
 * it to at most `longestSide` pixels and saves it as WebP. Re-saving also
 * drops what a phone hides inside a photo, such as where it was taken.
 * Returns null when the file is not one of those pictures.
 */
export async function preparePhoto(input: Uint8Array, longestSide = 1800): Promise<PreparedImage | null> {
  try {
    const image = sharp(input, { limitInputPixels: 60_000_000 });
    const { format } = await image.metadata();
    if (!format || !accepted.has(format)) return null;
    const { data, info } = await image
      .rotate()
      .resize({ width: longestSide, height: longestSide, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer({ resolveWithObject: true });
    return { data, contentType: "image/webp", width: info.width, height: info.height };
  } catch {
    return null;
  }
}
