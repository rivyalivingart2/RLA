/**
 * A product as Studio edits it: one document that holds everything the editor
 * shows. A draft is this document waiting in `products.draft`; publishing
 * writes it to the product's tables.
 *
 * Nothing here needs the server, so the editor in the browser uses the same
 * types, limits and checks as the server does.
 */
import { z } from "zod";
import type { FieldCondition, FieldOption, FieldType, LocalizedText } from "@/db/schema";
import { storableText } from "@/lib/text";
import { coveredByForm, numberDefaults, numberRange, quantityRange } from "../orders/schema";

export type DocVariant = { id: string; name: LocalizedText; /** Whole rupees. Null means the product's own price applies. */ priceInr: number | null; active: boolean };

export type DocImage = {
  mediaId: string;
  role: "gallery" | "scene";
  alt: LocalizedText;
  /**
   * The library's description of the picture when it came into this document.
   * While `alt` still says the same it was not changed here, so publishing
   * leaves the library's own, which may be newer by then. When both were
   * changed, publishing asks which to keep (`describedTwice`). Left out when
   * it is not known: `alt` then counts as written here.
   */
  libraryAlt?: LocalizedText;
};

export type DocField = {
  /** Short name used in saved answers and in `visibleWhen`, such as `colour`. */
  key: string;
  type: FieldType;
  label: LocalizedText;
  hint?: LocalizedText;
  /** Choices of a select question. Empty for the other types. */
  options: FieldOption[];
  required: boolean;
  /** Longest text answer. */
  maxLength?: number;
  /** Smallest and largest number answer. */
  min?: number;
  max?: number;
  /** Ask this question only when an earlier select question has this answer. */
  visibleWhen?: FieldCondition;
};

export type ProductDoc = {
  /** The address part: small letters, numbers and hyphens. */
  slug: string;
  categoryId: string;
  name: LocalizedText;
  subtitle: LocalizedText;
  story: LocalizedText;
  material: LocalizedText;
  /** "Size" in the owner's words. */
  dimensions: LocalizedText;
  /** Whole rupees. Null means "Price on request". */
  priceInr: number | null;
  /** Usual days from confirmed order to dispatch. Null when it is agreed per order. */
  deliveryDays: number | null;
  featured: boolean;
  /** Smaller comes first. */
  sortOrder: number;
  variants: DocVariant[];
  /** In display order. The first is the main picture. */
  images: DocImage[];
  fields: DocField[];
};

/** What `products.draft` holds: the unpublished document, who saved it and when (ISO time). */
export type DraftEnvelope = { doc: ProductDoc; savedBy: { id: string; name: string }; savedAt: string };

/**
 * What the editor gets back from a server action. `doc` comes with it when the
 * server now holds a document the editor does not have: after publishing (new
 * variants have their real ids), discarding a draft and restoring a version.
 * `loggedOut` comes with a refusal when the login has ended.
 */
export type EditorResult =
  | { ok: true; version: number; message: string; doc?: ProductDoc }
  | { ok: false; error: string; conflict?: { by: string; at: string; version: number }; problems?: string[]; loggedOut?: true };

/** The limits of a product's text and lists. Change a limit here and nowhere else. */
export const docLimits = {
  slug: 120,
  name: 120,
  subtitle: 160,
  story: 1200,
  material: 300,
  dimensions: 200,
  alt: 300,
  variantName: 120,
  questionLabel: 200,
  hint: 300,
  optionLabel: 120,
  options: 20,
  variants: 30,
  images: 24,
  fields: 30,
  priceInr: 100_000_000,
  deliveryDays: 365,
  sortOrder: 100_000,
  /** The longest text answer and the largest number answer a question may allow. */
  answerLength: 1200,
  answerNumber: 1_000_000,
} as const;

/** The longest name and description of a collection or a category, for the forms and for the server. Change a limit here and nowhere else. */
export const taxonomyLimits = { name: 80, description: 300 } as const;

