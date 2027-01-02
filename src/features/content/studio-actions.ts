"use server";

import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db/client";
import { contentStatuses } from "@/db/schema";
import { creationLimits } from "@/features/creations/doc";
import type { Conflict, EditorAnswer } from "@/features/editing/types";
import { homeSectionDefs, isHomeSectionKey } from "@/features/home/sections";
import { slugPattern, textSchema } from "@/features/products/doc";
import type { ActionState } from "@/features/staff/actions";
import { logActivity, type Staff } from "@/features/staff/store";
import { testimonialLimits } from "@/features/testimonials/doc";
import { loginEnded } from "@/lib/auth/constants";
import { requireOwner, requireStaff } from "@/lib/auth/session";
import { logFailure } from "@/lib/log";
import { contentLimits } from "./docs";
import {
  arrangeRecords,
  createCreation,
  createFaq,
  createPost,
  createTestimonial,
  countRecords,
  deleteFaq,
  deleteForGood,
  discardRecordDraft,
  logConsentRecord,
  logName,
  publishRecord,
  recordById,
  recordSchema,
  restoreRecord,
  saveRecordDraft,
  setRecordStatus,
  type ConsentKind,
  type RecordDocs,
  type RecordKind,
  type StatusKind,
  type StatusResult,
} from "./records";

/** The record an action is about. `id` is the database id, or the key of a section of the home page. */
type RecordRef<K extends RecordKind> = { kind: K; id: string; version: number };
type Answer<K extends RecordKind> = Promise<EditorAnswer<RecordDocs[K]>>;

const consentKinds = ["creation", "testimonial"] as const;
const statusKinds = ["page", "post", "faq", ...consentKinds] as const;
const recordKinds = [...statusKinds, "home"] as const;
/** The cached part of the public site that shows each kind. */
const tags = { page: "pages", post: "journal", faq: "faqs", home: "pages", creation: "creations", testimonial: "testimonials" } as const;
const words = {
  page: ["page", "pages"],
  post: ["article", "articles"],
  faq: ["question", "questions"],
  home: ["section", "sections"],
  creation: ["creation", "creations"],
  testimonial: ["testimonial", "testimonials"],
} as const;

/** The save count the editor loaded. No larger than the database can count. */
const version = z.number().int().min(1).max(2_147_483_647);
/** A database id, or the key of a section. Whether there is such a record is for the database to say. */
const refSchema = z.object({ kind: z.enum(recordKinds), id: z.string().max(60), version }).refine(({ kind, id }) => (kind === "home" ? isHomeSectionKey(id) : z.uuid().safeParse(id).success));
const ids = z.array(z.uuid()).max(500);

const cannotBeSent = "That could not be sent. Reload the page and try again.";
const checkEntries = "Please check what you entered.";
/** Says `text` wherever a schema has no wording of its own, so none of Zod's technical messages reaches the screen. */
const otherwise = (text: string) => ({ error: () => text });
const firstProblem = (error: z.ZodError) => error.issues[0]?.message ?? checkEntries;
const badRequest = { ok: false, error: cannotBeSent } as const;
const loggedOut = { ok: false, error: loginEnded, loggedOut: true } as const;

/**
 * Runs a change that carries what was written. Undefined when the database
 * failed, which is then noted without a word of it. An error that went on
 * from here would be written into the host's log with all of it, such as a
 * customer's name and quote, where `deleteForGood` cannot take it out.
 */
async function attempt<T>(kind: RecordKind, what: string, change: () => Promise<T>): Promise<T | undefined> {
  try {
    return await change();
  } catch (error) {
    logFailure(`A ${words[kind][0]} could not be ${what}`, error);
    return undefined;
  }
}
const notDone = { ok: false, error: "That did not go through just now. What you typed is still here. Please try again." } as const;
const notStarted: ActionState = { error: "It could not be started just now. Please try again." };
/** For a change of what visitors see, when the answer of the database was lost: it may be done all the same. */
const notCertain: ActionState = { error: "It is not certain that this went through. Reload the page to see how it stands now." };

