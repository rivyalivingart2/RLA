import type { LocalizedText } from "@/db/schema";
import type { Locale } from "@/i18n/config";
import { pick } from "@/i18n/localized";
import { mediaPicture, mediaVideoSrc, type DrawnPicture, type MediaFiles } from "../media/address";

/*
 * Creations as the website draws them. An unpublished one is never among
 * them, also not while the site is private: the customer may not have agreed
 * yet. Studio's preview is the place to look at a draft.
 */

/** A photograph or a film of a creation. */
export type CreationPicture = {
  /** Its id in the library. */
  id: string;
  /** The photograph, or the still of a film, for `SitePicture`. Null only for a film without a still, which is never the first. */
  picture: DrawnPicture | null;
  /** Its own shape in pixels, when it is known. Of an upload and of a file of the site alike. */
  width?: number;
  height?: number;
  /** There for a film: its own address. Load it only when it is asked for (docs/HOSTING.md, "Traffic"). */
  film?: { src: string };
  alt: LocalizedText;
  /** The library's caption, shown under it. */
  caption: LocalizedText | null;
  /** True only in Studio, for one that cannot be published here. */
  visualization: boolean;
};
/** The library items of a creation by their id. One that is not in the list is no longer in the library. */
export type CreationPictures = Record<string, CreationPicture>;

/** The product a creation was made from, while visitors can open it in the shop. */
export type MadeFrom = { /** The product's reference. */ id: string; slug: string; name: LocalizedText };

/** One creation with its story and all its pictures. */
export type Creation = {
  slug: string;
  title: LocalizedText;
  /** Plain text; an empty line separates paragraphs. Left out when none is written. */
  story?: LocalizedText;
  /** In their order, at least one. */
  pictures: CreationPicture[];
  /** The day it was finished (YYYY-MM-DD), when it is known. */
  completedOn?: string;
  /** Left out when there is none, or while that product is hidden. */
  madeFrom?: MadeFrom;
  /** When it was first published (ISO time). Left out only in the preview of one that never was. */
  publishedAt?: string;
};

/** A picture with its texts in one language. An empty caption is "". */
export type ShownPicture = Omit<CreationPicture, "alt" | "caption" | "visualization"> & { alt: string; caption: string };

/** A creation for lists and for the home page, in one language, without its story. */
export type CreationSummary = {
  slug: string;
  title: string;
  /** Its first photograph, or its first film, which has a still. */
  cover: ShownPicture & { picture: DrawnPicture };
  completedOn?: string;
  featured: boolean;
};

/** One creation of a list with its texts in every language: what the server keeps, whatever language is asked for. */
export type ListedCreation = Pick<Creation, "slug" | "title" | "completedOn"> & { cover: CreationPicture & { picture: DrawnPicture }; featured: boolean };

/** A picture's texts in one language, in English where they are not translated. */
export const pictureIn = <Item extends CreationPicture>({ alt, caption, visualization, ...item }: Item, locale: Locale) => {
  void visualization;
  return { ...item, alt: pick(alt, locale), caption: pick(caption, locale) };
};

export const summaryIn = ({ title, cover, ...creation }: ListedCreation, locale: Locale): CreationSummary => ({ ...creation, title: pick(title, locale), cover: pictureIn(cover, locale) });

/** The creations for the section of the home page: those marked Featured first, then the others in the order of the website, `most` at most. */
export const homeCreations = <Item extends Pick<CreationSummary, "featured">>(creations: Item[], most: number): Item[] =>
  [...creations.filter((creation) => creation.featured), ...creations.filter((creation) => !creation.featured)].slice(0, most);

/** What a row of `media` gives a creation, or null when there is nothing to show of it. */
export function creationPicture(
  row: MediaFiles & { kind: string; contentType: string; width: number | null; height: number | null; focalX: number; focalY: number; alt: LocalizedText; caption: LocalizedText | null; visualization: boolean },
): CreationPicture | null {
  const picture = mediaPicture(row);
  const film = mediaVideoSrc(row);
  if (!picture && !film) return null;
  return {
    id: row.id,
    picture,
    ...(row.width && row.height ? { width: row.width, height: row.height } : {}),
    ...(film ? { film: { src: film } } : {}),
    alt: row.alt,
    caption: row.caption,
    visualization: row.visualization,
  };
}
