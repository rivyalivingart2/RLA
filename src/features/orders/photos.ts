import { preparePhoto, type PreparedImage } from "@/features/media/images";
import { orderLimits } from "./schema";

/** `name` is the photo it is about. */
export type PhotoProblem = { kind: "tooManyPhotos" } | { kind: "photoSize" | "photoType"; name: string };

/**
 * The reference photos of a form (`photos`), checked by their contents, made
 * smaller and saved anew, or what is wrong with them. The same for the order
 * form of the website and for an order added by hand.
 */
export async function readPhotos(formData: FormData): Promise<{ ok: true; photos: PreparedImage[] } | { ok: false; problem: PhotoProblem }> {
  const files = formData.getAll("photos").filter((value): value is File => value instanceof File && value.size > 0);
  if (files.length > orderLimits.photos) return { ok: false, problem: { kind: "tooManyPhotos" } };
  const photos: PreparedImage[] = [];
  for (const file of files) {
    if (file.size > orderLimits.photoBytes) return { ok: false, problem: { kind: "photoSize", name: file.name } };
    const photo = await preparePhoto(new Uint8Array(await file.arrayBuffer()));
    if (!photo) return { ok: false, problem: { kind: "photoType", name: file.name } };
    photos.push(photo);
  }
  return { ok: true, photos };
}

/** What the photos take up together, for `customerPhotosFit`. */
export const photoBytes = (photos: PreparedImage[]): number => photos.reduce((sum, photo) => sum + photo.data.length, 0);
