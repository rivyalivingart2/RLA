"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { dateTime } from "@/components/studio/format";
import { ordersHref } from "@/components/studio/orders/list/address";
import { getDb } from "@/db/client";
import { approvalItems, approvalWays, orderStatuses, type ApprovalItem, type OrderStatus } from "@/db/schema";
import { getCatalogueProduct } from "@/features/products/queries";
import type { CatalogueField, CatalogueVariant } from "@/features/products/types";
import type { ActionState } from "@/features/staff/actions";
import { logActivity, type Staff } from "@/features/staff/store";
import { translationFiles } from "@/i18n/dictionaries";
import { loginEnded } from "@/lib/auth/constants";
import { requireOwner, requireStaff } from "@/lib/auth/session";
import { logFailure } from "@/lib/log";
import { customerPhotosFit } from "@/lib/storage";
import { formText, formTexts } from "@/lib/text";
import { listItems, readRupees, rupees } from "./agreed";
import { customOrderFields } from "./custom";
import { countForExport, exportFilterSchema, exportMost } from "./export";
import { checkAddress, checkManualOrder, manualNotCertain, manualQuestions, priceProblem } from "./manual";
import { photoBytes, readPhotos } from "./photos";
import { saveManualOrder, savedBefore } from "./save";
import { todayInIndia } from "./schema";
import { sealSearch } from "./search";
import { orderStatusDisplay, reasonLength } from "./status";
import {
  addOrderNote,
  assignOrder,
  changeOrderStatus,
  completeAddress,
  finishFollowUp,
  getOrder,
  lastMove,
  liftHold,
  recordApproval,
  reopenApproval,
  setAgreedPrice,
  setHold,
  type OrderChange,
} from "./studio";

/*
 * What Studio does with orders. The data functions in studio.ts decide who may
 * do what. Everybody's login is checked first, with `stay`, because something
 * may be typed on the page. Nothing of a customer goes into the activity log
 * or the server's log: an order is named by its ID there.
 */

const orderCode = z.string().regex(/^RLA-[2-9A-HJ-NP-Z]{5}-[2-9A-HJ-NP-Z]{5}$/);

const cannotBeSent = "That could not be sent. Reload the page and try again.";
const notFound = "That order could not be found. Its data may have been deleted, or it is not assigned to you any more.";
const changedMeanwhile = "Somebody else changed this order after you opened it, so nothing was saved. Reload the page to see it as it is now.";
const notCertain = "It is not certain that this went through. Reload the page to see how it stands now.";

/** What is wrong with single fields of a form, in sentences, by the field's name. */
export type FieldState = ActionState & { problems?: Record<string, string> };

/** A text, as a form sends it. */
const typedText = () => z.string().overwrite(formText).trim();
/** A written reason. */
const reasonText = (asked: string) => typedText().min(reasonLength.min, asked).max(reasonLength.max, `A reason may be up to ${reasonLength.max} characters.`);
/** Says `cannotBeSent` wherever a schema has no wording of its own, so none of Zod's technical messages reaches the screen. */
const otherwise = { error: () => cannotBeSent };
const firstProblem = (error: z.ZodError) => error.issues[0]?.message ?? cannotBeSent;
/** What is wrong with a form of a window: the first sentence, and each sentence again by the name of the field it is about, so that the window can mark it. */
function refused(error: z.ZodError): FieldState {
  const problems: Record<string, string> = {};
  for (const { path, message } of error.issues) if (message !== cannotBeSent) problems[String(path[0])] ??= message;
  return { error: firstProblem(error), ...(Object.keys(problems).length > 0 ? { problems } : {}) };
}

/** Runs a change. Undefined when the answer of the database was lost: the change may be made all the same. */
async function attempt<T>(change: () => Promise<T>): Promise<T | undefined> {
  try {
    return await change();
  } catch (error) {
    logFailure("An order could not be changed", error);
    return undefined;
  }
}

const logOrder = (staff: Staff, code: string, action: string, summary: string) => logActivity(getDb(), staff, `order.${action}`, summary, { type: "order", id: code });

