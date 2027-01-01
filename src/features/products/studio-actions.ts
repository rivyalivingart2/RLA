"use server";

import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db/client";
import { logMediaEdit, mediaSearchLimit, searchMedia, type StudioMedia } from "@/features/media/studio";
import type { ActionState } from "@/features/staff/actions";
import { logActivity, type Staff } from "@/features/staff/store";
import { loginEnded } from "@/lib/auth/constants";
import { requireOwner, requireStaff } from "@/lib/auth/session";
import { docLimits, draftDocSchema, productReferencePattern, textSchema, type EditorResult, type ProductDoc } from "./doc";
import { type ChangedProduct, type Conflict, createProduct, discardProductDraft, getStudioProduct, publishProduct, restoreRevision, saveProductDraft, setProductStatus } from "./studio";
import { hiddenPlace, listTaxonomy } from "./taxonomy";

/** The reference of a product that exists already. Whether it does is for the database to say. */
const productId = textSchema().min(1).max(40);
/** The save count the editor loaded. No larger than the database can count. */
const version = z.number().int().min(1).max(2_147_483_647);

const referenceRule = "A reference has 2 to 20 capital letters, numbers or hyphens, such as DP121.";

const cannotBeSent = "That could not be sent. Reload the page and try again.";
const checkEntries = "Please check what you entered.";
/** Says `text` wherever a schema has no wording of its own, so none of Zod's technical messages reaches the screen. */
const otherwise = (text: string) => ({ error: () => text });
const firstProblem = (error: z.ZodError) => error.issues[0]?.message ?? checkEntries;
const notFound: EditorResult = { ok: false, error: "That product could not be found." };
const badRequest: EditorResult = { ok: false, error: cannotBeSent };
const loggedOut: EditorResult = { ok: false, error: loginEnded, loggedOut: true };

/** A refused save, in words for the editor. */
function refused(result: { ok: false; reason: "unknown" } | Conflict): EditorResult {
  if (result.reason === "unknown") return notFound;
  return { ok: false, error: "Someone else saved this product after you opened it.", conflict: { by: result.by, at: result.at, version: result.version } };
}

/** The document the editor should now show (the draft, else what is published), and the product's English name. */
async function shownNow(staff: Staff, id: string): Promise<{ doc?: ProductDoc; name: string }> {
  const product = await getStudioProduct(getDb(), staff, id);
  const doc = product?.draft?.doc ?? product?.published;
  return { doc, name: doc?.name.en || id };
}

/** Saves the editor's work as a draft. Visitors see nothing of it. "Save mine anyway" sends the version the conflict named. */
export async function saveProductDraftAction(input: unknown): Promise<EditorResult> {
  const staff = await requireStaff({ stay: true });
  if (!staff) return loggedOut;
  const parsed = z.object({ id: productId, version, doc: draftDocSchema }).safeParse(input, otherwise(cannotBeSent));
  if (!parsed.success) return { ok: false, error: firstProblem(parsed.error) };
  const { id, doc } = parsed.data;
  const result = await saveProductDraft(getDb(), staff, id, parsed.data.version, doc);
  if (!result.ok) return refused(result);
  await logActivity(getDb(), staff, "product.draft", `Saved a draft of ${doc.name.en || id}`, { type: "product", id });
  refresh();
  return { ok: true, version: result.version, message: "Draft saved. Visitors still see the published version." };
}

/** Throws the draft away. The editor goes back to what is published, which comes back as `doc`. */
export async function discardProductDraftAction(input: unknown): Promise<EditorResult> {
  const staff = await requireStaff({ stay: true });
  if (!staff) return loggedOut;
  const parsed = z.object({ id: productId, version }).safeParse(input);
  if (!parsed.success) return badRequest;
  const { id } = parsed.data;
  const result = await discardProductDraft(getDb(), staff, id, parsed.data.version);
  if (!result.ok) return refused(result);
  const { doc, name } = await shownNow(staff, id);
  await logActivity(getDb(), staff, "product.discard", `Discarded the draft of ${name}`, { type: "product", id });
  refresh();
  return { ok: true, version: result.version, message: "Draft discarded.", doc };
}

/**
 * Publishes the draft, or the product as it is when there is no draft. Only
 * the owner may. What is now public comes back as `doc`: new variants have
 * their lasting ids in it, so the editor must carry on from it.
 */
export async function publishProductAction(input: unknown): Promise<EditorResult> {
  const owner = await requireOwner({ stay: true });
  if (!owner) return loggedOut;
  const parsed = z.object({ id: productId, version }).safeParse(input);
  if (!parsed.success) return badRequest;
  const { id } = parsed.data;
  const result = await publishProduct(getDb(), owner, id, parsed.data.version);
  if (!result.ok) {
    if (result.reason === "forbidden") return { ok: false, error: "Only the owner can publish a product." };
    if (result.reason === "invalid") return { ok: false, error: "This product cannot be published yet.", problems: result.problems };
    return refused(result);
  }
  // Straight after the write, so visitors get the new page whatever goes wrong below. Also when there was nothing
  // new: pressing Publish again then puts right a page that was left behind.
  updateTag("catalogue");
  if (result.version === parsed.data.version) return { ok: true, version: result.version, message: "This product is already published as it is. There was nothing new to publish." };
  const { doc, name } = await shownNow(owner, id);
  await logActivity(getDb(), owner, "product.publish", `Published ${name}${result.changed.length > 0 ? ` (${result.changed.join(", ")})` : ""}`, { type: "product", id });
  // A description belongs to its picture, which other places may show too, so its change has a line of its own.
  for (const { mediaId, alt } of result.described ?? []) await logMediaEdit(getDb(), owner, mediaId, `${alt.en} (by publishing ${name})`);
  return { ok: true, version: result.version, message: "Published. Visitors see this version now.", doc };
}

