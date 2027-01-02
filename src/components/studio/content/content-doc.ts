/*
 * What the content screens of Studio (pages, articles, questions, creations,
 * testimonials) know without being drawn: the parts of each editor and which
 * part a problem belongs to, the questions asked before a change of status,
 * and what a preview says. Plain code, so it runs in the browser and on the
 * server, and is tested. The parts of a creation and a testimonial are in
 * src/components/studio/creations and testimonials.
 */
import type { LanguageState } from "@/components/studio/editor/language-tabs";
import { counted, dateTime } from "@/components/studio/format";
import type { Question } from "@/components/studio/confirm-dialog";
import type { ContentStatus } from "@/db/schema";
import type { LocalizedBody, PageDoc, PostDoc } from "@/features/content/docs";
import type { StatusKind, StudioRecord } from "@/features/content/records";
import { bodyFor, docProblem, emptyDoc, isEmptyDoc, mediaIdsOf } from "@/features/content/rich-doc";
import type { DocPictures } from "@/features/content/types";
import { languageName, type Locale } from "@/i18n/config";
import { storableText } from "@/lib/text";

/** What one record and several of each kind are called. */
export const nouns = {
  page: ["page", "pages"],
  post: ["article", "articles"],
  faq: ["question", "questions"],
  creation: ["creation", "creations"],
  testimonial: ["testimonial", "testimonials"],
} as const satisfies Record<StatusKind, readonly [string, string]>;

/**
 * The address of a record's editor. All but a page are opened by their id, as
 * a product is: their address on the website may change while the editor is
 * open, and a testimonial has none. The address of a page is fixed.
 */
export const editorHref = (kind: StatusKind, { id, slug }: { id: string; slug: string }) =>
  ({
    page: `/studio/pages/page/${slug}`,
    post: `/studio/pages/journal/${id}`,
    faq: `/studio/pages/questions/${id}`,
    creation: `/studio/creations/${id}`,
    testimonial: `/studio/testimonials/${id}`,
  })[kind];

/* -------------------------------------------------------------------------- */
/* The parts of each editor, and the part a problem is about.                  */
/* -------------------------------------------------------------------------- */

export type PagePart = "title" | "text" | "date";
export const pageParts: readonly { key: PagePart; title: string }[] = [
  { key: "title", title: "Title" },
  { key: "text", title: "Text" },
];
/** Only a policy has a date it applies from. */
export const policyParts: typeof pageParts = [...pageParts, { key: "date", title: "Date it applies from" }];

export type PostPart = "title" | "text" | "topics" | "address";
export const postParts: readonly { key: PostPart; title: string }[] = [
  { key: "title", title: "Title and description" },
  { key: "text", title: "Text" },
  { key: "topics", title: "Topics and cover" },
  { key: "address", title: "Address" },
];

export type FaqPart = "question" | "source" | "address";
export const faqParts: readonly { key: FaqPart; title: string }[] = [
  { key: "question", title: "Question and answer" },
  { key: "source", title: "Topic and source" },
  { key: "address", title: "Address and order" },
];

/** True for a problem of the long text: one of its languages, a picture, a link or a caption in it. */
const isAboutText = (problem: string) => /\btext\b|^A link leads|^A picture's caption/.test(problem);

export function pagePartOf(problem: string): PagePart | undefined {
  if (/^The title|English title/.test(problem)) return "title";
  if (/\bdate\b/.test(problem)) return "date";
  return isAboutText(problem) ? "text" : undefined;
}

export function postPartOf(problem: string): PostPart | undefined {
  if (/^The title|English title|short description/.test(problem)) return "title";
  if (/cover picture|\btopics?\b/i.test(problem)) return "topics";
  if (/\baddress\b/.test(problem) && !problem.startsWith("A link leads")) return "address";
  return isAboutText(problem) ? "text" : undefined;
}

export function faqPartOf(problem: string): FaqPart | undefined {
  if (/\baddress\b|^The order/.test(problem)) return "address";
  if (/\btopic\b|\bsource\b|\bpolicy\b/.test(problem)) return "source";
  return /^(Write the|The) (question|answer)/.test(problem) ? "question" : undefined;
}