/** The sentence for a change that was not made. Undefined when it was. */
function refusal(result: OrderChange | "forbidden" | undefined, same: string): string | undefined {
  if (result === undefined) return notCertain;
  if (result === "done") return undefined;
  return { same, changed: changedMeanwhile, unknown: notFound, forbidden: "Only the owner can do this." }[result];
}

/* -------------------------------------------------------------------------- */
/* Finding an order                                                            */
/* -------------------------------------------------------------------------- */

const searchSchema = z.object({ search: z.string().catch(""), view: z.enum(["list", "board"]).catch("list"), status: z.enum(["open", ...orderStatuses]).or(z.literal("")).catch("") });

/** Opens the list or the board with what was typed. The form sends `search`, `view` and `status`. An action, and not a form that opens an address: a name or a phone number would stand in it. */
export async function searchOrdersAction(formData: FormData): Promise<void> {
  const staff = await requireStaff();
  const { search, ...at } = searchSchema.parse(Object.fromEntries(formData));
  redirect(ordersHref({ ...at, sealed: sealSearch(search, staff.id) }));
}

/* -------------------------------------------------------------------------- */
/* Moving an order                                                             */
/* -------------------------------------------------------------------------- */

/**
 * What a move answers. When it was not made, `status` is where the order is
 * now, if that is known, so that a card can go to its right column. `why`:
 * - `reason`: a written reason is needed. Ask for it and send the move again.
 * - `approval`: the same, because the customer has not approved everything; `open` names what
 * - `moved`: somebody else moved it first
 * - `gone`: it is not there any more, or not assigned to this person
 * - `uncertain`: the answer of the database was lost
 * - `login`: the login has ended (`error` is `loginEnded`)
 */
export type MoveAnswer = { ok: true; status: OrderStatus; message: string } | { ok: false; why: "reason" | "approval" | "moved" | "gone" | "uncertain" | "login" | "request"; error: string; status?: OrderStatus; open?: ApprovalItem[] };

const moveSchema = z.object({ orderCode, from: z.enum(orderStatuses).optional(), to: z.enum(orderStatuses), reason: typedText().max(reasonLength.max).default("") });

async function move(input: z.input<typeof moveSchema>): Promise<MoveAnswer> {
  const staff = await requireStaff({ stay: true });
  if (!staff) return { ok: false, why: "login", error: loginEnded };
  const parsed = moveSchema.safeParse(input);
  if (!parsed.success) return { ok: false, why: "request", error: `Choose a status. A reason may be up to ${reasonLength.max} characters.` };
  const { orderCode: code, from, to, reason } = parsed.data;
  const result = await attempt(() => changeOrderStatus(getDb(), staff, code, to, reason, { from }));
  if (!result) return { ok: false, why: "uncertain", error: notCertain };
  const name = orderStatusDisplay[to].label;
  if (result === "done") {
    await logOrder(staff, code, "status", `Order ${code} moved to ${to}`);
    refresh();
    return { ok: true, status: to, message: `Moved to ${name}.` };
  }
  if (result === "unknown") return { ok: false, why: "gone", error: notFound };
  if (result === "reasonNeeded") return { ok: false, why: "reason", error: `Write a short reason, at least ${reasonLength.min} characters: it is needed when an order is cancelled, taken up again or moved back.`, ...(from ? { status: from } : {}) };
  if (result === "approvalNeeded") {
    const open = (await getOrder(getDb(), staff, code))?.approvals.filter((line) => !line.approved).map((line) => line.item) ?? [];
    return { ok: false, why: "approval", open, error: `The customer has not approved this yet: ${listItems(open)}. Record the approval first, or write a short reason why work begins without it.`, ...(from ? { status: from } : {}) };
  }
  // Somebody was there first. The second person is told who it was.
  const now = await lastMove(getDb(), staff, code);
  refresh();
  if (!now) return { ok: false, why: "gone", error: notFound };
  const place = orderStatusDisplay[now.status].label;
  const who = now.by && now.at ? `${now.by} moved it there on ${dateTime(now.at)}.` : "";
  if (result === "same") return { ok: false, why: "moved", status: now.status, error: `This order is in ${place} already. ${who}`.trim() };
  return { ok: false, why: "moved", status: now.status, error: `Your move was not made, because this order is in ${place} now. ${who}`.trim() };
}