/** A refused save, in words for the editor. */
function refused(kind: RecordKind, result: { ok: false; reason: "unknown" } | Conflict) {
  const [one] = words[kind];
  if (result.reason === "unknown") return { ok: false, error: `That ${one} could not be found. It may have been deleted.` } as const;
  return { ok: false, error: `Someone else saved this ${one} after you opened it.`, conflict: { by: result.by, at: result.at, version: result.version } } as const;
}

/** The document the editor should now show (the draft, else what is published), and what the record is called in the activity log. */
async function shownNow<K extends RecordKind>(staff: Staff, kind: K, id: string): Promise<{ doc?: RecordDocs[K]; name: string }> {
  const record = await recordById(getDb(), staff, kind, id);
  const doc = record?.draft?.doc ?? record?.published;
  return { doc, name: nameOf(kind, id, doc) };
}

function nameOf(kind: RecordKind, id: string, doc: RecordDocs[RecordKind] | undefined): string {
  if (isHomeSectionKey(id)) return `the home page, ${homeSectionDefs[id].name}`;
  const title = doc && "question" in doc ? doc.question.en : doc && "title" in doc ? doc.title.en : "";
  if (isConsentKind(kind)) return logName(kind, title);
  return `the ${words[kind][0]} "${title || "without a title"}"`;
}

const isConsentKind = (kind: RecordKind): kind is ConsentKind => (consentKinds as readonly string[]).includes(kind);

/** Writes the activity line of a change to one record. */
const logChange = (staff: Staff, kind: RecordKind, id: string, action: string, summary: string) =>
  isConsentKind(kind) ? logConsentRecord(getDb(), staff, kind, id, `${kind}.${action}`, summary) : logActivity(getDb(), staff, `${kind}.${action}`, summary, { type: kind, id });

/** Saves the editor's work as a draft: `{ kind, id, version, doc }`. Visitors see nothing of it. "Save mine anyway" sends the version the conflict named. */
export async function saveRecordDraftAction<K extends RecordKind>(input: RecordRef<K> & { doc: RecordDocs[K] }): Answer<K> {
  const staff = await requireStaff({ stay: true });
  if (!staff) return loggedOut;
  const ref = refSchema.safeParse(input);
  if (!ref.success) return badRequest;
  const { id } = ref.data;
  const kind = ref.data.kind as K;
  const parsed = z.object({ doc: recordSchema(kind, id) }).safeParse(input, otherwise(cannotBeSent));
  if (!parsed.success) return { ok: false, error: firstProblem(parsed.error) };
  const doc = parsed.data.doc;
  const result = await attempt(kind, "saved", () => saveRecordDraft(getDb(), staff, kind, id, ref.data.version, doc));
  if (!result) return notDone;
  if (!result.ok) return refused(kind, result);
  await logChange(staff, kind, id, "draft", `Saved a draft of ${nameOf(kind, id, doc)}`);
  refresh();
  return { ok: true, version: result.version, message: "Draft saved. Visitors do not see it until the owner publishes it." };
}

/** Throws the draft away: `{ kind, id, version }`. The editor goes back to what the record held before, which comes back as `doc`. */
export async function discardRecordDraftAction<K extends RecordKind>(input: RecordRef<K>): Answer<K> {
  const staff = await requireStaff({ stay: true });
  if (!staff) return loggedOut;
  const ref = refSchema.safeParse(input);
  if (!ref.success) return badRequest;
  const { id } = ref.data;
  const kind = ref.data.kind as K;
  const result = await discardRecordDraft(getDb(), staff, kind, id, ref.data.version);
  if (!result.ok) return refused(kind, result);
  const { doc, name } = await shownNow(staff, kind, id);
  await logChange(staff, kind, id, "discard", `Discarded the draft of ${name}`);
  refresh();
  return { ok: true, version: result.version, message: "Draft discarded.", doc };
}