export type NewFaqField = "question" | "answer" | "topic" | "source";
/** The field of the form for a new question that a refusal is about, going by its wording. Nothing for one about the whole form, such as a login that has ended. */
export function newFaqFieldOf(problem: string): NewFaqField | undefined {
  if (/^(Write the|The) question\b/.test(problem)) return "question";
  if (/^(Write the|The) answer\b/.test(problem)) return "answer";
  return faqPartOf(problem) === "source" ? (/\btopic\b/.test(problem) ? "topic" : "source") : undefined;
}

/** What is wrong with the long text of one language, out of the problems to point out. A text that is too long says so itself. */
export const textProblem = (problems: string[], lang: Locale) =>
  problems.find((problem) => problem.includes(`${languageName[lang]} text`) || (lang === "en" && problem === "Write the text in English."));

/** What the tab of each language says of its text. */
export function textStates(body: LocalizedBody, problems: string[]): Record<Locale, LanguageState> {
  const state = (lang: Locale): LanguageState => {
    const doc = body[lang] ?? emptyDoc;
    if (textProblem(problems, lang) || docProblem(doc)) return "wrong";
    return isEmptyDoc(doc) ? "empty" : "written";
  };
  return { en: state("en"), hi: state("hi"), gu: state("gu") };
}

/* -------------------------------------------------------------------------- */
/* Topics                                                                      */
/* -------------------------------------------------------------------------- */

/** A topic as it is kept: one space between words, and spelled as it is in use already when only the capitals differ. */
export function asTopic(typed: string, inUse: readonly string[]): string {
  const topic = storableText(typed).replace(/\s+/g, " ").trim();
  return inUse.find((known) => known.toLowerCase() === topic.toLowerCase()) ?? topic;
}

/** A topic of an article ticked, or its tick taken away. A new one comes last, and none is added to a full list. */
export function toggledTopics(topics: string[], topic: string, most: number): string[] {
  if (topics.includes(topic)) return topics.filter((other) => other !== topic);
  return topic === "" || topics.length >= most ? topics : [...topics, topic];
}

/* -------------------------------------------------------------------------- */
/* Questions asked before several records change, and the one before hiding.  */
/* -------------------------------------------------------------------------- */

/** What the lists need to know of a record to ask about it. */
type Changing = { status: ContentStatus; hasDraft: boolean };

/**
 * The question before the ticked records are published, hidden or returned to
 * draft, with the number of them that visitors will notice. Nothing when
 * visitors will notice none of them: that needs no question.
 */
export function bulkQuestion(kind: StatusKind, status: ContentStatus, ticked: Changing[]): Question | undefined {
  const [one, many] = nouns[kind];
  const affected = ticked.filter((row) => (status === "published" ? row.status !== "published" || row.hasDraft : row.status === "published"));
  const single = affected.length === 1;
  const number = counted(affected.length, one, many);
  const [it, they] = single ? ["it", "It"] : ["them", "They"];
  const noun = single ? one : many;
  if (affected.length === 0) return undefined;

  if (status === "published") {
    const drafts = affected.filter((row) => row.hasDraft).length;
    const waiting = drafts === 0 ? "" : ` ${single ? "Its unpublished changes are" : `Unpublished changes, which ${counted(drafts, `${one} has`, `${many} have`)}, are`} published too.`;
    const dates = kind === "page" ? " A policy that has no date yet applies from today." : "";
    return { title: `Publish ${number}?`, text: `Visitors can ${kind === "creation" ? "see" : "read"} ${it} on the website straight away.${waiting}${dates}`, confirm: `Publish the ${noun}`, cancel: "Not now" };
  }

  const only = affected.length < ticked.length ? `Of the ${ticked.length} ticked ${many}, only ${affected.length} ${single ? "is" : "are"} published now. ` : "";
  const links = kind === "page" ? ` So do the links to ${it} in the menu and at the foot of the website.` : "";
  const keep = single ? "Keep it on the website" : "Keep them on the website";
  const leaves = `${only}${they} ${single ? "leaves" : "leave"} the website until`;
  // Hiding keeps the words and the name of a customer who no longer wants them shown.
  const consent = kind === "creation" || kind === "testimonial" ? ` If a customer took the permission back, open that ${one} and delete it for good instead.` : "";
  return status === "hidden"
    ? { title: `Hide ${number}?`, text: `${leaves} you publish ${it} again.${links} Nothing is deleted.${consent}`, confirm: `Hide the ${noun}`, cancel: keep }
    : { title: `Return ${number} to draft?`, text: `${leaves} you publish ${it} again.${links} Nothing is deleted.`, confirm: "Return to draft", cancel: keep };
}