/** Moves an order from the board: `{ orderCode, from, to, reason? }`, where `from` is the column the card was in. */
export async function moveOrderAction(input: { orderCode: string; from: OrderStatus; to: OrderStatus; reason?: string }): Promise<MoveAnswer> {
  return move(input);
}

/** Changes the status from the order's own page. The form sends `orderCode`, `status`, `reason`, and `from`, the status the page showed. A missing reason is a problem of its field. */
export async function changeStatusAction(formData: FormData): Promise<FieldState> {
  const { status, from, ...rest } = Object.fromEntries(formData) as Record<string, string>;
  const answer = await move({ ...(rest as { orderCode: string; reason?: string }), to: status as OrderStatus, from: (from || undefined) as OrderStatus | undefined });
  if (answer.ok) return { done: answer.message };
  return { error: answer.error, ...(answer.why === "reason" || answer.why === "approval" ? { problems: { reason: answer.error } } : {}) };
}

/* -------------------------------------------------------------------------- */
/* Price and approval                                                          */
/* -------------------------------------------------------------------------- */

const seenPrice = z.union([z.literal("").transform(() => null), z.string().regex(/^\d{1,10}$/).transform(Number)]);

/** Writes down the price agreed for the whole order. The form sends `orderCode`, `price` as it was typed (empty takes it out), and `seen`, the agreed price the page showed in digits, or empty. */
export async function setAgreedPriceAction(formData: FormData): Promise<FieldState> {
  const staff = await requireStaff({ stay: true });
  if (!staff) return { error: loginEnded };
  const parsed = z.object({ orderCode, price: z.string().max(40, priceProblem), seen: seenPrice }).safeParse(Object.fromEntries(formData), otherwise);
  if (!parsed.success) return refused(parsed.error);
  const { orderCode: code, seen } = parsed.data;
  const price = readRupees(parsed.data.price);
  if (price === undefined) return { error: priceProblem, problems: { price: priceProblem } };
  const error = refusal(await attempt(() => setAgreedPrice(getDb(), staff, code, price, seen)), price === null ? "There is no agreed price to take out." : "That is the agreed price already.");
  if (error) return { error };
  await logOrder(staff, code, "price", price === null ? `Took the agreed price out of order ${code}` : `Wrote down the agreed price of order ${code}`);
  refresh();
  return { done: price === null ? "The agreed price is taken out." : `Saved: ${rupees(price)} for the whole order. This price needs the customer's approval, also if an earlier one was approved.` };
}

const wrongStart = "Choose the day on which the work is to begin, or leave it empty.";
const ticked = z.array(z.enum(approvalItems)).min(1, "Tick at least one item first.").max(approvalItems.length);

/**
 * Writes down what the customer approved. The form sends `orderCode`, an
 * `item` for each tick, `how` (whatsapp, phone, inPerson), `on` (the day,
 * YYYY-MM-DD), `seen`, the agreed price the page showed in digits, or empty,
 * and with the start date, if it is known, `startOn`: the day on which the
 * work is to begin.
 */
export async function recordApprovalAction(formData: FormData): Promise<FieldState> {
  const staff = await requireStaff({ stay: true });
  if (!staff) return { error: loginEnded };
  const parsed = z
    .object({
      orderCode,
      item: ticked,
      how: z.enum(approvalWays, "Choose how the customer approved."),
      on: z.iso.date("Choose the day on which the customer approved.").refine((on) => on <= todayInIndia() && on >= "2020-01-01", "Choose the day on which the customer approved: today or an earlier one."),
      // A mistyped year would stand in the history for good.
      startOn: z.union([z.literal(""), z.iso.date(wrongStart).refine((day) => day >= "2020-01-01" && Number(day.slice(0, 4)) <= Number(todayInIndia().slice(0, 4)) + 5, wrongStart)]).default(""),
      seen: seenPrice,
    })
    .safeParse({ ...Object.fromEntries(formData), item: formData.getAll("item") }, otherwise);
  if (!parsed.success) return refused(parsed.error);
  const { orderCode: code, item: items, how, on, startOn, seen } = parsed.data;
  const result = await attempt(() => recordApproval(getDb(), staff, code, { items, how, on, seenPrice: seen, startOn: startOn || undefined }));
  if (result === "noPrice") return { error: "There is no price to approve yet. Write down the agreed price first, or take the tick off Price." };
  if (result === "changed") return { error: "The agreed price was changed after you opened this page, so nothing was saved. Reload the page and ask the customer about the price that stands there now." };
  if (!Array.isArray(result)) return { error: refusal(result, "This is recorded already. Reload the page to see it.") };
  await logOrder(staff, code, "approval", `Recorded the customer's approval for order ${code}: ${listItems(result)}`);
  refresh();
  const before = items.filter((item) => !result.includes(item));
  return { done: `Recorded: ${listItems(result)}.${before.length > 0 ? ` Approved already, and left as it was: ${listItems(before)}.` : ""}` };
}