/**
 * Publishes the draft, or the record as it is when there is no draft:
 * `{ kind, id, version }`. Only the owner may. What is now public comes back
 * as `doc`: an article may have a new address in it, and a policy the date it
 * applies from, so the editor must carry on from it.
 */
export async function publishRecordAction<K extends RecordKind>(input: RecordRef<K>): Answer<K> {
  const owner = await requireOwner({ stay: true });
  if (!owner) return loggedOut;
  const ref = refSchema.safeParse(input);
  if (!ref.success) return badRequest;
  const { id } = ref.data;
  const kind = ref.data.kind as K;
  const [one] = words[kind];
  const result = await attempt(kind, "published", () => publishRecord(getDb(), owner, kind, id, ref.data.version));
  if (!result) {
    // It may be published all the same, when only the answer was lost. Visitors then see what Studio says they see.
    updateTag(tags[kind]);
    return notDone;
  }
  if (!result.ok) {
    if (result.reason === "forbidden") return { ok: false, error: `Only the owner can publish ${kind === "post" ? "an" : "a"} ${one}.` };
    if (result.reason === "invalid") return { ok: false, error: `This ${one} cannot be published yet.`, problems: result.problems };
    return refused(kind, result);
  }
  // Straight after the write, so visitors get the new page whatever goes wrong below. Also when there was nothing
  // new: pressing Publish again then puts right a page that was left behind.
  updateTag(tags[kind]);
  if (result.version === ref.data.version) return { ok: true, version: result.version, message: `This ${one} is already published as it is. There was nothing new to publish.` };
  const { doc, name } = await shownNow(owner, kind, id);
  await logChange(owner, kind, id, "publish", `Published ${name}${result.changed.length > 0 ? ` (${result.changed.join(", ")})` : ""}`);
  return { ok: true, version: result.version, message: result.hidden ? "Published, but this section is hidden. Visitors see it once it is shown again." : "Published. Visitors see this version now.", doc };
}

/** Puts an earlier published version in the draft, which comes back as `doc`: `{ kind, id, version, revisionId }`. Nothing is published. */
export async function restoreRecordAction<K extends RecordKind>(input: RecordRef<K> & { revisionId: string }): Answer<K> {
  const staff = await requireStaff({ stay: true });
  if (!staff) return loggedOut;
  const ref = refSchema.safeParse(input);
  const revision = z.object({ revisionId: z.uuid() }).safeParse(input);
  if (!ref.success || !revision.success) return badRequest;
  const { id } = ref.data;
  const kind = ref.data.kind as K;
  const result = await attempt(kind, "brought back", () => restoreRecord(getDb(), staff, kind, id, revision.data.revisionId, ref.data.version));
  if (!result) return notDone;
  if (!result.ok) return result.reason === "unknown" ? { ok: false, error: "That earlier version could not be found." } : refused(kind, result);
  const { doc, name } = await shownNow(staff, kind, id);
  await logChange(staff, kind, id, "restore", `Brought back an earlier version of ${name} as a draft`);
  refresh();
  const gone = result.leftOut === 0 ? "" : result.leftOut === 1 ? " One of its pictures is no longer in the library, so it was left out." : ` ${result.leftOut} of its pictures are no longer in the library, so they were left out.`;
  return { ok: true, version: result.version, message: `That version is now the draft.${gone} Check it, then publish it.`, doc };
}

/** What a change of status answers. `refused` names every record that could not be published, with the reasons. */
export type RecordStatusState = ActionState & { refused?: StatusResult["refused"] };

const counted = (kind: StatusKind, total: number) => `${total} ${words[kind][total === 1 ? 0 : 1]} ${total === 1 ? "is" : "are"}`;
const statusWords = { published: "published now", hidden: "hidden from the website now", draft: "a draft again", shown: "on the website again" } as const;