/** A product's address part, such as river-channel. */
export const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** Address parts under /shop that are pages of the site itself, such as /shop/collection/memory-art. */
export const reservedSlugs: readonly string[] = ["collection"];
/** A question's short name, such as colour_notes. */
export const fieldKeyPattern = /^[a-z][a-z0-9_]{0,39}$/;
/** A product's reference, such as DP121. */
export const productReferencePattern = /^[A-Z0-9][A-Z0-9-]{1,19}$/;

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** True for text shaped like a database id, so it is safe to look up. */
export const isUuid = (value: string) => uuidPattern.test(value);

const rupees = (amount: number) => `₹${amount.toLocaleString("en-IN")}`;

/* -------------------------------------------------------------------------- */
/* What may be saved as a draft: the right shape, within the limits.           */
/* Unfinished work passes; `publishProblems` says what is still missing.       */
/* -------------------------------------------------------------------------- */

/** Any text from a form, without what the database cannot keep. */
export const textSchema = () => z.string().overwrite(storableText).trim();
const line = (max: number, what: string) => textSchema().max(max, `${what} may be up to ${max.toLocaleString("en-IN")} characters.`);
const whole = (max: number, what: string) => z.number(`${what} must be a whole number.`).int(`${what} must be a whole number.`).min(0, `${what} cannot be below 0.`).max(max, `${what} may be up to ${max.toLocaleString("en-IN")}.`);

/**
 * Text in each language, trimmed, up to `max` characters each. English may be
 * empty. An empty Hindi or Gujarati text is left out, never stored as "".
 * `what` names the text in the message shown when it is too long.
 */
export const localizedSchema = (max: number, what: string) =>
  z
    .object({ en: line(max, what), hi: line(max, what).nullish(), gu: line(max, what).nullish() })
    .transform((text): LocalizedText => ({ en: text.en, ...(text.hi ? { hi: text.hi } : {}), ...(text.gu ? { gu: text.gu } : {}) }));

const variantSchema = z.object({
  id: textSchema().min(1).max(60),
  name: localizedSchema(docLimits.variantName, "A variant's name"),
  priceInr: whole(docLimits.priceInr, "A variant's price").nullable(),
  active: z.boolean(),
});

const imageSchema = z.object({
  mediaId: z.uuid("A picture in the list is not from the library. Remove it and add it again."),
  role: z.enum(["gallery", "scene"]),
  alt: localizedSchema(docLimits.alt, "A picture's description"),
  libraryAlt: localizedSchema(docLimits.alt, "A picture's description").optional(),
});

const fieldSchema = z
  .object({
    key: z.string().regex(fieldKeyPattern, "A question's short name starts with a small letter and uses small letters, numbers and underscores, up to 40."),
    type: z.enum(["text", "select", "number"]),
    label: localizedSchema(docLimits.questionLabel, "A question"),
    hint: localizedSchema(docLimits.hint, "A question's hint").nullish(),
    options: z
      .array(z.object({ value: line(docLimits.optionLabel, "A choice"), label: localizedSchema(docLimits.optionLabel, "A choice") }))
      .max(docLimits.options, `A question may have up to ${docLimits.options} choices.`),
    required: z.boolean(),
    maxLength: whole(docLimits.answerLength, "The longest answer").min(1, "The longest answer must be at least 1 character.").nullish(),
    min: whole(docLimits.answerNumber, "The smallest number").nullish(),
    max: whole(docLimits.answerNumber, "The largest number").nullish(),
    visibleWhen: z.object({ field: textSchema().max(40), value: textSchema().max(docLimits.optionLabel) }).nullish(),
  })
  // Keeps only what the question's type uses, so choices left over from another type are never shown.
  .transform((field): DocField => {
    const hint = field.hint && (field.hint.en || field.hint.hi || field.hint.gu) ? field.hint : undefined;
    return {
      key: field.key,
      type: field.type,
      label: field.label,
      ...(hint ? { hint } : {}),
      options: field.type === "select" ? field.options : [],
      required: field.required,
      ...(field.type === "text" && typeof field.maxLength === "number" ? { maxLength: field.maxLength } : {}),
      ...(field.type === "number" && typeof field.min === "number" ? { min: field.min } : {}),
      ...(field.type === "number" && typeof field.max === "number" ? { max: field.max } : {}),
      ...(field.visibleWhen?.field ? { visibleWhen: field.visibleWhen } : {}),
    };
  });