/** Opens approved items again. The form sends `orderCode`, an `item` for each tick, and `reason`. */
export async function reopenApprovalAction(formData: FormData): Promise<FieldState> {
  const staff = await requireStaff({ stay: true });
  if (!staff) return { error: loginEnded };
  const parsed = z
    .object({ orderCode, item: ticked, reason: reasonText("Write a short reason why this is not approved any more.") })
    .safeParse({ ...Object.fromEntries(formData), item: formData.getAll("item") }, otherwise);
  if (!parsed.success) return refused(parsed.error);
  const { orderCode: code, item: items, reason } = parsed.data;
  const error = refusal(await attempt(() => reopenApproval(getDb(), staff, code, items, reason)), "None of these is approved, so there was nothing to open again.");
  if (error) return { error };
  await logOrder(staff, code, "approval", `Took back a recorded approval of order ${code}: ${listItems(items)}`);
  refresh();
  return { done: "Saved. These items have to be approved again." };
}

/* -------------------------------------------------------------------------- */
/* Notes, assignment, hold and address                                         */
/* -------------------------------------------------------------------------- */

/** Adds a staff note. The form sends `orderCode`, `body` and, if wanted, `followUpOn` (YYYY-MM-DD). */
export async function addNoteAction(formData: FormData): Promise<FieldState> {
  const staff = await requireStaff({ stay: true });
  if (!staff) return { error: loginEnded };
  const parsed = z
    .object({
      orderCode,
      body: typedText().min(1, "Write the note first.").max(2000, "A note may be up to 2,000 characters."),
      followUpOn: z.union([z.literal(""), z.iso.date("Choose the day to follow up on from the calendar.")]).refine((day) => !day || day >= todayInIndia(), "Choose today or a later date to follow up on.").default(""),
    })
    .safeParse(Object.fromEntries(formData), otherwise);
  if (!parsed.success) return refused(parsed.error);
  const added = await attempt(() => addOrderNote(getDb(), staff, parsed.data.orderCode, parsed.data.body, parsed.data.followUpOn || undefined));
  if (!added) return { error: added === undefined ? notCertain : notFound };
  refresh();
  return { done: "Note added." };
}

/** Marks a follow-up as done. The form sends `noteId`. */
export async function finishFollowUpAction(formData: FormData): Promise<ActionState> {
  const staff = await requireStaff({ stay: true });
  if (!staff) return { error: loginEnded };
  const noteId = z.uuid().safeParse(formData.get("noteId"));
  const done = noteId.success ? await attempt(() => finishFollowUp(getDb(), staff, noteId.data)) : false;
  if (!done) return { error: done === undefined ? notCertain : "That follow-up could not be found." };
  refresh();
  return { done: "Marked as done." };
}

/** Gives an order to somebody, or to no one. Only the owner may. The form sends `orderCode`, `staffId` (empty for no one) and `from`, the person the page showed (empty for no one). */
export async function assignAction(formData: FormData): Promise<ActionState> {
  const owner = await requireOwner({ stay: true });
  if (!owner) return { error: loginEnded };
  const person = z.union([z.literal("").transform(() => null), z.uuid()]);
  const parsed = z.object({ orderCode, staffId: person, from: person.optional() }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: cannotBeSent };
  const { orderCode: code, staffId, from } = parsed.data;
  const result = await attempt(() => assignOrder(getDb(), owner, code, staffId, { from }));
  if (result === "person") return { error: "That account is switched off, or is not there any more. Choose somebody else." };
  const error = refusal(result, "The order is assigned like that already.");
  if (error) return { error };
  await logOrder(owner, code, "assign", `Order ${code} assigned`);
  refresh();
  return { done: "Saved." };
}

