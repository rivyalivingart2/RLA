/*
 * What the browser can say of a chosen file before it is sent: whether the
 * library takes it, how large a picture is, and a still from a video. It only
 * saves the person a wait. The server looks at every file again and decides.
 */
import { MB } from "@/components/studio/format";
import { fileProblem, kindOfFile, uploadLimits, uploadProblems, type MediaKind } from "@/features/media/rules";

/** The size of a file that is too big. Rounded up, so that it never reads like the limit itself. */
const tooBig = (bytes: number) => `${Math.ceil((bytes / MB) * 10) / 10} MB`;

const heic = "This is an iPhone HEIC picture. Save it as JPG and choose it again.";
const onlyHere = "Only pictures can be added to a product. Videos can be kept in Photos and videos, but no page of the website shows them yet.";

type Chosen = { name: string; type: string; size: number };

/** Why a file cannot be added, going by its name, its kind and its size. Nothing when it may be sent. With `only`, no videos. */
export function refusalByName(file: Chosen, only?: "image"): string | undefined {
  if (/^image\/hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name)) return heic;
  const film = /^video\//i.test(file.type) || /\.(mov|avi|mkv|3gp|mpe?g|wmv)$/i.test(file.name);
  if (only && (film || kindOfFile(file) === "video")) return onlyHere;
  const problem = fileProblem(file);
  if (problem === "type" && film) return uploadProblems.notVideo;
  if (problem === "type") return only ? "This file cannot be added. Use a JPG, PNG or WebP picture." : "This file cannot be added. Use a JPG, PNG or WebP picture, or an MP4 or WebM video.";
  if (problem === "pictureTooBig") return `This picture is ${tooBig(file.size)}. The most is ${uploadLimits.imageBytes / MB} MB.`;
  if (problem === "videoTooBig") return `This video is ${tooBig(file.size)}. The most is ${uploadLimits.videoBytes / MB} MB.`;
  return problem && uploadProblems[problem];
}

/** How many bytes from the start of a file `refusalByBytes` needs. */
export const beginning = 12;

/** Why a file cannot be added, going by how it starts: a name can say JPG while an iPhone's HEIC is inside. */
export function refusalByBytes(bytes: Uint8Array, kind: MediaKind): string | undefined {
  const word = (from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));
  const starts = (...first: number[]) => first.every((byte, place) => bytes[place] === byte);
  const box = word(4, 8) === "ftyp" ? word(8, 12) : undefined;
  if (box && /^(hei[cfmsx]|hev[cmsx]|mif1|msf1)$/.test(box)) return heic;
  const picture = starts(0xff, 0xd8, 0xff) || starts(0x89, 0x50, 0x4e, 0x47) || (word(0, 4) === "RIFF" && word(8, 12) === "WEBP");
  // QuickTime films (MOV) and AVIF pictures start like an MP4, but with a name of their own.
  const film = (box !== undefined && !/^(qt {2}|avi[fs])$/.test(box)) || starts(0x1a, 0x45, 0xdf, 0xa3);
  if (kind === "image") return picture ? undefined : uploadProblems.notPicture;
  return film ? undefined : uploadProblems.notVideo;
}

/** Why a picture of this size in pixels cannot be added. */
export function refusalBySides(width: number, height: number): string | undefined {
  if (Math.min(width, height) < uploadLimits.minSide) return `This picture is ${width} × ${height} pixels. Each side must be at least ${uploadLimits.minSide}.`;
  return width * height > uploadLimits.pixels ? uploadProblems.tooManyPixels : undefined;
}

/** What was seen of a file. Empty when this browser cannot open it. */
export type Seen = {
  width?: number;
  height?: number;
  /** An address in this browser to show the picture, or the video's still, from. */
  preview?: string;
  /** A still taken from a video. */
  still?: Blob;
};

/** Opens a picture or a video to see its size and what it looks like. Never fails: a file the browser cannot open is for the server to judge. */
export const lookAt = (file: File, kind: MediaKind): Promise<Seen> => (kind === "image" ? lookAtPicture(file) : lookAtVideo(file));

/** Waits for something to happen to a picture or a film. Gives up when it cannot be opened, or takes too long. */
function happens(element: HTMLElement, event: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("It takes too long.")), 10_000);
    const end = (answer: () => void) => () => {
      clearTimeout(timer);
      answer();
    };
    element.addEventListener(event, end(resolve), { once: true });
    element.addEventListener("error", end(() => reject(new Error("It cannot be opened."))), { once: true });
  });
}

async function lookAtPicture(file: File): Promise<Seen> {
  const preview = URL.createObjectURL(file);
  const picture = new Image();
  try {
    const loaded = happens(picture, "load");
    picture.src = preview;
    await loaded;
    return { width: picture.naturalWidth, height: picture.naturalHeight, preview };
  } catch {
    URL.revokeObjectURL(preview);
    return {};
  }
}

async function lookAtVideo(file: File): Promise<Seen> {
  const address = URL.createObjectURL(file);
  const film = document.createElement("video");
  // A phone opens a film without a press only when it is silent and stays in the page.
  film.muted = true;
  film.playsInline = true;
  film.preload = "auto";
  let seen: Seen = {};
  try {
    const opened = happens(film, "loadedmetadata");
    film.src = address;
    await opened;
    if (film.videoWidth && film.videoHeight) {
      seen = { width: film.videoWidth, height: film.videoHeight };
      // Not the very first moment: many films start with a black one.
      const found = happens(film, "seeked");
      film.currentTime = Number.isFinite(film.duration) ? Math.min(1, film.duration / 4) : 0.1;
      await found;
      const still = await draw(film);
      if (still) seen = { ...seen, still, preview: URL.createObjectURL(still) };
    }
  } catch {
    // This browser cannot play the film, so it goes without a still.
  }
  film.removeAttribute("src");
  film.load();
  URL.revokeObjectURL(address);
  return seen;
}

/** The moment a film stands at, as a picture no larger than the library keeps. */
async function draw(film: HTMLVideoElement): Promise<Blob | undefined> {
  const most = uploadLimits.widths[uploadLimits.widths.length - 1];
  const scale = Math.min(1, most / Math.max(film.videoWidth, film.videoHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(film.videoWidth * scale));
  canvas.height = Math.max(1, Math.round(film.videoHeight * scale));
  canvas.getContext("2d")?.drawImage(film, 0, 0, canvas.width, canvas.height);
  for (const quality of [0.85, 0.6]) {
    const still = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    if (still && still.size <= uploadLimits.stillBytes) return still;
  }
  return undefined;
}
