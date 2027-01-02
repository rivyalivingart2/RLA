/**
 * The rules for uploads to the photo and video library (section 8 of the
 * plan), with the sentences shown when a file breaks one. Nothing here needs
 * the server, so the upload area in the browser uses the same limits. The
 * server checks everything again, and decides a file's type by its bytes.
 */
import { z } from "zod";
import { localizedSchema, textSchema } from "@/features/products/doc";
import { storableText } from "@/lib/text";

const MB = 1024 * 1024;

/** Change a limit here and nowhere else. */
export const uploadLimits = {
  imageBytes: 20 * MB,
  videoBytes: 40 * MB,
  /** The shortest side a picture may have, in pixels. */
  minSide: 320,
  /** The most pixels a picture may have. A larger one could use up the server's memory. */
  pixels: 60_000_000,
  /** The widths a picture is saved at. It is never made wider than it was. */
  widths: [640, 960, 1600],
  /** A file is sent and kept in parts of this size, because hosts refuse requests above about 4 MB. */
  chunkBytes: 2 * MB,
  /** The still the browser takes from a video, for the library and the page. */
  stillBytes: 2 * MB,
  /** Files one person may have waiting: sent, but not yet added to the library. */
  waiting: 10,
  /** A waiting file older than this is removed when anyone starts an upload. A login ends long before, so nobody is still sending it. */
  waitingHours: 24,
  altMin: 2,
  altMax: 300,
  caption: 300,
} as const;

export type MediaKind = "image" | "video";

const inMB = (bytes: number) => `${Math.round(bytes / MB)} MB`;
const onlyPictures = "Only JPG, PNG and WebP pictures can be added. A photo in another format, such as HEIC from an iPhone, has to be saved as a JPG first.";
const onlyVideos = "Only MP4 and WebM videos can be added. A film in another format, such as MOV, has to be saved as an MP4 first.";

/** Why a file was refused, in words for the person who chose it. */
export const uploadProblems = {
  type: "Only pictures (JPG, PNG or WebP) and videos (MP4 or WebM) can be added.",
  notPicture: onlyPictures,
  notVideo: onlyVideos,
  empty: "This file is empty. Choose another one.",
  pictureTooBig: `This picture is too big. A picture may be up to ${inMB(uploadLimits.imageBytes)}.`,
  videoTooBig: `This video is too big. A video may be up to ${inMB(uploadLimits.videoBytes)}.`,
  tooSmall: `This picture is too small. Each side must be at least ${uploadLimits.minSide} pixels.`,
  tooManyPixels: `This picture has more than ${uploadLimits.pixels / 1_000_000} million pixels, which is more than the website can open. Save a smaller copy and add that.`,
  tooNarrow: "This picture is too tall and narrow for the website. Cut it into a less narrow shape and add that.",
  damaged: "This picture cannot be opened. The file may be damaged. Save it again or choose another one.",
  // The number is `libraryStorageCapBytes` in src/lib/storage, which the browser cannot read.
  full: "There is no room left for it. Nothing more can be added here once all files together, customers' photos included, take up 250 MB: the rest is kept for the photos customers send. Once the owner has deleted uploads that are not used, try again.",
  many: `${uploadLimits.waiting} of your files are waiting already. Add them to the library or remove them first: here, or on the page Photos and videos.`,
  missing: "Some of this file did not arrive. Try again.",
  unknown: "This upload is no longer there. Choose the file again.",
} as const;
export type UploadProblem = keyof typeof uploadProblems;

const typesOf: Record<MediaKind, readonly string[]> = {
  image: ["image/jpeg", "image/png", "image/webp"],
  video: ["video/mp4", "video/webm", "video/x-m4v"],
};
const endingsOf: Record<MediaKind, RegExp> = { image: /\.(jpe?g|png|webp)$/i, video: /\.(mp4|m4v|webm)$/i };

/** For the `accept` of a file field. */
export const acceptedFiles: Record<MediaKind, string> = { image: typesOf.image.join(","), video: typesOf.video.join(",") };

/**
 * Whether a chosen file says it is a picture or a video the library takes.
 * Only a first guess, from what the browser says of it: its type, or else the
 * end of its name.
 */
export function kindOfFile({ name, type }: { name: string; type: string }): MediaKind | undefined {
  const kinds = ["image", "video"] as const;
  return kinds.find((kind) => typesOf[kind].includes(type.toLowerCase())) ?? kinds.find((kind) => endingsOf[kind].test(name));
}

