/**
 * What a written text (a journal article, a page) may hold, and how much.
 * The same rules are used by the writing area in the browser, by the server
 * before anything is saved, and by the public page. Nothing here needs the
 * server. The writing area's own schema (src/components/studio/writing/schema.ts)
 * allows exactly the same; tests/unit/rich-doc.test.ts compares the two.
 */
import { z } from "zod";
import type { LocalizedText } from "@/db/schema";
import { defaultLocale, splitLocale, type Locale } from "@/i18n/config";
import { storableText } from "@/lib/text";
import { mediaPicture, type MediaFiles } from "../media/address";
import type { DocPicture, DocPictures, RichDoc, RichHeading, RichInline, RichList, RichMark, RichNode, RichParagraph, RichPicture } from "./types";

/** The limits of one text in one language. Change a limit here and nowhere else. */
export const richDocLimits = {
  /** Paragraphs, headings, points of a list and pictures, counted together. */
  blocks: 300,
  /** Letters, spaces and line breaks of the text and of the captions. */
  characters: 60_000,
  caption: 300,
  link: 2000,
  /** The whole text as it is stored, with its links and its looks. An ordinary one with as many letters as it may have stays far below it. */
  stored: 500_000,
  /** A list may hold a smaller list, which may hold one more. */
  listLevels: 3,
} as const;

/** A text in which nothing is written yet. */
export const emptyDoc: RichDoc = { type: "doc", content: [] };

/* -------------------------------------------------------------------------- */
/* Links                                                                       */
/* -------------------------------------------------------------------------- */

/**
 * The one rule for where a link may lead: a web address, a mail address, a
 * telephone number, or a page of this site. Refused are other kinds of
 * address (`javascript:`, `data:`), addresses that only look like a page of
 * this site (`//elsewhere.com`, `/\elsewhere.com`), a name or password in
 * front of the site's name (`https://rivya.com@elsewhere.com`), and anything
 * with a space or an invisible character inside.
 */