/** The changed records for the activity log, each by its address, so that it says later which ones they were. */
async function namesOf(owner: Staff, kind: StatusKind, changed: StatusResult["changed"]): Promise<string> {
  const [one, many] = words[kind];
  if (changed.length === 1) return `the ${one} "${changed[0].title}"`;
  const all = changed.length === (await countRecords(getDb(), owner, kind));
  return all ? `every ${one} (${changed.length})` : `${changed.length} ${many}: ${changed.map((row) => row.slug).join(", ")}`;
}

/**
 * Publishes the ticked records of one kind, hides them, or returns them to
 * draft. Only the owner may. The form sends `kind`, `status` (published,
 * hidden, draft, or `shown` to show hidden ones again as they were published
 * before, without their drafts) and, for each ticked record, its `id` and the
 * `version` its list showed. Without the versions nothing is published,
 * because the owner may not have seen what is there by now.
 */
export async function setRecordStatusAction(formData: FormData): Promise<RecordStatusState> {
  const owner = await requireOwner({ stay: true });
  if (!owner) return { error: loginEnded };
  const parsed = z
    .object({ kind: z.enum(statusKinds), status: z.enum([...contentStatuses, "shown"]), ids, versions: z.array(z.coerce.number().pipe(version)) })
    .refine((form) => (form.status !== "published" && form.versions.length === 0) || form.versions.length === form.ids.length)
    .safeParse({ kind: formData.get("kind"), status: formData.get("status"), ids: formData.getAll("id"), versions: formData.getAll("version") });
  if (!parsed.success) return { error: cannotBeSent };
  const { kind, status, ids: ticked, versions } = parsed.data;
  if (ticked.length === 0) return { error: `Tick at least one ${words[kind][0]} first.` };
  const result = await attempt(kind, "published or hidden", () => setRecordStatus(getDb(), owner, kind, ticked, status, { seen: new Map(ticked.map((id, index) => [id, versions[index]])) }));
  if (result === "forbidden") return { error: "Only the owner can publish or hide." };
  // Also when the answer was lost: what is hidden by now must not stay on the website.
  updateTag(tags[kind]);
  if (!result) return notCertain;
  const { changed, refused: left } = result;
  if (changed.length > 0) {
    const verb = { published: "Published", hidden: "Hidden from the website", draft: "Returned to draft", shown: "Shown again on the website" }[status];
    // A creation or a testimonial may be deleted for good one day, so each has a line of its own, which then loses its title.
    if (isConsentKind(kind)) await Promise.all(changed.map(({ id, title }) => logChange(owner, kind, id, "status", `${verb}: ${logName(kind, title)}`)));
    else await logActivity(getDb(), owner, `${kind}.status`, `${verb}: ${await namesOf(owner, kind, changed)}`, changed.length === 1 ? { type: kind, id: changed[0].id } : undefined);
  }
  const done = changed.length > 0 ? `${counted(kind, changed.length)} ${status === "draft" && changed.length > 1 ? "drafts again" : statusWords[status]}.` : undefined;
  if (left.length === 0) return done ? { done } : { error: status === "shown" ? "None of these could be shown again. What was never published is published from its own page." : "Nothing was changed: they were like that already." };
  const few = left.slice(0, 3).map(({ title, problems }) => `"${title || "Without a title"}": ${problems[0]}`);
  const more = left.length > few.length ? ` And ${left.length - few.length} more.` : "";
  return { ...(done ? { done } : {}), error: `${left.length} could not be ${status === "shown" ? "shown again" : "published"}. ${few.join(" ")}${more}`, refused: left };
}