/** What is wrong with a chosen file, as far as can be seen before it is sent. Nothing when it may be sent. */
export function fileProblem(file: { kind?: MediaKind; name: string; type: string; size: number }): UploadProblem | undefined {
  const kind = kindOfFile(file);
  if (file.kind && kind !== file.kind) return file.kind === "image" ? "notPicture" : "notVideo";
  if (!kind) return "type";
  if (file.size < 1) return "empty";
  if (kind === "image" && file.size > uploadLimits.imageBytes) return "pictureTooBig";
  if (kind === "video" && file.size > uploadLimits.videoBytes) return "videoTooBig";
  return undefined;
}

/** How many parts a file is sent in, and how long each is: all `chunkBytes` except the last. */
export const chunksOf = (bytes: number): number => Math.ceil(bytes / uploadLimits.chunkBytes);
export const chunkLength = (bytes: number, position: number): number => Math.min(uploadLimits.chunkBytes, bytes - position * uploadLimits.chunkBytes);

/* -------------------------------------------------------------------------- */
/* What the forms send.                                                        */
/* -------------------------------------------------------------------------- */

/** The description of a picture or a video. English is required. */
export const altSchema = localizedSchema(uploadLimits.altMax, "A description").refine((text) => text.en.length >= uploadLimits.altMin, {
  error: "Describe it in English: what does someone who cannot see it need to know?",
});

/** A caption, or null when nothing is written in any language. */
export const captionSchema = localizedSchema(uploadLimits.caption, "A caption")
  .refine((text) => Boolean(text.en) || !(text.hi || text.gu), { error: "Write the caption in English too, or leave it empty in every language." })
  .transform((text) => (text.en ? text : null))
  .nullish()
  .transform((text) => text ?? null);

const chosenKind = z.boolean("Choose what it shows: a design visualization, or a real photograph or film.");

export const startSchema = z.object({ kind: z.enum(["image", "video"]), name: textSchema().max(500), type: z.string().max(200), size: z.number().int().min(0) });
export type StartUpload = z.input<typeof startSchema>;

/** A size the browser measured. Only a hint, so one that makes no sense is left out. */
const measured = z.number().optional().catch(undefined);

export const finishSchema = z.object({
  uploadId: z.uuid(),
  alt: altSchema,
  caption: captionSchema,
  /** True for a design visualization, false for a real photograph or film: of a finished piece, the workshop or a customer. There is no default: the person chooses. */
  visualization: chosenKind,
  /** A video's own size in pixels. */
  width: measured,
  height: measured,
  /** A video's still: a JPG, PNG or WebP picture. */
  poster: z
    .instanceof(Blob)
    .refine((still) => still.size <= uploadLimits.stillBytes, { error: `The still of this video is too big. It may be up to ${inMB(uploadLimits.stillBytes)}.` })
    .nullish(),
});
export type FinishUpload = z.input<typeof finishSchema>;

const percent = z.number("The point to keep in view must be 0 to 100.").min(0, "The point to keep in view must be 0 to 100.").max(100, "The point to keep in view must be 0 to 100.").transform(Math.round);

/** What the page of one library item saves. `visualization` is sent only when the owner changes it. */
export const mediaDetailsSchema = z.object({ id: z.uuid(), alt: altSchema, caption: captionSchema, focalX: percent, focalY: percent, visualization: chosenKind.optional() });
export type MediaDetailsForm = z.input<typeof mediaDetailsSchema>;

/** A text as the library gave it to the page. It is only compared, so nothing about it is tidied or judged. */
const seenText = z.string().max(5000).overwrite(storableText);
const seenTexts = z.object({ en: seenText, hi: seenText.nullish(), gu: seenText.nullish() });
const seenPercent = z.number().int().min(0).max(100);

/**
 * What the page sends: the form, and in `seen` the values it was opened with,
 * which tell whether someone else has changed the item since. `overwrite` is
 * "Save mine anyway": it saves whatever the item says by now.
 */
export const saveMediaSchema = mediaDetailsSchema.extend({
  seen: z.object({ alt: seenTexts, caption: seenTexts.nullish(), focalX: seenPercent, focalY: seenPercent, visualization: z.boolean() }),
  overwrite: z.literal(true).optional(),
});
export type SaveMedia = z.input<typeof saveMediaSchema>;
/** What an item says, as one form showed it. */
export type MediaSeen = z.output<typeof saveMediaSchema>["seen"];

/** Why staff cannot change an item that visitors see, or would see again at one press of the owner. */
export const ownerChangesIt = "This is on the website, or was published there and is hidden now, so only the owner can change it here. In a product's draft you can suggest a new description.";
