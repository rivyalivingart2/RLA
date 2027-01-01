/*
 * The product editor's working copy of a product, what the page is given by
 * the server, and the small checks the screen runs itself. Nothing in this
 * file is a component: the editor's parts all read from here.
 */
import type { FieldOption, LocalizedText, ProductStatus, StaffRole } from "@/db/schema";
import { draftDocSchema, type DocField, type DocImage, type DocVariant, type ProductDoc } from "@/features/products/doc";

/* -------------------------------------------------------------------------- */
/* What the page hands to the editor: plain data, dates already written out.   */
/* -------------------------------------------------------------------------- */

/** A library picture as the editor shows it. `src` is null for a picture that cannot be shown yet; `srcSet` names the ready copies of an upload. `alt` is its description in the library, which the one in the draft may differ from. */
export type EditorPicture = { src: string | null; srcSet?: string; alt: LocalizedText; focalX?: number; focalY?: number; visualization: boolean };

export type EditorProduct = {
  /** The reference, such as DP001. */
  id: string;
  status: ProductStatus;
  /** Counts every save. It goes back with each action, so two people cannot overwrite each other unnoticed. */
  version: number;
  /** True once the product has been public, so visitors may know its address. */
  everPublished: boolean;
  /** What the product's tables hold: what visitors see while the status is published. */
  published: ProductDoc;
  /** Edits saved but not published. `savedOn` is the date and time, written out on the server. */
  draft?: { doc: ProductDoc; savedBy: string; savedOn: string };
  /** Every picture the published document and the draft use, by its library id. */
  pictures: Record<string, EditorPicture>;
};

/** One line of the edit history. `by` is empty for the version that was there before Studio kept a history. */
export type EditorRevision = { id: string; when: string; by: string; changed: string[] };

/** A collection and its categories, for the category list. Names are in English. */
export type EditorCollection = { id: string; name: string; visible: boolean; categories: { id: string; name: string; visible: boolean }[] };

export type EditorStaff = { id: string; name: string; role: StaffRole };

/**
 * Why visitors do not see the products of a category, even published ones:
 * "its category Tables is hidden". Undefined while both the category and its
 * collection are shown.
 */
export function hiddenBecause(categoryId: string, collections: EditorCollection[]): string | undefined {
  const collection = collections.find((item) => item.categories.some((category) => category.id === categoryId));
  const category = collection?.categories.find((item) => item.id === categoryId);
  if (!collection || !category) return undefined;
  if (!category.visible) return `its category ${category.name} is hidden`;
  return collection.visible ? undefined : `its collection ${collection.name} is hidden`;
}

/* -------------------------------------------------------------------------- */
/* The working copy.                                                           */
/* -------------------------------------------------------------------------- */

/**
 * An item of one of the editor's lists, with a name (`uid`) that lasts while
 * the page is open, so the screen can follow the item when it is edited or
 * moved. The name is never saved: the server keeps only what it knows.
 */
export type Row<T> = T & { uid: string };
export type VariantRow = Row<DocVariant>;
export type PictureRow = Row<DocImage>;
/** `linked` is true while a new choice's short name still follows its text. */
export type OptionRow = Row<FieldOption> & { linked?: boolean };
/**
 * `fresh` is true for a question added on this page, whose short name still
 * follows its wording. `link` names the rows of the question and the choice
 * that "ask only when" points at, so the two stay joined when either is renamed.
 */
export type FieldRow = Row<Omit<DocField, "options">> & { options: OptionRow[]; fresh?: boolean; link?: { question: string; option?: string } };

/** A product document as the editor holds it. It can be used wherever a ProductDoc is expected. */
export type EditorDoc = Omit<ProductDoc, "variants" | "images" | "fields"> & { variants: VariantRow[]; images: PictureRow[]; fields: FieldRow[] };

let made = 0;
/** A name for a row added on this page. */
export const newUid = () => `new-${(made += 1)}`;