/** Puts an earlier published version in the draft, which comes back as `doc`. Nothing is published. */
export async function restoreRevisionAction(input: unknown): Promise<EditorResult> {
  const staff = await requireStaff({ stay: true });
  if (!staff) return loggedOut;
  const parsed = z.object({ id: productId, version, revisionId: z.uuid() }).safeParse(input);
  if (!parsed.success) return badRequest;
  const { id } = parsed.data;
  const result = await restoreRevision(getDb(), staff, id, parsed.data.revisionId, parsed.data.version);
  if (!result.ok) return result.reason === "unknown" ? { ok: false, error: "That earlier version could not be found." } : refused(result);
  const { doc, name } = await shownNow(staff, id);
  await logActivity(getDb(), staff, "product.restore", `Brought back an earlier version of ${name} as a draft`, { type: "product", id });
  refresh();
  return { ok: true, version: result.version, message: "That version is now the draft. Check it, then publish it.", doc };
}

/**
 * Hides the ticked products, or shows them again. Only the owner may.
 * The form sends `status` (hidden or published) and one `ids` field for each ticked product.
 */
export async function setProductStatusAction(formData: FormData): Promise<ActionState> {
  const owner = await requireOwner({ stay: true });
  if (!owner) return { error: loginEnded };
  const parsed = z.object({ status: z.enum(["published", "hidden"]), ids: z.array(productId).max(500) }).safeParse({ status: formData.get("status"), ids: formData.getAll("ids") });
  if (!parsed.success) return { error: "Please check the form." };
  const { status, ids } = parsed.data;
  if (ids.length === 0) return { error: "Tick at least one product first." };
  const taxonomy = await listTaxonomy(getDb(), owner);
  const changed = await setProductStatus(getDb(), owner, ids, status);
  if (changed === "forbidden") return { error: "Only the owner can hide or show products." };
  if (changed.length === 0) {
    return { error: status === "hidden" ? "None of these products is published, so there was nothing to hide." : "None of these could be shown again. A product that was never published is published from its own page." };
  }
  updateTag("catalogue");
  await logActivity(getDb(), owner, "product.status", `${status === "hidden" ? "Hidden from" : "Shown again on"} the website: ${namesOf(changed)}`, changed.length === 1 ? { type: "product", id: changed[0].id } : undefined);
  const skipped = changed.length < ids.length ? ` ${ids.length - changed.length} stayed as they were.` : "";
  if (status === "hidden") return { done: `${counted(changed.length)} now hidden from the website.${skipped}` };
  // A product can be published and still not be seen, because its category or its collection is hidden.
  const unseen = changed.filter((product) => hiddenPlace(taxonomy, product.categoryId)).length;
  if (unseen === 0) return { done: `${counted(changed.length)} on the website again.${skipped}` };
  const visitors = unseen === changed.length ? "Visitors do not see" : `Visitors still do not see ${unseen} of`;
  return { done: `${counted(changed.length)} published again. ${visitors} ${changed.length === 1 ? "it" : "them"} yet, because the category or collection is hidden.${skipped}` };
}

const counted = (total: number) => `${total} ${total === 1 ? "product is" : "products are"}`;
/** Names the products of one change, for the activity log: a single one by its name as well, several by their references. */
const namesOf = (changed: ChangedProduct[]) => (changed.length === 1 ? `${changed[0].name} (${changed[0].id})` : changed.map((product) => product.id).join(", "));

/**
 * Makes a new product as a draft and opens its editor. The form sends `id`
 * (the reference, such as DP121), `name` (English) and `categoryId`.
 */
export async function createProductAction(formData: FormData): Promise<ActionState> {
  const staff = await requireStaff({ stay: true });
  if (!staff) return { error: loginEnded };
  const parsed = z
    .object({
      id: z.string().trim().toUpperCase().regex(productReferencePattern, referenceRule),
      name: textSchema().min(2, "Write the product's name in English.").max(docLimits.name, `A name may be up to ${docLimits.name} characters.`),
      categoryId: z.uuid("Choose a category."),
    })
    .safeParse(Object.fromEntries(formData), otherwise(checkEntries));
  if (!parsed.success) return { error: firstProblem(parsed.error) };
  const result = await createProduct(getDb(), staff, parsed.data);
  if (!result.ok) return { error: { idTaken: `The reference ${parsed.data.id} is already used by another product.`, category: "Choose a category.", reference: referenceRule }[result.reason] };
  await logActivity(getDb(), staff, "product.create", `Started the product ${parsed.data.name} (${result.id})`, { type: "product", id: result.id });
  // So that the list the browser kept has the new product in it when the person goes back.
  refresh();
  redirect(`/studio/products/${result.id}`);
}

/** Pictures of the library for the picture picker: `{ search?, limit? }`, newest first. Null when the login has ended. */
export async function searchMediaAction(input: unknown): Promise<StudioMedia[] | null> {
  const staff = await requireStaff({ stay: true });
  if (!staff) return null;
  const parsed = z.object({ search: textSchema().max(100).optional(), limit: z.number().int().min(1).max(mediaSearchLimit).optional() }).safeParse(input ?? {});
  return parsed.success ? searchMedia(getDb(), staff, parsed.data) : [];
}
