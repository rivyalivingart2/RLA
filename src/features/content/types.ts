import type { ContentStatus, LocalizedText } from "@/db/schema";

/**
 * Written content (journal articles, pages) as a small document: headings,
 * paragraphs and lists. It is the same shape the Studio editor (Tiptap)
 * reads and writes, so what is stored now can be edited there unchanged.
 */
export type RichText = { type: "text"; text: string; marks?: { type: "bold" | "italic" | "link"; attrs?: { href: string } }[] };
export type RichNode =
  | { type: "heading"; attrs: { level: 2 | 3 }; content: RichText[] }
  | { type: "paragraph"; content?: RichText[] }
  | { type: "bulletList" | "orderedList"; content: { type: "listItem"; content: RichNode[] }[] };
export type RichDoc = { type: "doc"; content: RichNode[] };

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

export type Post = {
  slug: string;
  title: LocalizedText;
  excerpt: LocalizedText;
  topics: string[];
  body: RichDoc;
  status: ContentStatus;
};

export type Page = {
  slug: string;
  kind: "info" | "policy";
  title: LocalizedText;
  body: RichDoc;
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

export type DocPart = { heading: RichText[]; nodes: RichNode[] };

/**
 * Cuts a document at its headings of one level: what comes before the first
 * such heading, then each heading with everything up to the next one.
 */
export function partsOf(nodes: RichNode[], level: 2 | 3): { before: RichNode[]; parts: DocPart[] } {
  const before: RichNode[] = [];
  const parts: DocPart[] = [];
  for (const node of nodes) {
    if (node.type === "heading" && node.attrs.level === level) parts.push({ heading: node.content, nodes: [] });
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