/** Puts an order on hold, so that nothing of it is deleted. Only the owner may. The form sends `orderCode` and `reason`. */
export async function setHoldAction(formData: FormData): Promise<FieldState> {
  const owner = await requireOwner({ stay: true });
  if (!owner) return { error: loginEnded };
  const parsed = z.object({ orderCode, reason: reasonText("Write a short reason for the hold.") }).safeParse(Object.fromEntries(formData), otherwise);
  if (!parsed.success) return refused(parsed.error);
  const { orderCode: code, reason } = parsed.data;
  const result = await attempt(() => setHold(getDb(), owner, code, reason));
  const error = result === "changed" ? "This order is on hold already. Reload the page to see why." : refusal(result, "");
  if (error) return { error };
  await logOrder(owner, code, "hold", `Put order ${code} on hold`);
  refresh();
  return { done: "On hold. Nothing of this order is deleted until you lift the hold." };
}

/** Lifts a hold. Only the owner may. The form sends `orderCode`, `reason`, and `seen`, the reason of the hold as the page showed it. */
export async function liftHoldAction(formData: FormData): Promise<FieldState> {
  const owner = await requireOwner({ stay: true });
  if (!owner) return { error: loginEnded };
  const parsed = z.object({ orderCode, reason: reasonText("Write a short reason why the hold is lifted."), seen: z.string().max(2 * reasonLength.max) }).safeParse(Object.fromEntries(formData), otherwise);
  if (!parsed.success) return refused(parsed.error);
  const { orderCode: code, reason, seen } = parsed.data;
  const error = refusal(await attempt(() => liftHold(getDb(), owner, code, reason, seen)), "This order is not on hold any more.");
  if (error) return { error };
  await logOrder(owner, code, "hold", `Lifted the hold on order ${code}`);
  refresh();
  return { done: "The hold is lifted. The order's data is deleted by the usual rules again." };
}

const lookBelow = "Some fields need another look. Each one is marked below.";

/** Fills in the address of an order that was added by hand without one. Only the owner may, and only once. The form sends `orderCode`, `addressLine1`, `addressLine2`, `city`, `state` and `pincode`. */
export async function completeAddressAction(formData: FormData): Promise<FieldState> {
  const owner = await requireOwner({ stay: true });
  if (!owner) return { error: loginEnded };
  const raw = formTexts(formData);
  const code = orderCode.safeParse(raw.orderCode);
  if (!code.success) return { error: cannotBeSent };
  const checked = checkAddress(raw, todayInIndia());
  if (!checked.ok) return { error: lookBelow, problems: checked.problems };
  const error = refusal(await attempt(() => completeAddress(getDb(), owner, code.data, checked.address)), "This order has an address already. It can be filled in only once: write a change in a note.");
  if (error) return { error };
  await logOrder(owner, code.data, "address", `Completed the address of order ${code.data}`);
  refresh();
  return { done: "Address saved." };
}

/* -------------------------------------------------------------------------- */
/* An order added by hand                                                      */
/* -------------------------------------------------------------------------- */

/** The questions and the sizes and options of a piece, for the form. `id` is its reference, such as DP001, and null for a custom piece. `name` is how the order will call it. */
export type ManualPiece = { id: string | null; product: string; name: string; fields: CatalogueField[]; variants: CatalogueVariant[] };

/** What to ask about the chosen piece: `{ product }` is its address part in the shop, or empty for a custom piece. Nothing when it is not in the shop any more, or the login has ended. */
export async function manualPieceAction(input: { product: string }): Promise<ManualPiece | null> {
  const owner = await requireOwner({ stay: true });
  const parsed = z.object({ product: z.string().max(200) }).safeParse(input);
  if (!owner || !parsed.success) return null;
  return pieceOf(parsed.data.product);
}