/** Starts a new article as a draft and opens its editor. The form sends `title` (English). */
export async function createPostAction(formData: FormData): Promise<ActionState> {
  const staff = await requireStaff({ stay: true });
  if (!staff) return { error: loginEnded };
  const parsed = z
    .object({ title: textSchema().min(2, "Write the title in English, at least 2 characters.").max(contentLimits.title, `A title may be up to ${contentLimits.title} characters.`) })
    .safeParse(Object.fromEntries(formData), otherwise(checkEntries));
  if (!parsed.success) return { error: firstProblem(parsed.error) };
  const { id } = await createPost(getDb(), staff, parsed.data);
  // While the site is private the journal shows drafts as well.
  updateTag(tags.post);
  await logActivity(getDb(), staff, "post.create", `Started the article "${parsed.data.title}"`, { type: "post", id });
  redirect(`/studio/pages/journal/${id}`);
}

/**
 * Starts a new question as a draft and opens its editor. The form sends
 * `question` (English) and `source` or `policySlug`, and may send `answer`
 * (English) and `topic`.
 */
export async function createFaqAction(formData: FormData): Promise<ActionState> {
  const staff = await requireStaff({ stay: true });
  if (!staff) return { error: loginEnded };
  const line = (max: number, what: string) => textSchema().max(max, `${what} may be up to ${max.toLocaleString("en-IN")} characters.`);
  const parsed = z
    .object({
      question: line(contentLimits.question, "The question").min(5, "Write the question in English, at least 5 characters."),
      answer: line(contentLimits.answer, "The answer").optional(),
      topic: line(contentLimits.topic, "The topic").optional(),
      source: line(contentLimits.source, "The source").optional(),
      policySlug: z.union([z.literal(""), z.string().regex(slugPattern, "Choose the policy from the list.")]).optional(),
    })
    .safeParse(Object.fromEntries(formData), otherwise(checkEntries));
  if (!parsed.success) return { error: firstProblem(parsed.error) };
  const result = await createFaq(getDb(), staff, parsed.data);
  if (!result.ok) return { error: { source: "Write where the answer comes from, or choose the policy it rests on.", policy: "Choose the policy from the list." }[result.reason] };
  updateTag(tags.faq);
  await logActivity(getDb(), staff, "faq.create", `Started the question "${parsed.data.question}"`, { type: "faq", id: result.id });
  redirect(`/studio/pages/questions/${result.id}`);
}

/** Starts a new creation as a draft and opens its editor. The form sends `title` (English). */
export async function createCreationAction(formData: FormData): Promise<ActionState> {
  const staff = await requireStaff({ stay: true });
  if (!staff) return { error: loginEnded };
  const parsed = z
    .object({ title: textSchema().min(2, "Write the title in English, at least 2 characters.").max(creationLimits.title, `A title may be up to ${creationLimits.title} characters.`) })
    .safeParse(Object.fromEntries(formData), otherwise(checkEntries));
  if (!parsed.success) return { error: firstProblem(parsed.error) };
  const { title } = parsed.data;
  const created = await attempt("creation", "started", () => createCreation(getDb(), staff, { title }));
  if (!created) return notStarted;
  const { id } = created;
  await logChange(staff, "creation", id, "create", `Started ${logName("creation", title)}`);
  redirect(`/studio/creations/${id}`);
}

/** Starts a new testimonial as a draft and opens its editor. The form sends `quote` (English) and `authorName`. */
export async function createTestimonialAction(formData: FormData): Promise<ActionState> {
  const staff = await requireStaff({ stay: true });
  if (!staff) return { error: loginEnded };
  const { quote, quoteMin, authorName } = testimonialLimits;
  const parsed = z
    .object({
      quote: textSchema().min(quoteMin, `Write the quote in English, at least ${quoteMin} characters.`).max(quote, `The quote may be up to ${quote} characters.`),
      authorName: textSchema().min(1, "Write the name, as the customer agreed to be named.").max(authorName, `The name may be up to ${authorName} characters.`),
    })
    .safeParse(Object.fromEntries(formData), otherwise(checkEntries));
  if (!parsed.success) return { error: firstProblem(parsed.error) };
  const created = await attempt("testimonial", "started", () => createTestimonial(getDb(), staff, parsed.data));
  if (!created) return notStarted;
  const { id } = created;
  await logChange(staff, "testimonial", id, "create", `Started ${logName("testimonial", "")}`);
  redirect(`/studio/testimonials/${id}`);
}

