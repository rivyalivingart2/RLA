/**
 * Pages, journal articles and questions as Studio edits them: one document
 * each, holding everything its editor shows. A draft is this document waiting
 * in the `draft` column; publishing writes it to the record's own columns.
 * Creations and testimonials have theirs in src/features/creations/doc.ts and
 * src/features/testimonials/doc.ts, with what they share with these from here.
 *
 * Nothing here needs the server, so the editor in the browser uses the same
 * types, limits and checks as the server does.
 */
import { z } from "zod";
import type { LocalizedText } from "@/db/schema";
import { languageName, locales } from "@/i18n/config";
import { siteConfig } from "@/lib/site-config";
import { localizedSchema, sameText, slugPattern, textSchema } from "../products/doc";
import { emptyDoc, isEmptyDoc, leadsToStudio, linksOf, richDocSchema, sameDoc } from "./rich-doc";
import type { RichDoc } from "./types";

/** A long text in each language. English is always there, if need be empty. A language that is not written yet is left out. */
export type LocalizedBody = { en: RichDoc; hi?: RichDoc; gu?: RichDoc };

/** An information page or a policy. Its address and its kind are fixed, so they are not in the document. */
export type PageDoc = {
  title: LocalizedText;
  body: LocalizedBody;
  /** The date a policy applies from (YYYY-MM-DD). Null: a policy takes the day it is first published. Always null on an information page. */
  effectiveOn: string | null;
};

/** A journal article. */
export type PostDoc = {
  /** The address part under /journal: small letters, numbers and hyphens. */
  slug: string;
  title: LocalizedText;
  /** The short description, shown in lists and in search results. */
  excerpt: LocalizedText;
  /** In the order they are shown. The first is the article's main topic. */
  topics: string[];
  /** A picture of the library, by its id. */
  coverId: string | null;
  body: LocalizedBody;
};

/** A question with its answer. */
export type FaqDoc = {
  /** The address part under /faq. Fixed once the question has been published. */
  slug: string;
  question: LocalizedText;
  /** Plain text; an empty line separates paragraphs. */
  answer: LocalizedText;
  topic: string;
  /** Where the answer comes from, for staff only. */
  source: string;
  /** The address part of the policy page the answer rests on. */
  policySlug: string | null;
  /** Smaller comes first. */
  sortOrder: number;
};

/** Where a record is on the website, without the language: /journal/a-name. Testimonials stand together on one page. */
export function websitePath(kind: "page" | "post" | "faq" | "creation" | "testimonial", slug: string, pageKind?: "info" | "policy"): string {
  if (kind === "post") return `/journal/${slug}`;
  if (kind === "faq") return `/faq/${slug}`;
  if (kind === "creation") return `/creations/${slug}`;
  if (kind === "testimonial") return "/testimonials";
  return pageKind === "policy" ? `/policies/${slug}` : `/${slug}`;
}

/** The limits of written records. Change a limit here and nowhere else. The limits of a long text are in rich-doc.ts. */
export const contentLimits = {
  title: 120,
  excerpt: 300,
  slug: 120,
  topic: 60,
  topics: 5,
  question: 200,
  answer: 4000,
  source: 300,
  sortOrder: 100_000,
  /** The most sections (large headings) one page or article may have. */
  sections: 20,
} as const;

/* -------------------------------------------------------------------------- */
/* What may be saved as a draft: the right shape, within the limits.           */
/* Unfinished work passes; the `...Problems` functions say what is missing.    */
/* -------------------------------------------------------------------------- */

/** A text of one language, trimmed, up to `max` characters. `what` names it in the message shown when it is too long. */
export const line = (max: number, what: string) => textSchema().max(max, `${what} may be up to ${max.toLocaleString("en-IN")} characters.`);
export const address = line(contentLimits.slug, "The address");

/** A long text in each language. A Hindi or Gujarati one with nothing in it is left out, so the page falls back to English. */
const bodySchema = z
  .object({ en: richDocSchema, hi: richDocSchema.nullish(), gu: richDocSchema.nullish() })
  .transform((body): LocalizedBody => ({ en: body.en, ...(body.hi && !isEmptyDoc(body.hi) ? { hi: body.hi } : {}), ...(body.gu && !isEmptyDoc(body.gu) ? { gu: body.gu } : {}) }));

