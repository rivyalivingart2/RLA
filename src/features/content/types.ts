import type { ContentStatus, LocalizedText } from "@/db/schema";
import type { DrawnPicture } from "../media/address";

/*
 * Written content (journal articles, pages) as a small document. It is the
 * same shape the writing area in Studio (Tiptap) reads and writes, so what is
 * stored now can be edited there unchanged. What exactly is allowed, and the
 * limits, are in rich-doc.ts.
 */

export type RichMark = { type: "bold" } | { type: "italic" } | { type: "link"; attrs: { href: string } };
export type RichText = { type: "text"; text: string; marks?: RichMark[] };
/** What a line is made of: words, and a break to the next line inside the same paragraph. */
export type RichInline = RichText | { type: "hardBreak"; marks?: RichMark[] };

export type RichHeading = { type: "heading"; attrs: { level: 2 | 3 }; content?: RichInline[] };
export type RichParagraph = { type: "paragraph"; content?: RichInline[] };
export type RichList = { type: "bulletList" | "orderedList"; content: RichListItem[] };
/** A point starts with a paragraph. More paragraphs and a smaller list may follow it. */
export type RichListItem = { type: "listItem"; content: RichNode[] };
export type RichQuote = { type: "blockquote"; content: RichParagraph[] };
/** A picture of the library. What it shows is the library's own description; the caption is written here, and "" means the library's. */
export type RichPicture = { type: "picture"; attrs: { mediaId: string; caption?: string } };
export type RichNode = RichHeading | RichParagraph | RichList | RichQuote | RichPicture;
/** No parts at all means: nothing is written yet. */
export type RichDoc = { type: "doc"; content: RichNode[] };

/** What a text needs to know about one of its pictures to draw it: see `docPicture` in rich-doc.ts. */
export type DocPicture = DrawnPicture & { alt: LocalizedText; caption: LocalizedText | null; visualization: boolean };
/** The pictures of a text by their library id. One that is not in the list is left out of the page. */
export type DocPictures = Record<string, DocPicture>;

export type Faq = {
  slug: string;
  question: LocalizedText;
  /** Plain text; a blank line separates paragraphs. */
  answer: LocalizedText;
  topic?: string;
  /** The policy page the answer rests on, if any. */
  policySlug?: string;
  status: ContentStatus;
};

/** A long text: the English one, and the Hindi and Gujarati ones where they are written. `bodyFor` in rich-doc.ts picks one. */
type Written = {
  body: RichDoc;
  bodyIn?: { hi?: RichDoc; gu?: RichDoc };
  /** The pictures inside the text, in every language. */
  pictures?: DocPictures;
};

export type Post = Written & {
  slug: string;
  title: LocalizedText;
  excerpt: LocalizedText;
  topics: string[];
  cover?: DocPicture;
  /** When it was first published (ISO time). */
  publishedAt?: string;
  status: ContentStatus;
};

/** An article without its text, for lists. */
export type PostSummary = Omit<Post, "body" | "bodyIn" | "pictures">;

export type Page = Written & {
  slug: string;
  kind: "info" | "policy";
  title: LocalizedText;
  /** The date a policy applies from. Empty while it is still a draft. */
  effectiveOn?: string;
  status: ContentStatus;
};

/** Headed sections of plain paragraphs: how the seed files hold an article or a policy. */
export type SeedSection = { heading: string; paragraphs: string[]; /** 3 for a heading inside a larger part; 2 when left out. */ level?: 2 | 3 };

export function docFromSections(sections: SeedSection[], lead?: string | null): RichDoc {
  const text = (value: string): RichText[] => [{ type: "text", text: value }];
  return {
    type: "doc",
    content: [
      ...(lead ? [{ type: "paragraph" as const, content: text(lead) }] : []),
      ...sections.flatMap((section): RichNode[] => [
        ...(section.heading ? [{ type: "heading" as const, attrs: { level: section.level ?? (2 as const) }, content: text(section.heading) }] : []),
        ...section.paragraphs.map((paragraph) => ({ type: "paragraph" as const, content: text(paragraph) })),
      ]),
    ],
  };
}

type SeedFaq = { slug: string; question: string; answer: string; topic?: string; policySlug?: string | null };
type SeedPost = { slug: string; title: string; excerpt: string; topics: string[]; sections: SeedSection[] };
type SeedPage = { slug: string; kind: string; title: string; lead?: string | null; sections: (Omit<SeedSection, "level"> & { level?: number })[] };

/** Everything in db/seed/content starts as a draft: nothing is public until the owner publishes it. */
export function faqsFromSeed(rows: SeedFaq[]): Faq[] {
  return rows.map((row) => ({
    slug: row.slug,
    question: { en: row.question },
    answer: { en: row.answer },
    topic: row.topic || undefined,
    policySlug: row.policySlug ?? undefined,
    status: "draft",
  }));
}
export function postsFromSeed(rows: SeedPost[]): Post[] {
  return rows.map((row) => ({
    slug: row.slug,
    title: { en: row.title },
    excerpt: { en: row.excerpt },
    topics: row.topics,
    body: docFromSections(row.sections),
    status: "draft",
  }));
}
export function pagesFromSeed(rows: SeedPage[]): Page[] {
  return rows.map((row) => ({
    slug: row.slug,
    kind: row.kind === "policy" ? "policy" : "info",
    title: { en: row.title },
    body: docFromSections(row.sections.map((section) => ({ ...section, level: section.level === 3 ? 3 : 2 })), row.lead),
    effectiveOn: undefined,
    status: "draft",
  }));
}

export type DocPart = { heading: RichInline[]; nodes: RichNode[] };

/**
 * Cuts a document at its headings of one level: what comes before the first
 * such heading, then each heading with everything up to the next one.
 */
export function partsOf(nodes: RichNode[], level: 2 | 3): { before: RichNode[]; parts: DocPart[] } {
  const before: RichNode[] = [];
  const parts: DocPart[] = [];
  for (const node of nodes) {
    if (node.type === "heading" && node.attrs.level === level) parts.push({ heading: node.content ?? [], nodes: [] });
    else (parts.at(-1)?.nodes ?? before).push(node);
  }
  return { before, parts };
}

/**
 * Who may see a record. Published content is always shown. A draft is shown
 * only while the whole site is still private, so the owner can read it in
 * place before approving it; once the site is open, drafts disappear.
 */
export function isVisible(status: ContentStatus, siteIsPublic: boolean): boolean {
  return status === "published" || (status === "draft" && !siteIsPublic);
}

/** The first words of a text, cut at a word, for lists and search results. */
export function excerptOf(text: string, length = 150): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= length) return flat;
  return `${flat.slice(0, flat.lastIndexOf(" ", length))}…`;
}