/** An id for a new variant. It only has to be unlike the others: publishing gives the variant its lasting id. */
export function temporaryId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return `new-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

/** A document with a name on every row of its lists. `turn` keeps the names of one loading apart from the next. */
function withRows(doc: ProductDoc, turn: number): EditorDoc {
  return {
    ...doc,
    variants: doc.variants.map((variant, index) => ({ ...variant, uid: `${turn}-variant-${index}` })),
    images: doc.images.map((image, index) => ({ ...image, uid: `${turn}-picture-${index}` })),
    fields: doc.fields.map((field, index) => ({
      ...field,
      uid: `${turn}-question-${index}`,
      options: field.options.map((option, place) => ({ ...option, uid: `${turn}-question-${index}-choice-${place}` })),
    })),
  };
}

/**
 * Joins every "ask only when" to the rows it means: the first earlier question
 * with choices that has the short name (the one `publishProblems` goes by),
 * else any question with it, and that question's choice with the value.
 */
function withLinks(fields: FieldRow[]): FieldRow[] {
  return fields.map((field, index) => {
    const condition = field.visibleWhen;
    if (!condition) return field;
    const target = fields.slice(0, index).find((candidate) => candidate.key === condition.field && candidate.type === "select") ?? fields.find((candidate) => candidate !== field && candidate.key === condition.field);
    if (!target) return field;
    const option = target.options.find((candidate) => candidate.value === condition.value);
    return { ...field, link: { question: target.uid, ...(option ? { option: option.uid } : {}) } };
  });
}

/**
 * Brings every "ask only when" up to date with the question and the choice it
 * is joined to, after any change to the questions. A question or choice that
 * is gone leaves the condition as it was, for the checklist to point out.
 */
export function followLinks(fields: FieldRow[]): FieldRow[] {
  return fields.map((field) => {
    const { link, visibleWhen } = field;
    if (!link || !visibleWhen) return field;
    const target = fields.find((candidate) => candidate.uid === link.question);
    if (!target) return field;
    const option = link.option ? target.options.find((candidate) => candidate.uid === link.option) : undefined;
    const value = option ? option.value : visibleWhen.value;
    return target.key === visibleWhen.field && value === visibleWhen.value ? field : { ...field, visibleWhen: { field: target.key, value } };
  });
}

/** A document from the server, made ready for editing. */
export function openDoc(doc: ProductDoc, turn: number): EditorDoc {
  const rows = withRows(doc, turn);
  return { ...rows, fields: withLinks(rows.fields) };
}

/**
 * The document the server sent back after publishing, with the row names the
 * editor already uses, so nothing on the screen is drawn afresh. Publishing
 * never changes the order of a list; a list that has another length all the
 * same gets new names.
 */
export function keepRows(doc: ProductDoc, from: EditorDoc, turn: number): EditorDoc {
  const next = withRows(doc, turn);
  const named = <T extends { uid: string }>(rows: T[], before: { uid: string }[]): T[] => (rows.length === before.length ? rows.map((row, index) => ({ ...row, uid: before[index].uid })) : rows);
  const sameQuestions = next.fields.length === from.fields.length;
  const fields = named(next.fields, from.fields).map((field, index) => (sameQuestions ? { ...field, options: named(field.options, from.fields[index].options) } : field));
  return { ...next, variants: named(next.variants, from.variants), images: named(next.images, from.images), fields: withLinks(fields) };
}

/* -------------------------------------------------------------------------- */
/* Checks the screen runs itself. The server runs them again and is the judge. */
/* -------------------------------------------------------------------------- */

/** A document as the server would keep it as a draft (trimmed, with only what each question's kind uses), or why it would refuse it. */
export type Checked = { ok: true; doc: ProductDoc } | { ok: false; problems: string[] };

export function checkDoc(doc: EditorDoc): Checked {
  const parsed = draftDocSchema.safeParse(doc, { error: () => "Something on this page cannot be saved as it is. Reload the page and try again." });
  if (parsed.success) return { ok: true, doc: parsed.data };
  return { ok: false, problems: [...new Set(parsed.error.issues.map((issue) => issue.message))] };
}

/**
 * A document as one line of text, the same for two documents the server would
 * store alike. Comparing it with the line of the last save tells whether
 * anything is unsaved, however the text was typed (a space at the end of a
 * name is not a change). `checked` is what `checkDoc` said of the document.
 */
export const lineOf = (checked: Checked, doc: EditorDoc): string => (checked.ok ? JSON.stringify(checked.doc) : `unsaveable ${JSON.stringify(doc)}`);

/** The line of a document that has not been checked yet. */
export const fingerprint = (doc: EditorDoc): string => lineOf(checkDoc(doc), doc);

/** The parts of the page, in order. */
export const parts = [
  { key: "details", title: "Details" },
  { key: "category", title: "Category and address" },
  { key: "price", title: "Price and delivery" },
  { key: "variants", title: "Variants" },
  { key: "pictures", title: "Pictures" },
  { key: "questions", title: "Order questions" },
  { key: "history", title: "History" },
] as const;

export type PartKey = (typeof parts)[number]["key"];

/**
 * The part of the page a problem is about, going by its wording. The wording
 * comes from `publishProblems` and `draftDocSchema` in
 * `src/features/products/doc.ts` and from `publishProduct` in `studio.ts`. A
 * problem worded in a new way simply gets no link to a part.
 */
export function partOf(problem: string): PartKey | undefined {
  if (/^Write (the English|the material|the size)|^The (name|subtitle|story|material|size) may/.test(problem)) return "details";
  if (/^The address may|^Another product already uses the address|^Choose a category/.test(problem)) return "category";
  if (/^The price |^Delivery days |^The order in lists /.test(problem)) return "price";
  if (/^Variant \d+|^Two variants|^A variant's |up to \d+ variants/.test(problem)) return "variants";
  if (/^Add at least one picture|^Picture \d+|^Only one picture|^The same picture|^A picture|up to \d+ pictures/.test(problem)) return "pictures";
  if (/^Two questions|^Question \d+|^A question|^A choice|^The longest answer|^The smallest number|^The largest number|order questions/.test(problem)) return "questions";
  return undefined;
}

/**
 * True for a problem that only says something is not filled in yet. Those wait
 * in the checklist until the owner asks to publish; a wrong value is pointed
 * out at its field straight away.
 */
export const onlyMissing = (problem: string) =>
  /^Write |needs an English name\.$|^Add at least one picture|needs a description|needs its wording in English|needs at least two choices|has a choice with no English text|^The address may use only/.test(problem);

/** The problems that name a numbered row, such as "Variant 2 needs an English name." */
export const problemsOfRow = (problems: string[], word: "Variant" | "Picture", index: number) => problems.filter((problem) => problem.startsWith(`${word} ${index + 1} `) || problem.startsWith(`${word} ${index + 1}:`));

/** The problems that are about one question, which `publishProblems` names by its place. Two questions with the same short name both have that problem. */
export function problemsOfQuestion(problems: string[], field: { key: string }, index: number): string[] {
  const name = `Question ${index + 1}`;
  return problems.filter((problem) => problem.startsWith(`${name} `) || problem.startsWith(`${name}:`) || (field.key !== "" && problem.startsWith(`Two questions share the short name "${field.key}"`)));
}

/** Moves the page to a heading and puts keyboard focus on it, without adding a step to the browser's history. */
export function jumpTo(id: string): void {
  const target = document.getElementById(id);
  if (!target) return;
  target.scrollIntoView({ block: "start" });
  target.focus({ preventScroll: true });
}
