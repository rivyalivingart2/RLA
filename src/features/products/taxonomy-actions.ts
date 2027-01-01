"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db/client";
import type { ActionState } from "@/features/staff/actions";
import { logActivity } from "@/features/staff/store";
import { requireOwner } from "@/lib/auth/session";
import { localizedSchema, taxonomyLimits } from "./doc";
import { addCategory, reorderCategories, reorderCollections, saveCategory, saveCollection } from "./taxonomy";
import { slugify } from "./types";

/*
 * Collections and categories. Only the owner changes them, and every change
 * shows on the website at once.
 *
 * A form sends a text in three languages as three fields: `nameEn`, `nameHi`
 * and `nameGu` (and `descriptionEn` and so on). `visible` is "yes" when the
 * collection or category is shown; anything else hides it.
 */

const name = localizedSchema(taxonomyLimits.name, "A name").refine((text) => text.en.length >= 2, "Write the name in English.");
const description = localizedSchema(taxonomyLimits.description, "A description").transform((text) => (text.en || text.hi || text.gu ? text : null));
const ids = z.array(z.uuid()).min(1).max(200);

const localizedFrom = (formData: FormData, field: string) => ({ en: formData.get(`${field}En`) ?? "", hi: formData.get(`${field}Hi`) ?? "", gu: formData.get(`${field}Gu`) ?? "" });
const checkForm = "Please check the form.";
/** Says "Please check the form." wherever a schema has no wording of its own, so none of Zod's technical messages reaches the screen. */
const plainly = { error: () => checkForm };
const firstProblem = (error: z.ZodError) => error.issues[0]?.message ?? checkForm;
const refusals = { forbidden: "Only the owner can change collections and categories.", unknown: "That could not be found. Reload the page and try again." } as const;
const listChanged = "The list has changed since you opened it. Reload the page and try again.";
/** What a save says back, so hiding is never done unnoticed. */
const saved = (visible: boolean, what: string) => (visible ? "Saved." : `Saved. This ${what} and its products are hidden from the website.`);

/** Renames, describes, hides or shows a collection: `id`, the name and description fields, `visible`. */
export async function saveCollectionAction(formData: FormData): Promise<ActionState> {
  const owner = await requireOwner();
  const parsed = z
    .object({ id: z.uuid(), name, description, visible: z.boolean() })
    .safeParse({ id: formData.get("id"), name: localizedFrom(formData, "name"), description: localizedFrom(formData, "description"), visible: formData.get("visible") === "yes" }, plainly);
  if (!parsed.success) return { error: firstProblem(parsed.error) };
  const { id, visible } = parsed.data;
  const result = await saveCollection(getDb(), owner, id, parsed.data);
  if (result !== "done") return { error: refusals[result] };
  await logActivity(getDb(), owner, "collection.save", `Changed the collection ${parsed.data.name.en}${visible ? "" : " (hidden)"}`, { type: "collection", id });
  updateTag("catalogue");
  return { done: saved(visible, "collection") };
}

/** Renames, hides or shows a category, or moves it to another collection: `id`, the name fields, `collectionId`, `visible`. */
export async function saveCategoryAction(formData: FormData): Promise<ActionState> {
  const owner = await requireOwner();
  const parsed = z
    .object({ id: z.uuid(), name, collectionId: z.uuid("Choose a collection."), visible: z.boolean() })
    .safeParse({ id: formData.get("id"), name: localizedFrom(formData, "name"), collectionId: formData.get("collectionId"), visible: formData.get("visible") === "yes" }, plainly);
  if (!parsed.success) return { error: firstProblem(parsed.error) };
  const { id, visible } = parsed.data;
  const result = await saveCategory(getDb(), owner, id, parsed.data);
  if (result !== "done") return { error: refusals[result] };
  await logActivity(getDb(), owner, "category.save", `Changed the category ${parsed.data.name.en}${visible ? "" : " (hidden)"}`, { type: "category", id });
  updateTag("catalogue");
  return { done: saved(visible, "category") };
}

/** Adds a category at the end of a collection: `collectionId` and the name fields. */
export async function addCategoryAction(formData: FormData): Promise<ActionState> {
  const owner = await requireOwner();
  const parsed = z
    .object({ name: name.refine((text) => slugify(text.en).length > 0, "The English name needs at least one letter or number."), collectionId: z.uuid("Choose a collection.") })
    .safeParse({ name: localizedFrom(formData, "name"), collectionId: formData.get("collectionId") }, plainly);
  if (!parsed.success) return { error: firstProblem(parsed.error) };
  const result = await addCategory(getDb(), owner, parsed.data);
  if (!result.ok) return { error: result.reason === "taken" ? `There is already a category called ${parsed.data.name.en}, or one with the same address. Choose another name.` : refusals[result.reason] };
  await logActivity(getDb(), owner, "category.add", `Added the category ${parsed.data.name.en}`, { type: "category", id: result.id });
  updateTag("catalogue");
  return { done: `${parsed.data.name.en} is added. Products can be put in it now.` };
}

/** Puts a collection's categories in a new order: `{ collectionId, ids }`, every category of the collection, first to last. */
export async function reorderCategoriesAction(input: unknown): Promise<ActionState> {
  const owner = await requireOwner();
  const parsed = z.object({ collectionId: z.uuid(), ids }).safeParse(input);
  if (!parsed.success) return { error: listChanged };
  const result = await reorderCategories(getDb(), owner, parsed.data.collectionId, parsed.data.ids);
  if (result !== "done") return { error: result === "unknown" ? listChanged : refusals[result] };
  await logActivity(getDb(), owner, "category.reorder", "Changed the order of categories", { type: "collection", id: parsed.data.collectionId });
  updateTag("catalogue");
  return { done: "Order saved." };
}

/** Puts the collections in a new order: `{ ids }`, every collection, first to last. */
export async function reorderCollectionsAction(input: unknown): Promise<ActionState> {
  const owner = await requireOwner();
  const parsed = z.object({ ids }).safeParse(input);
  if (!parsed.success) return { error: listChanged };
  const result = await reorderCollections(getDb(), owner, parsed.data.ids);
  if (result !== "done") return { error: result === "unknown" ? listChanged : refusals[result] };
  await logActivity(getDb(), owner, "collection.reorder", "Changed the order of collections");
  updateTag("catalogue");
  return { done: "Order saved." };
}