/** What hiding does to visitors, for the question an editor asks. */
export function hideText(kind: StatusKind, slug: string, pageKind?: "info" | "policy"): string {
  const kept = "Nothing is deleted: you can show it again at any time.";
  const takenBack = "If the customer took the permission back, delete it for good instead.";
  if (kind === "post") return `The article leaves the journal and the home page, and its page will not open for visitors any more. ${kept}`;
  if (kind === "faq") return `The question leaves the website's list of questions, and its page will not open for visitors any more. ${kept}`;
  if (kind === "creation") return `The creation leaves the gallery and the home page, and its page will not open for visitors any more. ${kept} ${takenBack}`;
  if (kind === "testimonial") return `The testimonial leaves the website at once. ${kept} ${takenBack}`;
  if (pageKind === "policy") {
    return `Visitors can no longer read this policy. The link to it at the foot of the website goes${slug === "privacy" ? ", and so does the one on the order form" : ""}. ${kept}`;
  }
  return `Its page will not open for visitors any more, and the links to it in the menu and at the foot of the website go. ${kept}`;
}

/* -------------------------------------------------------------------------- */
/* Previews                                                                    */
/* -------------------------------------------------------------------------- */

/** Where the preview of a record is, and the way back to its editor. */
export function previewPlace(kind: StatusKind, record: { id: string; slug: string }): { address: string; back: { label: string; href: string } } {
  const href = editorHref(kind, record);
  return { address: `${href}/preview`, back: { label: "Back to the editor", href } };
}

/** What every preview of a page, an article, a question or a creation leaves out of the public page. */
export const menuLeftOut = "The site's menu and footer are left out. Links open the website in a new tab.";

/** Which version a preview shows, and what visitors see meanwhile. */
export function versionLine({ kind, draft, status, publishedAt }: Pick<StudioRecord<StatusKind>, "kind" | "draft" | "status" | "publishedAt">): string {
  const what = nouns[kind][0];
  const unseen = status === "hidden" ? `The ${what} is hidden, so visitors do not see it.` : publishedAt ? `The ${what} is a draft again, so visitors do not see it.` : `The ${what} is not published yet, so visitors do not see it.`;
  if (draft) return `This is the draft saved by ${draft.savedBy.name || "someone"} on ${dateTime(new Date(draft.savedAt))}. ${status === "published" ? "Visitors still see the published version." : unseen}`;
  if (status === "published") return "This is the published version, as visitors see it now.";
  return `${publishedAt ? "This is the version that was published last." : `This is the ${what} as it was first made.`} ${unseen}`;
}

/** What the person should know before publishing what a preview shows: pictures that left the library, and a policy without a date. */
export function previewNotes(record: Pick<StudioRecord<StatusKind>, "pageKind">, doc: PageDoc | PostDoc, pictures: DocPictures, locale: Locale): string[] {
  const notes: string[] = [];
  if ("coverId" in doc && doc.coverId && !pictures[doc.coverId]) notes.push("The cover picture is no longer in the library, so it is left out here. Choose another one in the editor, or take it out.");
  const gone = mediaIdsOf(bodyFor(doc.body, locale).doc).filter((id) => !pictures[id]).length;
  if (gone === 1) notes.push("A picture in the text is no longer in the library, so it is left out here. Choose another one in the editor, or take it out.");
  if (gone > 1) notes.push(`${gone} pictures in the text are no longer in the library, so they are left out here. Choose others in the editor, or take them out.`);
  if ("effectiveOn" in doc && record.pageKind === "policy" && !doc.effectiveOn) notes.push("No date is chosen from which the policy applies. It takes the day it is published.");
  return notes;
}