/** Puts the published creations or testimonials in a new order: `{ kind, order }`, the id of every published one, first to last. Visitors see it at once. Only the owner may. */
export async function arrangeRecordsAction(input: { kind: ConsentKind; order: string[] }): Promise<ActionState> {
  const owner = await requireOwner({ stay: true });
  if (!owner) return { error: loginEnded };
  const parsed = z.object({ kind: z.enum(consentKinds), order: z.array(z.uuid()).max(500) }).safeParse(input);
  if (!parsed.success) return { error: cannotBeSent };
  const { kind, order } = parsed.data;
  const many = words[kind][1];
  const result = await arrangeRecords(getDb(), owner, kind, order);
  if (result !== "done") return { error: result === "forbidden" ? `Only the owner can move the ${many}.` : `The ${many} were not moved, because the list on this page is out of date. Reload the page and try again.` };
  updateTag(tags[kind]);
  await logActivity(getDb(), owner, `${kind}.arrange`, `Changed the order of the ${many}`, { type: kind, id: "order" });
  return { done: "Order saved. The website shows it now." };
}

const lookAgain = "Reload the page to see whether it is still there.";

/**
 * Deletes a creation or a testimonial for good, with its history and the names
 * in the activity log: `{ kind, id }`. Only the owner may. Opens the list
 * afterwards, because the record's own page is gone. So it does for one that
 * was gone already: the answer to an earlier try may have been lost on the
 * way, and only this try can then take it off the website.
 */
export async function deleteForGoodAction<K extends ConsentKind>(input: { kind: K; id: string }): Answer<K> {
  const owner = await requireOwner({ stay: true });
  if (!owner) return loggedOut;
  const parsed = z.object({ kind: z.enum(consentKinds), id: z.uuid() }).safeParse(input);
  if (!parsed.success) return badRequest;
  const { kind, id } = parsed.data;
  const [one, many] = words[kind];
  let result;
  try {
    result = await deleteForGood(getDb(), owner, kind, id);
  } catch (error) {
    logFailure(`A ${one} could not be deleted`, error);
    // It may be gone all the same, when only the answer was lost. Then the website must not keep it.
    updateTag(tags[kind]);
    return { ok: false, error: `It is not certain that this ${one} was deleted. ${lookAgain}` };
  }
  if (!result.ok && result.reason === "forbidden") return { ok: false, error: `Only the owner can delete a ${one}.` };
  updateTag(tags[kind]);
  redirect(`/studio/${many}`);
}

/** Deletes a question for good: `{ id }`. Only the owner may. Opens the list afterwards, because the question's own page is gone, also when it was gone already: see `deleteForGoodAction`. */
export async function deleteFaqAction(input: { id: string }): Promise<EditorAnswer<RecordDocs["faq"]>> {
  const owner = await requireOwner({ stay: true });
  if (!owner) return loggedOut;
  const parsed = z.object({ id: z.uuid() }).safeParse(input);
  if (!parsed.success) return badRequest;
  let result;
  try {
    result = await deleteFaq(getDb(), owner, parsed.data.id);
  } catch (error) {
    logFailure("A question could not be deleted", error);
    updateTag(tags.faq);
    return { ok: false, error: `It is not certain that this question was deleted. ${lookAgain}` };
  }
  if (!result.ok && result.reason !== "unknown") {
    const why = { forbidden: "Only the owner can delete a question.", busy: "Somebody is changing this question at the moment, so it was not deleted. Please try again." };
    return { ok: false, error: why[result.reason] };
  }
  updateTag(tags.faq);
  redirect("/studio/pages/questions");
}