export const draftDocSchema = z.object({
  slug: line(docLimits.slug, "The address"),
  categoryId: z.uuid("Choose a category."),
  name: localizedSchema(docLimits.name, "The name"),
  subtitle: localizedSchema(docLimits.subtitle, "The subtitle"),
  story: localizedSchema(docLimits.story, "The story"),
  material: localizedSchema(docLimits.material, "The material"),
  dimensions: localizedSchema(docLimits.dimensions, "The size"),
  priceInr: whole(docLimits.priceInr, "The price").nullable(),
  deliveryDays: whole(docLimits.deliveryDays, "Delivery days").nullable(),
  featured: z.boolean(),
  sortOrder: whole(docLimits.sortOrder, "The order in lists"),
  variants: z.array(variantSchema).max(docLimits.variants, `A product may have up to ${docLimits.variants} variants.`),
  images: z.array(imageSchema).max(docLimits.images, `A product may have up to ${docLimits.images} pictures.`),
  fields: z.array(fieldSchema).max(docLimits.fields, `A product may have up to ${docLimits.fields} order questions.`),
});

/** A draft as it is stored, for reading `products.draft` back. */
export const draftEnvelopeSchema = z.object({
  doc: draftDocSchema,
  savedBy: z.object({ id: z.string(), name: z.string() }),
  savedAt: z.iso.datetime(),
});

/** True when two texts read the same in every language. A language left out and an empty one are the same. */
export const sameText = (a: LocalizedText, b: LocalizedText) => a.en === b.en && (a.hi ?? "") === (b.hi ?? "") && (a.gu ?? "") === (b.gu ?? "");

/**
 * True when a picture's description was changed in this document, and by
 * someone else in the library meanwhile: somebody has to choose. Choosing sets
 * `libraryAlt` to what the library says now. `library` is that text.
 */
export const describedTwice = ({ alt, libraryAlt }: Pick<DocImage, "alt" | "libraryAlt">, library: LocalizedText) =>
  libraryAlt !== undefined && !sameText(alt, libraryAlt) && !sameText(library, libraryAlt) && !sameText(library, alt);

/* -------------------------------------------------------------------------- */
/* What stops a document from being published.                                 */
/* -------------------------------------------------------------------------- */

const repeated = (values: string[]) => [...new Set(values.filter((value, index) => values.indexOf(value) !== index))];
const priceFits = (price: number | null) => price === null || (Number.isInteger(price) && price >= 1 && price <= docLimits.priceInr);

/**
 * Everything that stops this document from being published, in plain English.
 * An empty list means it may be published. Whether the category exists, the
 * address is free and the pictures are in the library is checked against the
 * database when publishing.
 */
