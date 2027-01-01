import type { Locale } from "@/i18n/config";
import { defaultLocale } from "@/i18n/config";
import { pick } from "@/i18n/localized";
import type { DocPicture } from "../content/types";
import type { DrawnPicture } from "../media/address";
import type { TestimonialDoc } from "./doc";

/**
 * A testimonial as the website draws it, in one language. Where it comes from
 * and the customer's permission are for staff only, so they are not in it.
 */
export type Testimonial = {
  id: string;
  /** Plain text; an empty line separates paragraphs. */
  quote: string;
  /** The language the quote is in: English where it is not translated. For the `lang` of its element. */
  quoteLang: Locale;
  name: string;
  /** Such as the city or the occasion. Left out when there is none. */
  detail?: string;
  /** 1 to 5. Left out when the customer gave none. */
  rating?: number;
  /** The customer's photo, with its description. Left out when there is none. It is a portrait, so it has no mark "Photo of a real finished piece". */
  photo?: DrawnPicture & { alt: string };
};

/**
 * A testimonial made from its document: for the website from what is
 * published, for the preview in Studio from the draft. `photo` is what the
 * library says of its photo; a design visualization is never drawn.
 */
export function testimonialFromDoc(id: string, doc: Pick<TestimonialDoc, "quote" | "authorName" | "authorDetail" | "rating">, photo: DocPicture | undefined, locale: Locale): Testimonial {
  const detail = pick(doc.authorDetail, locale);
  const drawn = photo && !photo.visualization ? photo : undefined;
  return {
    id,
    quote: pick(doc.quote, locale),
    quoteLang: doc.quote[locale]?.trim() ? locale : defaultLocale,
    name: doc.authorName,
    ...(detail ? { detail } : {}),
    ...(doc.rating ? { rating: doc.rating } : {}),
    ...(drawn ? { photo: { ...pictureOf(drawn), alt: pick(drawn.alt, locale) } } : {}),
  };
}

const pictureOf = ({ src, srcSet, width, height, focalX, focalY }: DocPicture): DrawnPicture => ({ src, ...(srcSet ? { srcSet } : {}), ...(width && height ? { width, height } : {}), focalX, focalY });