export function isSafeLink(address: string): boolean {
  if (address.length > richDocLimits.link || /[\s\\\p{C}]/u.test(address)) return false;
  if (/^https?:\/\/[^/?#]/i.test(address)) {
    if (!URL.canParse(address)) return false;
    const { username, password } = new URL(address);
    return !username && !password;
  }
  return /^mailto:[^@?]+@[^@?]+/i.test(address) || /^tel:\+?\d[\d().-]*$/i.test(address) || /^\/(?!\/)/.test(address);
}

/** An address of this site (`ownSites`, such as https://rivya.example) as a path without its language. Null for an address elsewhere. */
function ownPath(address: string, ownSites: string[]): string | null {
  const own = ownSites.some((site) => address === site || address.startsWith(`${site}/`));
  if (!own && !address.startsWith("/")) return null;
  const { pathname, search, hash } = own ? new URL(address) : new URL(address, "https://site.invalid");
  return `${splitLocale(pathname).path}${search}${hash}`;
}

const isStudioPath = (path: string | null) => path !== null && /^\/studio(?![\w-])/.test(path);
/** True for an address inside Studio, such as one copied out of the browser while an editor was open. A visitor who follows it is asked to log in. */
export const leadsToStudio = (address: string, ownSites: string[] = []) => isSafeLink(address.trim()) && isStudioPath(ownPath(address.trim(), ownSites));

/**
 * The address a person means by what they typed or pasted, or null when it
 * cannot be a link: "www.example.com" becomes https://www.example.com,
 * "name@example.com" a mail link, "+91 99999 99999" a telephone link. An
 * address of this site (`ownSites`, such as https://rivya.example) becomes a
 * path without its language, so the link keeps the reader's language. One
 * inside Studio is refused: visitors cannot open it.
 */
export function linkFrom(typed: string, ownSites: string[] = []): string | null {
  const text = typed.trim();
  if (isSafeLink(text)) {
    const path = ownPath(text, ownSites);
    if (path === null) return text;
    return isSafeLink(path) && !isStudioPath(path) ? path : null;
  }
  const guess = /^[^\s@/:]+@[^\s@/:]+\.[^\s@/:]+$/.test(text)
    ? `mailto:${text}`
    : /^\+?[\d\s().-]{7,}$/.test(text)
      ? `tel:${text.replace(/[^\d+]/g, "")}`
      : /^[\p{L}\p{M}\p{N}-]+(\.[\p{L}\p{M}\p{N}-]+)+([/?#:]|$)/u.test(text)
        ? `https://${text}`
        : "";
  return isSafeLink(guess) ? linkFrom(guess, ownSites) : null;
}

/* -------------------------------------------------------------------------- */
/* The schema: a strict list. What is not on it is refused, never stored.      */
/* -------------------------------------------------------------------------- */

/** Shown when a text holds something this site has no place for. The writing area cannot make one, so nobody should ever read it. */
const strange = { error: "A part of this text is something the website cannot show. Take back the last change, or write that part again." };
const strict = <Shape extends z.ZodRawShape>(shape: Shape) => z.strictObject(shape, strange);
const named = <Name extends string>(name: Name) => z.literal(name, strange);

/** The order marks are kept in, outermost first. */
const markOrder = ["link", "bold", "italic"] as const;

const marksSchema = z
  .array(
    z.discriminatedUnion(
      "type",
      [
        strict({ type: named("bold") }),
        strict({ type: named("italic") }),
        strict({
          type: named("link"),
          attrs: strict({ href: z.string(strange).refine(isSafeLink, "A link leads to an address the website does not allow. Use one that starts with https://, or a page of this website such as /shop.") }),
        }),
      ],
      strange,
    ),
    strange,
  )
  .refine((marks) => new Set(marks.map((mark) => mark.type)).size === marks.length, strange)
  .transform((marks): RichMark[] => marks.sort((a, b) => markOrder.indexOf(a.type) - markOrder.indexOf(b.type)))
  .optional();

/** Leaves out the empty lists, so the same text is always stored the same way. */
const tidy = <Node extends { content?: unknown[]; marks?: unknown[] }>({ content, marks, ...node }: Node) =>
  ({ ...node, ...(content?.length ? { content } : {}), ...(marks?.length ? { marks } : {}) }) as Node;

/** One line in the form it is stored in: no piece without letters, and neighbours that look alike in one piece. */
function tidyLine(line: RichInline[]): RichInline[] {
  const pieces: RichInline[] = [];
  for (const piece of line.map(tidy)) {
    const before = pieces.at(-1);
    if (piece.type !== "text") pieces.push(piece);
    else if (before?.type === "text" && JSON.stringify(before.marks) === JSON.stringify(piece.marks)) pieces[pieces.length - 1] = { ...before, text: before.text + piece.text };
    else if (piece.text !== "") pieces.push(piece);
  }
  return pieces;
}

const inlineSchema = z
  .array(
    z.discriminatedUnion(
      "type",
      [
        // Nothing may be left of a piece that was all characters the database cannot keep: `tidyLine` takes it out.
        strict({ type: named("text"), text: z.string(strange).min(1, strange).overwrite(storableText), marks: marksSchema }),
        // A break carries the marks of the words around it. They show nothing.
        strict({ type: named("hardBreak"), marks: marksSchema }),
      ],
      strange,
    ),
    strange,
  )
  .transform(tidyLine)
  .optional();

const paragraphSchema = strict({ type: named("paragraph"), content: inlineSchema }).transform(tidy);
const headingSchema = strict({ type: named("heading"), attrs: strict({ level: z.union([z.literal(2), z.literal(3)], strange) }), content: inlineSchema }).transform(tidy);
const quoteSchema = strict({ type: named("blockquote"), content: z.array(paragraphSchema, strange).min(1, strange) });
const pictureSchema = strict({
  type: named("picture"),
  attrs: strict({
    mediaId: z.uuid(strange),
    caption: z.string(strange).overwrite(storableText).max(richDocLimits.caption, `A picture's caption may be up to ${richDocLimits.caption} characters.`).default(""),
  }),
});

/** A list as it may be at one level. The deepest holds paragraphs only, so a text has an end however it is sent. */
const listSchema = (items: z.ZodType<RichNode>) =>
  strict({
    type: z.enum(["bulletList", "orderedList"], strange),
    content: z
      .array(strict({ type: named("listItem"), content: z.array(items, strange).refine((nodes) => nodes[0]?.type === "paragraph", strange) }), strange)
      .min(1, strange),
  });
const listsSchema = Array.from({ length: richDocLimits.listLevels - 1 }).reduce<ReturnType<typeof listSchema>>(
  (smaller) => listSchema(z.union([paragraphSchema, smaller], strange)),
  listSchema(paragraphSchema),
);

/**
 * A text as it may be saved. What passes comes back in the one form it is
 * stored in. Unfinished work passes too: a text with nothing in it, an empty
 * heading. What is missing before publishing is for the article or page to say.
 */
export const richDocSchema = strict({
  type: named("doc"),
  content: z.array(z.discriminatedUnion("type", [headingSchema, paragraphSchema, listsSchema, quoteSchema, pictureSchema], strange), strange),
})
  .transform((doc): RichDoc => doc)
  .superRefine((doc, context) => {
    const message = docProblem(doc);
    if (message) context.addIssue({ code: "custom", message });
  });

/* -------------------------------------------------------------------------- */
/* What the database holds                                                     */
/* -------------------------------------------------------------------------- */

/*
 * The shape of a text and nothing else: no limits, and no judgement of where a
 * link leads, which the page makes itself before it draws one. Of a list of
 * parts those that have the shape are kept.
 */
const sound = <Part>(part: z.ZodType<Part>) => z.array(z.unknown()).catch([]).transform((parts) => parts.flatMap((value) => part.safeParse(value).data ?? []));
const soundMark = z.union([z.object({ type: z.enum(["bold", "italic"]) }), z.object({ type: z.literal("link"), attrs: z.object({ href: z.string() }) })]) as z.ZodType<RichMark>;
const soundLine = sound(z.union([z.object({ type: z.literal("text"), text: z.string().min(1), marks: sound(soundMark) }), z.object({ type: z.literal("hardBreak") })])).transform(tidyLine);
const soundParagraph = z.object({ type: z.literal("paragraph"), content: soundLine }).transform(tidy);
const soundHeading = z.object({ type: z.literal("heading"), attrs: z.object({ level: z.union([z.literal(2), z.literal(3)]) }).catch({ level: 2 }), content: soundLine }).transform(tidy);
const soundQuote = z.object({ type: z.literal("blockquote"), content: sound(soundParagraph).refine((lines) => lines.length > 0) });
const soundPicture = z.object({ type: z.literal("picture"), attrs: z.object({ mediaId: z.uuid(), caption: z.string().catch("") }) });
const soundListOf = (items: z.ZodType<RichNode>): z.ZodType<RichList> =>
  z.object({
    type: z.enum(["bulletList", "orderedList"]),
    content: sound(z.object({ type: z.literal("listItem"), content: sound(items).refine((nodes) => nodes[0]?.type === "paragraph") })).refine((points) => points.length > 0),
  });
/** As deep as anyone could have written it while more levels were allowed, and no deeper, so that reading has an end. */
const soundList = Array.from({ length: 9 }).reduce<z.ZodType<RichList>>((smaller) => soundListOf(z.union([soundParagraph, smaller])), soundListOf(soundParagraph));
const soundDoc = z.object({ content: sound(z.union([soundParagraph, soundHeading, soundList, soundQuote, soundPicture])) });

/**
 * A text as the database holds it, for reading. One the rules of today would
 * refuse, such as a longer one from before a limit was lowered, is given as
 * it is. Of one that was spoilt by hand what is still whole is given, and an
 * empty text when nothing is, so that it stops no page and no editor.
 */
export function storedDoc(value: unknown): RichDoc {
  const { data } = richDocSchema.safeParse(value);
  return data ?? { type: "doc", content: soundDoc.safeParse(value).data?.content ?? [] };
}

/* -------------------------------------------------------------------------- */
/* Reading a text                                                              */
/* -------------------------------------------------------------------------- */

/** Every paragraph, heading and picture of a text in reading order, also those inside lists and quotes. */
function* blocksOf(nodes: RichNode[]): Generator<RichParagraph | RichHeading | RichPicture> {
  for (const node of nodes) {
    if (node.type === "heading" || node.type === "paragraph" || node.type === "picture") yield node;
    else for (const child of node.content ?? []) yield* blocksOf(child.type === "listItem" ? child.content : [child]);
  }
}

const textOf = (line: RichInline[] = []) => line.map((part) => (part.type === "text" ? part.text : "\n")).join("");

/** How much a text holds, counted as `richDocLimits` counts it. */
export function sizeOf(doc: RichDoc): { blocks: number; characters: number } {
  let blocks = 0;
  let characters = 0;
  for (const node of blocksOf(doc.content)) {
    blocks += 1;
    characters += node.type === "picture" ? (node.attrs.caption ?? "").length : textOf(node.content).length;
  }
  return { blocks, characters };
}

/** Why a text is too long to be saved, in plain English, or null when it fits. */
export function docProblem(doc: RichDoc): string | null {
  const { blocks, characters } = sizeOf(doc);
  const count = (number: number) => number.toLocaleString("en-IN");
  if (characters > richDocLimits.characters) return `This text has ${count(characters)} characters. It may have up to ${count(richDocLimits.characters)}.`;
  if (blocks > richDocLimits.blocks) return `This text has ${count(blocks)} parts. It may have up to ${count(richDocLimits.blocks)} paragraphs, headings, points and pictures together.`;
  if (JSON.stringify(doc).length > richDocLimits.stored) return "This text is too large to be saved, because it has so many links, or changes between bold, italic and plain so often. Take some of those out.";
  return null;
}

/** The words of a text without its looks, a blank line between parts. Pictures and their captions are not in it. */
export const plainText = (doc: RichDoc): string =>
  [...blocksOf(doc.content)]
    .map((node) => (node.type === "picture" ? "" : textOf(node.content).trim()))
    .filter(Boolean)
    .join("\n\n");

/** True when a reader would see nothing: no words and no picture. */
export const isEmptyDoc = (doc: RichDoc): boolean => mediaIdsOf(doc).length === 0 && plainText(doc) === "";

/** The library ids of the pictures in a text, each once, in reading order. */
export const mediaIdsOf = (doc: RichDoc): string[] => [...new Set([...blocksOf(doc.content)].flatMap((node) => (node.type === "picture" ? node.attrs.mediaId : [])))];

/** Where the links in a text lead. */
export const linksOf = (doc: RichDoc): string[] =>
  [...blocksOf(doc.content)].flatMap((node) => (node.type === "picture" ? [] : (node.content ?? []).flatMap((part) => (part.marks ?? []).flatMap((mark) => (mark.type === "link" ? mark.attrs.href : [])))));

/**
 * The picture that a text begins with, when it is the article's own cover:
 * the page then shows it once, as the cover. `nodes` are the parts of the text
 * that show something (`shownNodes` in src/components/site/rich-text.tsx).
 */
export function openingCover(nodes: RichNode[], cover: DocPicture | undefined, pictures: DocPictures = {}): RichPicture | undefined {
  const [first] = nodes;
  return cover && first?.type === "picture" && pictures[first.attrs.mediaId]?.src === cover.src ? first : undefined;
}

/**
 * True when two texts are the same. The database gives a stored text back
 * with its parts in another order than the writing area uses, so comparing
 * the two as JSON would call them different.
 */
export const sameDoc = (a: RichDoc, b: RichDoc): boolean => inOrder(a) === inOrder(b);
const inOrder = (doc: RichDoc) =>
  JSON.stringify(doc, (key, value: unknown) => {
    if (Array.isArray(value)) return value.length === 0 && key !== "" ? undefined : value;
    if (!value || typeof value !== "object") return value === "" ? undefined : value;
    return Object.fromEntries(Object.entries(value).sort(([one], [other]) => (one < other ? -1 : 1)));
  });

/** The text a reader in this language gets, and the language it is in: their own, or the whole English one. Never half and half. */
export function bodyFor(body: { en: RichDoc; hi?: RichDoc; gu?: RichDoc }, locale: Locale): { doc: RichDoc; lang: Locale } {
  const own = body[locale];
  return own && !isEmptyDoc(own) ? { doc: own, lang: locale } : { doc: body.en, lang: defaultLocale };
}

/** What a library item (a row of `media`) gives a text that shows it, or null when there is no picture to show. */
export function docPicture(
  row: MediaFiles & { width: number | null; height: number | null; focalX: number; focalY: number; alt: LocalizedText; caption: LocalizedText | null; visualization: boolean },
): DocPicture | null {
  const drawn = mediaPicture(row);
  if (!drawn) return null;
  const size = row.width && row.height ? { width: row.width, height: row.height } : {};
  return { ...drawn, ...size, alt: row.alt, caption: row.caption, visualization: row.visualization };
}