export function publishProblems(doc: ProductDoc): string[] {
  const problems: string[] = [];
  const priceRange = `${rupees(1)} to ${rupees(docLimits.priceInr)}`;

  if (doc.name.en.trim().length < 2) problems.push("Write the English name, at least 2 characters.");
  if (!doc.subtitle.en.trim()) problems.push("Write the English subtitle.");
  if (!doc.story.en.trim()) problems.push("Write the English story.");
  if (!doc.material.en.trim()) problems.push("Write the material in English.");
  if (!doc.dimensions.en.trim()) problems.push("Write the size in English.");
  if (doc.slug.length > docLimits.slug || !slugPattern.test(doc.slug)) problems.push("The address may use only small letters, numbers and hyphens, such as river-channel.");
  else if (reservedSlugs.includes(doc.slug)) problems.push(`The address may not be "${doc.slug}": the website uses that address itself. Choose a different address.`);
  if (!priceFits(doc.priceInr)) problems.push(`The price must be ${priceRange}, or empty for "Price on request".`);
  if (doc.deliveryDays !== null && (!Number.isInteger(doc.deliveryDays) || doc.deliveryDays < 1 || doc.deliveryDays > docLimits.deliveryDays)) {
    problems.push(`Delivery days must be 1 to ${docLimits.deliveryDays}, or empty.`);
  }

  doc.variants.forEach((variant, index) => {
    if (!variant.name.en.trim()) problems.push(`Variant ${index + 1} needs an English name.`);
    if (!priceFits(variant.priceInr)) problems.push(`Variant ${index + 1}: the price must be ${priceRange}, or empty.`);
  });
  if (repeated(doc.variants.map((variant) => variant.id)).length > 0) problems.push("Two variants are the same entry. Remove one of them and add it again.");

  if (doc.images.length === 0) problems.push("Add at least one picture.");
  doc.images.forEach((image, index) => {
    if (!image.alt.en.trim()) problems.push(`Picture ${index + 1} needs a description (alt text) in English.`);
  });
  if (doc.images.filter((image) => image.role === "scene").length > 1) problems.push("Only one picture can be the room scene.");
  if (repeated(doc.images.map((image) => image.mediaId)).length > 0) problems.push("The same picture is in the list twice. Remove one.");

  for (const key of repeated(doc.fields.map((field) => field.key))) problems.push(`Two questions share the short name "${key}". Each question needs its own.`);
  doc.fields.forEach((field, index) => {
    const label = field.label.en.trim();
    // Always with its place, so two questions with the same wording are told apart.
    const name = label ? `Question ${index + 1} ("${label}")` : `Question ${index + 1}`;
    if (!label) problems.push(`Question ${index + 1} needs its wording in English.`);
    if (!fieldKeyPattern.test(field.key)) problems.push(`${name} needs a short name of small letters, numbers and underscores.`);
    if (field.type === "select") {
      if (field.options.length < 2) problems.push(`${name} needs at least two choices.`);
      if (field.options.some((option) => !option.value.trim() || !option.label.en.trim())) problems.push(`${name} has a choice with no English text.`);
      if (repeated(field.options.map((option) => option.value)).length > 0) problems.push(`${name} has the same choice twice.`);
    }
    if (field.type === "number") {
      const limits = [field.min, field.max].filter((limit) => limit !== undefined);
      const range = numberRange(field);
      // The order's quantity comes from the question named "quantity", and an order holds 1 to 500 pieces.
      if (field.key === "quantity" && limits.some((limit) => limit < quantityRange.min || limit > quantityRange.max)) {
        problems.push(`${name} sets how many pieces are ordered, so it may ask for ${quantityRange.min} to ${quantityRange.max} at most.`);
      } else if (range.min > range.max) {
        // Then no answer would be accepted, and nobody could order the product.
        const empty = limits.length < 2 ? ` A limit left empty is ${numberDefaults.min} for the smallest and ${numberDefaults.max} for the largest.` : "";
        problems.push(`${name}: the smallest number is larger than the largest.${empty}`);
      }
    }
    const condition = field.visibleWhen;
    if (condition) {
      const earlier = doc.fields.slice(0, index).find((candidate) => candidate.key === condition.field && candidate.type === "select");
      if (!earlier?.options.some((option) => option.value === condition.value)) {
        problems.push(`${name} is asked only after a certain answer. Choose an earlier question that has choices, and one of its choices.`);
      }
    }
  });

  return problems;
}

