/**
 * Where a file of the photo and video library is shown from. A file kept in
 * the site's own files has an address of its own; an upload is served by this
 * site at /uploads/<its id>/..., with one file for each ready-made copy.
 * No server imports, so a page in the browser can use this too.
 */

/** What a `media` row says about where its picture is kept. */
export type MediaFiles = { id: string; url: string | null; storageKey: string | null; variants: { width: number; storageKey: string }[] | null };

/** What drawing a picture needs: see `SitePicture`. The copies and the size in pixels are there for an upload only. */
export type DrawnPicture = { src: string; srcSet?: string; width?: number; height?: number; focalX: number; focalY: number };

const uploads = "/uploads/";
const isVideoFile = (address: string) => /\.(mp4|webm)$/i.test(address);

/** True for the address of a picture among the site's own files, which Next.js makes smaller copies of. An upload brings its own copies. */
export const isSiteFile = (address: string) => address.startsWith("/") && !address.startsWith("//") && !address.startsWith(uploads);

/** The ready-made copies of an upload, smallest first. Empty for a file of the site. */
function copiesOf(row: MediaFiles) {
  if (row.url && !isVideoFile(row.url)) return [];
  return (row.variants ?? []).map(({ width }) => ({ width, src: `${uploads}${row.id}/${width}.webp` })).sort((a, b) => a.width - b.width);
}

/**
 * The address a picture is shown from: its own, or the largest copy of an
 * upload. For a video it is the address of its still. Null when there is no
 * picture to show.
 */
export function mediaSrc(row: MediaFiles): string | null {
  if (row.url && !isVideoFile(row.url)) return row.url;
  return copiesOf(row).at(-1)?.src ?? null;
}

/** The address of the smallest copy, for a list with many small pictures. A file of the site has only one. */
export function mediaThumbSrc(row: MediaFiles): string | null {
  return copiesOf(row)[0]?.src ?? mediaSrc(row);
}

/** Every copy of an upload with its width, for the browser to choose from. Undefined for a file of the site, whose copies Next.js makes. */
export function mediaSrcSet(row: MediaFiles): string | undefined {
  return copiesOf(row).map(({ src, width }) => `${src} ${width}w`).join(", ") || undefined;
}

/** A library picture ready to be drawn, or null when there is no picture to show. */
export function mediaPicture(row: MediaFiles & { width: number | null; height: number | null; focalX: number; focalY: number }): DrawnPicture | null {
  const src = mediaSrc(row);
  const srcSet = mediaSrcSet(row);
  if (!src) return null;
  return { src, ...(srcSet ? { srcSet, ...(row.width && row.height ? { width: row.width, height: row.height } : {}) } : {}), focalX: row.focalX, focalY: row.focalY };
}

/** The address a video is played from. Null for a picture. */
export function mediaVideoSrc(row: { id: string; kind: string; url: string | null; storageKey: string | null; contentType: string }): string | null {
  if (row.kind !== "video") return null;
  if (row.url) return row.url;
  return row.storageKey ? `${uploads}${row.id}/video.${row.contentType === "video/webm" ? "webm" : "mp4"}` : null;
}