const topicsSchema = z
  .array(line(contentLimits.topic, "A topic"))
  .transform((topics) => [...new Set(topics.filter(Boolean))])
  .pipe(z.array(z.string()).max(contentLimits.topics, `An article may have up to ${contentLimits.topics} topics.`));

export const pageDocSchema = z.object({
  title: localizedSchema(contentLimits.title, "The title"),
  body: bodySchema,
  effectiveOn: z.iso.date("Choose the date from the calendar.").nullable(),
});

export const postDocSchema = z.object({
  slug: address,
  title: localizedSchema(contentLimits.title, "The title"),
  excerpt: localizedSchema(contentLimits.excerpt, "The short description"),
  topics: topicsSchema,
  coverId: z.uuid("The cover picture is not from the library. Choose it again.").nullable(),
  body: bodySchema,
});

export const faqDocSchema = z.object({
  slug: address,
  question: localizedSchema(contentLimits.question, "The question"),
  answer: localizedSchema(contentLimits.answer, "The answer"),
  topic: line(contentLimits.topic, "The topic"),
  source: line(contentLimits.source, "The source"),
  policySlug: z.string().regex(slugPattern, "Choose the policy from the list.").max(contentLimits.slug).nullable(),
  sortOrder: z
    .number("The order must be a whole number.")
    .int("The order must be a whole number.")
    .min(0, "The order cannot be below 0.")
    .max(contentLimits.sortOrder, `The order may be up to ${contentLimits.sortOrder.toLocaleString("en-IN")}.`),
});

/* -------------------------------------------------------------------------- */
/* What stops a document from being published, in plain English. An empty list */
/* means it may be published. Whether an address is free, a picture is in the  */
/* library and a policy exists is checked against the database as well.        */
/* -------------------------------------------------------------------------- */

/** Address parts that no article, question or creation may have: in Studio, /studio/pages/journal/new is the page that starts one. */
export const reservedAddresses: readonly string[] = ["new"];

/** What is wrong with an address part, apart from being taken. */
export function addressProblems(slug: string): string[] {
  if (slug.length > contentLimits.slug || !slugPattern.test(slug)) return ["The address may use only small letters, numbers and hyphens, such as caring-for-resin."];
  return reservedAddresses.includes(slug) ? [`The address may not be "${slug}": Studio uses that address itself. Choose a different address.`] : [];
}

function bodyProblems(body: LocalizedBody): string[] {
  const problems = isEmptyDoc(body.en) ? ["Write the text in English."] : [];
  for (const locale of locales) {
    const doc = body[locale] ?? emptyDoc;
    const sections = doc.content.filter((node) => node.type === "heading" && node.attrs.level === 2).length;
    if (sections > contentLimits.sections) problems.push(`The ${languageName[locale]} text has ${sections} large headings. A page may have up to ${contentLimits.sections}: make some of them small headings.`);
    if (linksOf(doc).some((address) => leadsToStudio(address, [siteConfig.url]))) problems.push(`A link leads to a page inside Studio, in the ${languageName[locale]} text. Use the page's address on the website, such as /journal/caring-for-resin.`);
  }
  return problems;
}

/** What stops a page from being published. A policy without a date is fine: it takes the day it is first published. */
export function pageProblems(doc: PageDoc): string[] {
  return [...(doc.title.en.length < 2 ? ["Write the English title, at least 2 characters."] : []), ...bodyProblems(doc.body)];
}

/** What stops an article from being published. */
export function postProblems(doc: PostDoc): string[] {
  const problems: string[] = [];
  if (doc.title.en.length < 2) problems.push("Write the English title, at least 2 characters.");
  if (!doc.excerpt.en) problems.push("Write the short description in English.");
  problems.push(...addressProblems(doc.slug));
  if (doc.topics.length === 0) problems.push("Choose at least one topic.");
  return [...problems, ...bodyProblems(doc.body)];
}