/* -------------------------------------------------------------------------- */
/* What differs between two documents, for the edit history.                   */
/* -------------------------------------------------------------------------- */

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** The English side of the lists, so a change of translation alone is not counted as a change of the list. */
const variantsOf = (doc: ProductDoc) => doc.variants.map((variant) => [variant.id, variant.name.en, variant.priceInr, variant.active]);
const imagesOf = (doc: ProductDoc) => doc.images.map((image) => [image.mediaId, image.role, image.alt.en]);
const fieldsOf = (doc: ProductDoc) =>
  doc.fields.map((field) => [
    field.key,
    field.type,
    field.label.en,
    field.hint?.en ?? "",
    field.options.map((option) => [option.value, option.label.en]),
    field.required,
    field.maxLength ?? null,
    field.min ?? null,
    field.max ?? null,
    field.visibleWhen ? [field.visibleWhen.field, field.visibleWhen.value] : null,
  ]);

/** Every Hindi and Gujarati text of a document, each under a name that says what it translates. */
function translationsOf(doc: ProductDoc): string[] {
  const texts: [string, LocalizedText | undefined][] = [
    ["name", doc.name],
    ["subtitle", doc.subtitle],
    ["story", doc.story],
    ["material", doc.material],
    ["dimensions", doc.dimensions],
    ...doc.variants.map((variant): [string, LocalizedText] => [`variant ${variant.id}`, variant.name]),
    ...doc.images.map((image): [string, LocalizedText] => [`picture ${image.mediaId}`, image.alt]),
    ...doc.fields.flatMap((field): [string, LocalizedText | undefined][] => [
      [`question ${field.key}`, field.label],
      [`hint ${field.key}`, field.hint],
      ...field.options.map((option): [string, LocalizedText] => [`choice ${field.key} ${option.value}`, option.label]),
    ]),
  ];
  return texts.flatMap(([name, text]) => (text?.hi || text?.gu ? [JSON.stringify([name, text.hi ?? "", text.gu ?? ""])] : [])).sort();
}

/** The parts that differ between two documents, as plain labels in the editor's order. Empty when nothing differs. */
export function changedParts(before: ProductDoc, after: ProductDoc): string[] {
  const parts: [string, boolean][] = [
    ["Name", before.name.en !== after.name.en],
    ["Subtitle", before.subtitle.en !== after.subtitle.en],
    ["Story", before.story.en !== after.story.en],
    ["Material", before.material.en !== after.material.en],
    ["Size", before.dimensions.en !== after.dimensions.en],
    ["Category", before.categoryId !== after.categoryId],
    ["Address", before.slug !== after.slug],
    ["Price", before.priceInr !== after.priceInr],
    ["Delivery days", before.deliveryDays !== after.deliveryDays],
    ["Featured", before.featured !== after.featured],
    ["Order in lists", before.sortOrder !== after.sortOrder],
    ["Variants", !same(variantsOf(before), variantsOf(after))],
    ["Pictures", !same(imagesOf(before), imagesOf(after))],
    ["Order questions", !same(fieldsOf(before), fieldsOf(after))],
    ["Translations", !same(translationsOf(before), translationsOf(after))],
  ];
  return parts.filter(([, changed]) => changed).map(([label]) => label);
}

/* -------------------------------------------------------------------------- */
/* Small helpers for the editor.                                               */
/* -------------------------------------------------------------------------- */

/**
 * A short name for a new question, made from its wording: "Colour direction"
 * gives `colour_direction`. `taken` holds the short names already in use.
 * The names of the questions the order form already covers are never given
 * out, because a question with one of them is not shown.
 */
export function fieldKeyFor(label: string, taken: string[]): string {
  const base =
    label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^[^a-z]+/, "")
      .slice(0, 36)
      .replace(/_+$/, "") || "question";
  const used = new Set([...taken, ...coveredByForm]);
  if (!used.has(base)) return base;
  let number = 2;
  while (used.has(`${base}_${number}`)) number += 1;
  return `${base}_${number}`;
}