async function pieceOf(slug: string): Promise<ManualPiece | null> {
  if (!slug) return { id: null, product: "", name: translationFiles.en.order.custom.product, fields: manualQuestions(customOrderFields()), variants: [] };
  const product = await getCatalogueProduct(slug);
  return product ? { id: product.id, product: product.slug, name: product.name.en, fields: manualQuestions(product.fields), variants: product.variants } : null;
}

/** Opens the page of an order that was just added. */
function openAdded(code: string, query = ""): never {
  // So that the list and the board the browser kept do not lack the new order.
  refresh();
  redirect(`/studio/orders/${code}${query}`);
}

/**
 * Saves an order that came by WhatsApp, phone or a visit, and opens its page.
 * Only the owner may. The names of the form's fields are in manual.ts. Nothing
 * is sent to the customer. A form that is sent again after its answer was lost
 * opens the order that it saved the first time, with `?saved=before` in the
 * address, for the page to say so.
 */
export async function createManualOrderAction(formData: FormData): Promise<FieldState> {
  const owner = await requireOwner({ stay: true });
  if (!owner) return { error: loginEnded };
  const raw = formTexts(formData);
  const once = z.uuid().safeParse(raw.orderId);
  if (!once.success) return { error: cannotBeSent };
  // Asked first, so that nothing is checked, and no photo is stored, for an order that is there.
  const before = await attempt(() => savedBefore(getDb(), owner, once.data));
  if (before === undefined) return { error: manualNotCertain };
  if (before === "other") return { error: cannotBeSent };
  if (before) return openAdded(before.orderCode, "?saved=before");
  const piece = await pieceOf(raw.product ?? "");
  if (!piece) return { error: "This piece is not in the shop any more. Choose another, or describe it as a custom piece." };
  const checked = checkManualOrder(raw, { custom: !piece.id, fields: piece.fields, variants: piece.variants }, todayInIndia());
  if (!checked.ok) return { error: lookBelow, problems: checked.problems };
  const read = await readPhotos(formData);
  if (!read.ok) {
    const { problem } = read;
    if (problem.kind === "tooManyPhotos") return { error: "Add up to 3 photos." };
    return { error: problem.kind === "photoSize" ? `${problem.name} is larger than 3 MB. Choose a smaller picture.` : `${problem.name} is not a JPG, PNG or WebP picture. Choose another.` };
  }
  const { photos } = read;
  const { channel, consentNote, agreedPriceInr, ...order } = checked.order;
  const variant = piece.variants.find((item) => item.id === order.variantId);
  const saved = await attempt(async () => {
    if (photos.length > 0 && !(await customerPhotosFit(getDb(), photoBytes(photos)))) return "full" as const;
    const code = await saveManualOrder(getDb(), { ...order, productId: piece.id, productName: piece.name, variantName: variant?.name.en, locale: "en", photos }, { by: owner, id: once.data, channel, consentNote, agreedPriceInr });
    return code && { code };
  });
  if (saved === "full") return { error: "There is no room left for these photos: all files together have reached 300 MB. Take the photos out to save the order, or delete files that are not needed any more." };
  if (!saved) return { error: manualNotCertain };
  return openAdded(saved.code);
}

/* -------------------------------------------------------------------------- */
/* The export                                                                  */
/* -------------------------------------------------------------------------- */

/** How many orders a choice leaves, for the window before the download: `{ from, to, status }`, each of them may be empty. `most` is the most that one file holds; the newest are taken. */
export async function exportCountAction(input: { from: string; to: string; status: string }): Promise<{ ok: true; total: number; most: number } | { ok: false; error: string }> {
  const owner = await requireOwner({ stay: true });
  if (!owner) return { ok: false, error: loginEnded };
  const parsed = exportFilterSchema.safeParse(input, otherwise);
  if (!parsed.success) return { ok: false, error: firstProblem(parsed.error) };
  const total = await attempt(() => countForExport(getDb(), owner, parsed.data));
  return total === undefined ? { ok: false, error: "The orders could not be counted just now. Please try again." } : { ok: true, total, most: exportMost };
}
