/**
 * The sections of the home page: what each is called in Studio, which words
 * and pictures it has, and whether it can be hidden or moved. The
 * `home_sections` table holds only what the owner changed: a section with no
 * row, or a word that was never saved, reads as in the site's own texts
 * (src/i18n/dictionaries).
 *
 * Nothing here needs the server, so the editor in the browser uses the same
 * limits and checks as the server does.
 */
import { z } from "zod";
import type { LocalizedText } from "@/db/schema";
import type { DocPicture, DocPictures } from "@/features/content/types";
import type { Locale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { pick } from "@/i18n/localized";
import { localizedSchema, sameText } from "../products/doc";

/** In the order they stand in until the owner moves them (docs/PLAN.md, section 5). */
export const homeSectionKeys = ["hero", "creations", "collections", "arrivals", "each", "steps", "custom", "testimonials", "instagram", "journal"] as const;
export type HomeSectionKey = (typeof homeSectionKeys)[number];

/** What a section's row holds, as its draft and as what is published. A text that is not in it reads as in the site's own. A picture that is null is chosen by the site. */
export type HomeSectionDoc = { texts: Record<string, LocalizedText>; pictures: Record<string, string | null> };

export type HomeTextField = {
  /** The name of the text in the document. */
  key: string;
  label: string;
  hint?: string;
  max: number;
  /** A text of several lines rather than one. */
  long?: boolean;
  /** An optional text may be left empty, and the page then leaves it out. */
  required: boolean;
  /** True when {count} in the text becomes a number on the page. */
  counts?: boolean;
  /** The site's own words, shown while nothing is saved. */
  own: (t: Dictionary) => string;
};

export type HomePictureField = { key: string; label: string; hint: string };

/** Holds functions, which a page cannot hand from the server to the browser: both sides look the section up here by its key. */
export type HomeSectionDef = {
  key: HomeSectionKey;
  /** What Studio calls it. */
  name: string;
  /** What it shows, in a sentence for the owner. */
  about: string;
  texts: readonly HomeTextField[];
  pictures: readonly HomePictureField[];
  canHide: boolean;
  canMove: boolean;
  /** False for a section that is planned but not built: it is in no list and on no page yet. */
  ready: boolean;
};

const heading = { max: 80, required: true } as const;
const golden = { label: "Golden words", hint: "The words in gold after the heading. Leave this empty for none.", max: 60, required: false } as const;
const paragraph = { label: "Text", max: 300, long: true, required: false } as const;
const button = { max: 40, required: true } as const;

/** Every section, by its key. */
export const homeSectionDefs: Record<HomeSectionKey, HomeSectionDef> = {
  hero: {
    key: "hero",
    name: "Opening",
    about: "The large picture at the top of the page, with the first words a visitor reads. It is always first.",
    texts: [
      { key: "eyebrow", label: "Small line above the heading", max: 80, required: false, own: (t) => t.site.slogan },
      { key: "heading", label: "Heading", ...heading, own: (t) => t.home.heroLead },
      { key: "accent", ...golden, own: (t) => t.home.heroAccent },
      { key: "body", ...paragraph, own: (t) => t.home.heroBody },
      { key: "shopButton", label: "First button (opens the shop)", ...button, own: (t) => t.home.heroShop },
      { key: "talkButton", label: "Second button (opens the contact page)", ...button, own: (t) => t.home.heroTalk },
    ],
    pictures: [
      { key: "wide", label: "Wide picture", hint: "For computers and tablets. Without one, the site takes the first product that has a picture in a room." },
      { key: "tall", label: "Tall picture", hint: "For phones. Without one, the site takes the main picture of that product." },
    ],
    canHide: false,
    canMove: false,
    ready: true,
  },
  creations: {
    key: "creations",
    name: "New creations",
    about: "Finished pieces with their photographs, the newest first. A creation marked Featured comes before the others. It shows by itself once a creation is published.",
    texts: [
      { key: "heading", label: "Heading", ...heading, own: (t) => t.home.creationsLead },
      { key: "accent", ...golden, own: (t) => t.home.creationsAccent },
      { key: "body", ...paragraph, own: (t) => t.home.creationsBody },
      { key: "button", label: "Button (opens the creations)", ...button, own: (t) => t.home.creationsAction },
    ],
    pictures: [],
    canHide: true,
    canMove: true,
    ready: true,
  },
  collections: {
    key: "collections",
    name: "Collections",
    about: "The three collections, each with a picture and its categories. What is said about a collection is written under Products, Categories.",
    texts: [
      { key: "heading", label: "Heading", ...heading, own: (t) => t.home.collectionsTitle },
      { key: "button", label: "Button (opens the collection)", ...button, own: (t) => t.home.seeCollection },
    ],
    pictures: [],
    canHide: true,
    canMove: true,
    ready: true,
  },
  arrivals: {
    key: "arrivals",
    name: "New arrivals",
    about: "The products published in the last 120 days, newest first, 8 at most. It shows by itself once there are 2 of them.",
    texts: [
      { key: "heading", label: "Heading", ...heading, own: (t) => t.home.arrivalsLead },
      { key: "accent", ...golden, own: (t) => t.home.arrivalsAccent },
      { key: "body", ...paragraph, own: (t) => t.home.arrivalsBody },
      { key: "button", label: "Button (opens the shop)", ...button, own: (t) => t.home.heroShop },
    ],
    pictures: [],
    canHide: true,
    canMove: true,
    ready: true,
  },
  each: {
    key: "each",
    name: "One from each category",
    about: "A row with one piece from every category. A product marked Featured comes first for its category. Its heading is the same as that of New creations, so while creations are on the page it has another one there, unless you write your own.",
    texts: [
      { key: "heading", label: "Heading", ...heading, own: (t) => t.home.eachLead },
      { key: "accent", ...golden, own: (t) => t.home.eachAccent },
      { key: "body", ...paragraph, hint: "{count} becomes the number of categories.", counts: true, own: (t) => t.home.eachBody },
      { key: "button", label: "Button (opens the shop)", ...button, hint: "{count} becomes the number of designs.", counts: true, own: (t) => t.home.eachAll },
    ],
    pictures: [],
    canHide: true,
    canMove: true,
    ready: true,
  },
  steps: {
    key: "steps",
    name: "How ordering works",
    about: "The three steps of an order.",
    texts: [
      { key: "heading", label: "Heading", ...heading, own: (t) => t.home.stepsLead },
      { key: "accent", ...golden, own: (t) => t.home.stepsAccent },
      { key: "body", ...paragraph, own: (t) => t.home.stepsBody },
      { key: "step1Title", label: "Step 1, title", ...heading, own: (t) => t.home.step1Title },
      { key: "step1Text", ...paragraph, label: "Step 1, text", required: true, own: (t) => t.home.step1Text },
      { key: "step2Title", label: "Step 2, title", ...heading, own: (t) => t.home.step2Title },
      { key: "step2Text", ...paragraph, label: "Step 2, text", required: true, own: (t) => t.home.step2Text },
      { key: "step3Title", label: "Step 3, title", ...heading, own: (t) => t.home.step3Title },
      { key: "step3Text", ...paragraph, label: "Step 3, text", required: true, own: (t) => t.home.step3Text },
    ],
    pictures: [],
    canHide: true,
    canMove: true,
    ready: true,
  },
  custom: {
    key: "custom",
    name: "Custom order call",
    about: "The invitation to order something of one's own, over a wide picture.",
    texts: [
      { key: "heading", label: "Heading", ...heading, own: (t) => t.home.customLead },
      { key: "accent", ...golden, own: (t) => t.home.customAccent },
      { key: "body", ...paragraph, own: (t) => t.home.customBody },
      { key: "button", label: "Button (opens the custom order form)", ...button, own: (t) => t.home.customAction },
    ],
    pictures: [{ key: "picture", label: "Picture", hint: "Without one, the site takes a piece of flower preservation that is not shown elsewhere on the page." }],
    canHide: true,
    canMove: true,
    ready: true,
  },
  testimonials: {
    key: "testimonials",
    name: "Testimonials",
    about: "What customers said, in their own words. It shows by itself once a testimonial is published.",
    texts: [
      { key: "heading", label: "Heading", ...heading, own: (t) => t.home.testimonialsLead },
      { key: "accent", ...golden, own: (t) => t.home.testimonialsAccent },
      { key: "body", ...paragraph, own: (t) => t.home.testimonialsBody },
      { key: "button", label: "Button (opens the testimonials)", ...button, own: (t) => t.home.testimonialsAction },
    ],
    pictures: [],
    canHide: true,
    canMove: true,
    ready: true,
  },
  instagram: {
    key: "instagram",
    name: "Instagram",
    about: "The posts and reels you added under Instagram. Each loads from Instagram only after the visitor asks for it. It shows by itself once there is a post to show.",
    texts: [
      { key: "heading", label: "Heading", ...heading, own: (t) => t.home.instagramLead },
      { key: "accent", ...golden, own: (t) => t.home.instagramAccent },
      { key: "body", ...paragraph, own: (t) => t.home.instagramBody },
      { key: "button", label: "Button (opens your Instagram page)", ...button, own: (t) => t.home.instagramAction },
    ],
    pictures: [],
    canHide: true,
    canMove: true,
    ready: true,
  },
  journal: {
    key: "journal",
    name: "From the journal",
    about: "The three latest published articles. It shows by itself once one is published.",
    texts: [
      { key: "heading", label: "Heading", ...heading, own: (t) => t.home.journalLead },
      { key: "accent", ...golden, own: (t) => t.home.journalAccent },
      { key: "body", ...paragraph, own: (t) => t.home.journalBody },
      { key: "button", label: "Button (opens the journal)", ...button, own: (t) => t.home.journalAction },
    ],
    pictures: [],
    canHide: true,
    canMove: true,
    ready: true,
  },
};

export const isHomeSectionKey = (value: string): value is HomeSectionKey => (homeSectionKeys as readonly string[]).includes(value);

/* -------------------------------------------------------------------------- */
/* The document of a section.                                                  */
/* -------------------------------------------------------------------------- */

/** The site's own words for a text, in every language. */
export const ownText = (field: HomeTextField): LocalizedText => ({ en: field.own(getDictionary("en")), hi: field.own(getDictionary("hi")), gu: field.own(getDictionary("gu")) });

/** What may be saved for a section: its own texts and pictures, within the limits. Anything else is left out. */
export function homeSectionSchema(key: HomeSectionKey) {
  const { texts, pictures } = homeSectionDefs[key];
  return z
    .object({
      texts: z.object(Object.fromEntries(texts.map((field) => [field.key, localizedSchema(field.max, field.label).optional()]))),
      pictures: z.object(Object.fromEntries(pictures.map((field) => [field.key, z.uuid("A picture is not from the library. Choose it again.").nullish()]))),
    })
    .transform(
      (doc): HomeSectionDoc => ({
        texts: Object.fromEntries(texts.flatMap((field) => (doc.texts[field.key] ? [[field.key, doc.texts[field.key]!]] : []))),
        pictures: Object.fromEntries(pictures.map((field) => [field.key, doc.pictures[field.key] ?? null])),
      }),
    );
}

/** What a section's row holds, read back. An empty row reads as nothing changed, and so does one that cannot be read any more. */
export const savedSectionDoc = (key: HomeSectionKey, content: unknown): HomeSectionDoc => homeSectionSchema(key).safeParse(content).data ?? { texts: {}, pictures: {} };

/**
 * A section's document with every text in it, for the editor: one that was
 * never saved is filled with the site's own English. Its Hindi and Gujarati
 * are not filled in, because they belong to the English words (`wordsIn`).
 */
export function fullSectionDoc(key: HomeSectionKey, saved: HomeSectionDoc): HomeSectionDoc {
  const { texts, pictures } = homeSectionDefs[key];
  return {
    texts: Object.fromEntries(texts.map((field) => [field.key, saved.texts[field.key] ?? { en: ownText(field).en }])),
    pictures: Object.fromEntries(pictures.map((field) => [field.key, saved.pictures[field.key] ?? null])),
  };
}

/** A section's document as its row keeps it: only what differs from the site's own words, so a section that was never changed follows them. */
export function onlyChangedWords(key: HomeSectionKey, doc: HomeSectionDoc): HomeSectionDoc {
  const changed = homeSectionDefs[key].texts.filter((field) => doc.texts[field.key] && !sameText(doc.texts[field.key], { en: ownText(field).en }));
  return { ...doc, texts: Object.fromEntries(changed.map((field) => [field.key, doc.texts[field.key]])) };
}

/** Everything that stops a section from being published, in plain English. Whether its pictures are in the library is checked against the database. */
export function sectionProblems(key: HomeSectionKey, doc: HomeSectionDoc): string[] {
  return homeSectionDefs[key].texts.flatMap((field) => {
    const text = doc.texts[field.key];
    if (!text) return [];
    if (!text.en) {
      if (field.required) return [`Write the English text of "${field.label}".`];
      return text.hi || text.gu ? [`"${field.label}" is translated but has no English text. Write it in English too, or empty it in every language.`] : [];
    }
    const other = field.counts ? [text.en, text.hi, text.gu].flatMap((words) => words?.match(/\{\w*\}/g) ?? []).find((token) => token !== "{count}") : undefined;
    return other ? [`"${field.label}" has ${other} in it. Only {count} becomes a number.`] : [];
  });
}

/** The parts that differ between two versions of a section, as plain labels. Empty when nothing differs. */
export function changedSectionParts(key: HomeSectionKey, before: HomeSectionDoc, after: HomeSectionDoc): string[] {
  const { texts, pictures } = homeSectionDefs[key];
  const [was, is] = [fullSectionDoc(key, before), fullSectionDoc(key, after)];
  const translation = (doc: HomeSectionDoc, field: HomeTextField) => ({ ...doc.texts[field.key], en: "" });
  return [
    ...texts.filter((field) => was.texts[field.key].en !== is.texts[field.key].en).map((field) => field.label),
    ...pictures.filter((field) => was.pictures[field.key] !== is.pictures[field.key]).map((field) => field.label),
    ...(texts.some((field) => !sameText(translation(was, field), translation(is, field))) ? ["Translations"] : []),
  ];
}

/* -------------------------------------------------------------------------- */
/* Order, and what the page draws.                                             */
/* -------------------------------------------------------------------------- */

/** What the table says of a section's place. */
export type HomeSectionPlace = { key: string; visible: boolean; sortOrder: number };

/** The number a section has in `sort_order` until the owner moves it. */
export const firstPlaceOf = (key: HomeSectionKey) => homeSectionKeys.indexOf(key) * 10;

/**
 * Every section in the order of the page, and whether it is shown. A section
 * without a row stands at its first place and is shown. The opening is always
 * first and always shown, whatever the table says. A row that belongs to no
 * section is left out.
 */
export function arrangedSections(rows: HomeSectionPlace[]): { key: HomeSectionKey; visible: boolean }[] {
  const rowOf = new Map(rows.map((row) => [row.key, row]));
  const placeOf = (key: HomeSectionKey) => (homeSectionDefs[key].canMove ? (rowOf.get(key)?.sortOrder ?? firstPlaceOf(key)) : -1);
  return [...homeSectionKeys]
    .sort((a, b) => placeOf(a) - placeOf(b) || firstPlaceOf(a) - firstPlaceOf(b))
    .map((key) => ({ key, visible: !homeSectionDefs[key].canHide || (rowOf.get(key)?.visible ?? true) }));
}

/**
 * The words of a text in one language. What was saved wins. Where it has no
 * translation, the site's own is used as long as the English is still the
 * site's own; once the owner wrote other English, that is shown rather than
 * an old translation that says something else.
 */
export function wordsIn(saved: LocalizedText | undefined, own: LocalizedText, locale: Locale): string {
  if (!saved || (!saved[locale] && saved.en === own.en)) return pick(own, locale);
  return pick(saved, locale);
}

/** A section ready to be drawn in one language. A text that is "" is left out of the page. A picture that is null is chosen by the page. */
export type HomeSection = { key: HomeSectionKey; texts: Record<string, string>; pictures: Record<string, HomePicture | null> };
/** A picture of a section, with its description in the language of the page. */
export type HomePicture = Omit<DocPicture, "alt" | "caption"> & { alt: string };

/** A section as the page draws it, made from its document: for the website from what is published, for the preview from the draft. */
export function sectionFromDoc(key: HomeSectionKey, doc: HomeSectionDoc, library: DocPictures, locale: Locale): HomeSection {
  const { texts, pictures } = homeSectionDefs[key];
  const drawn = (id: string | null | undefined): HomePicture | null => {
    const found = id ? library[id] : undefined;
    if (!found) return null;
    const { alt, src, srcSet, width, height, focalX, focalY, visualization } = found;
    return { src, ...(srcSet ? { srcSet, width, height } : {}), focalX, focalY, visualization, alt: pick(alt, locale) };
  };
  return {
    key,
    texts: Object.fromEntries(texts.map((field) => [field.key, wordsIn(doc.texts[field.key], ownText(field), locale)])),
    pictures: Object.fromEntries(pictures.map((field) => [field.key, drawn(doc.pictures[field.key])])),
  };
}

/**
 * The words of "One from each category". Its heading is the slogan, which
 * belongs to the finished pieces: `slogan` are the words of their section, when
 * it is on the page. Two sections never say the same, so this one then has
 * another heading. Words the owner wrote stay.
 */
export function eachTexts(texts: HomeSection["texts"], slogan: HomeSection["texts"] | undefined, t: Dictionary): HomeSection["texts"] {
  if (!slogan || texts.heading !== slogan.heading || texts.accent !== slogan.accent) return texts;
  return { ...texts, heading: t.home.eachOtherLead, accent: t.home.eachOtherAccent };
}