/**
 * What the website knows of a question already. `published` is the question as
 * its record holds it; `everPublished` says whether visitors ever had it.
 */
export type FaqBefore = { published: Pick<FaqDoc, "slug" | "source" | "policySlug">; everPublished: boolean };

/** True when it is known where an answer comes from. */
export const hasSource = (doc: Pick<FaqDoc, "source" | "policySlug">) => doc.source !== "" || doc.policySlug !== null;

/**
 * What stops a question from being published. A question that has a source or
 * a linked policy may not lose it. One of the 120 questions that came with
 * the site without either may be published as it is.
 */
export function faqProblems(doc: FaqDoc, before: FaqBefore): string[] {
  const problems: string[] = [];
  if (doc.question.en.length < 5) problems.push("Write the question in English, at least 5 characters.");
  if (doc.answer.en.length < 10) problems.push("Write the answer in English, at least 10 characters.");
  if (!doc.topic) problems.push("Choose a topic.");
  if (before.everPublished && doc.slug !== before.published.slug) problems.push("The address of a question that was published cannot change.");
  else if (!before.everPublished) problems.push(...addressProblems(doc.slug));
  if (!hasSource(doc) && hasSource(before.published)) problems.push("Write where the answer comes from, or choose the policy it rests on.");
  return problems;
}

/* -------------------------------------------------------------------------- */
/* What differs between two documents, for the edit history.                   */
/* -------------------------------------------------------------------------- */

const sameBody = (a: RichDoc | undefined, b: RichDoc | undefined) => a === b || (a !== undefined && b !== undefined && sameDoc(a, b));
/** The labels of the parts that changed. */
export const changedLabels = (parts: [string, boolean][]) => parts.filter(([, changed]) => changed).map(([label]) => label);

/** True when texts differ in Hindi or Gujarati. */
export const translationsDiffer = (pairs: [LocalizedText, LocalizedText][]) => pairs.some(([before, after]) => !sameText({ ...before, en: "" }, { ...after, en: "" }));

/** The long texts that differ, each under its language. */
const bodyParts = (before: LocalizedBody, after: LocalizedBody): [string, boolean][] =>
  locales.map((locale) => [locale === "en" ? "Text" : `Text in ${languageName[locale]}`, !sameBody(before[locale], after[locale])]);

/** The parts that differ between two versions of a page, as plain labels. Empty when nothing differs. */
export function changedPageParts(before: PageDoc, after: PageDoc): string[] {
  return changedLabels([
    ["Title", before.title.en !== after.title.en],
    ["Date it applies from", before.effectiveOn !== after.effectiveOn],
    ...bodyParts(before.body, after.body),
    ["Translations", translationsDiffer([[before.title, after.title]])],
  ]);
}

/** The parts that differ between two versions of an article, as plain labels. Empty when nothing differs. */
export function changedPostParts(before: PostDoc, after: PostDoc): string[] {
  return changedLabels([
    ["Title", before.title.en !== after.title.en],
    ["Short description", before.excerpt.en !== after.excerpt.en],
    ["Topics", before.topics.join("\n") !== after.topics.join("\n")],
    ["Cover picture", before.coverId !== after.coverId],
    ["Address", before.slug !== after.slug],
    ...bodyParts(before.body, after.body),
    ["Translations", translationsDiffer([[before.title, after.title], [before.excerpt, after.excerpt]])],
  ]);
}

/** The parts that differ between two versions of a question, as plain labels. Empty when nothing differs. */
export function changedFaqParts(before: FaqDoc, after: FaqDoc): string[] {
  return changedLabels([
    ["Question", before.question.en !== after.question.en],
    ["Answer", before.answer.en !== after.answer.en],
    ["Topic", before.topic !== after.topic],
    ["Source", before.source !== after.source],
    ["Linked policy", before.policySlug !== after.policySlug],
    ["Address", before.slug !== after.slug],
    ["Order in lists", before.sortOrder !== after.sortOrder],
    ["Translations", translationsDiffer([[before.question, after.question], [before.answer, after.answer]])],
  ]);
}
