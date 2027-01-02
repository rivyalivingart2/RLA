/*
 * A reference photo is made smaller in the browser before it is sent, because
 * hosts refuse a request much above 4 MB. The server trusts none of it: it
 * checks and shrinks every photo again.
 */

export const photoTypes = ["image/jpeg", "image/png", "image/webp"];
/** What the photos of one form may weigh together. */
export const photosTogether = 4 * 1024 * 1024;

/** Makes a photo at most 1,800 px a side, as a JPG. It stays as it is when that would not make it smaller, or when the browser cannot read it. */
export async function shrinkPhoto(file: File): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    return blob && blob.size < file.size ? blob : file;
  } catch {
    return file;
  }
}
