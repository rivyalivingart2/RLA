import { z } from "zod";
import type { OrderChannel } from "../../db/schema";
import type { CatalogueField } from "../products/types";
import { agreedPriceMost, readRupees, rupees } from "./agreed";
import {
  answerName,
  checkAnswers,
  checkVariant,
  detailRules,
  numberRange,
  orderLimits,
  orderQuestions,
  problemsOf,
  quantityRange,
  typedFor,
  variantField,
  type OrderDetails,
  type OrderProblem,
} from "./schema";
import { channelNames } from "./status";

/*
 * An order the owner adds by hand, because it came by WhatsApp, by phone or
 * with a visit. What is filled in goes by the same rules as the order form of
 * the website; only the customer's name and phone number, how the order came
 * and how the customer agreed must be there. Nothing here needs the server.
 *
 * The form's fields have the same names as on the website: name, phone, email,
 * addressLine1, addressLine2, city, state, pincode, neededBy, notes, `variant`,
 * `answer.<key>`, and files as `photos`. Besides them: `product` (the address
 * part of the piece, or empty for a custom piece), `quantity`, `agreedPrice`
 * (for the whole order), `channel`, `consentNote`, and `orderId`: a one-time
 * UUID, a new one for each empty form. It becomes the id of the order, so the
 * form can be sent again without adding the order twice.
 */

export const manualLimits = { consentNote: 300, photos: orderLimits.photos, photoBytes: orderLimits.photoBytes } as const;

/** What to ask about a piece here: its own questions, without those the form has a field of its own for (address, date, number of pieces). */
export const manualQuestions = <F extends { key: string }>(fields: F[]): F[] => orderQuestions(fields).filter((field) => field.key !== "quantity");

/** The one question about a custom piece that must be answered: what it is, in words. Its key among `customOrderFields()`. */
export const customPieceInWords = "idea";

/** What to say of a price that cannot be read (`readRupees`). */
export const priceProblem = `Write the price in whole rupees, from ${rupees(1)} to ${rupees(agreedPriceMost)}, or leave it empty.`;

/** What to say when no answer came back after the order was sent. Sending it again is safe (`orderId`). */
export const manualNotCertain = "It is not certain that this order was saved. Press \"Save the order\" again: if it was saved already, it opens, and nothing is added twice. What you typed is still here.";

const addressParts = ["addressLine1", "addressLine2", "city", "state", "pincode"] as const;
type Address = Pick<OrderDetails, (typeof addressParts)[number]>;
const noAddress: Address = { addressLine1: "", addressLine2: "", city: "", state: "", pincode: "" };

/** What is wrong with a field, in a sentence for Studio. `mayBeEmpty`: the address may be left out as a whole. */
function sentence(name: string, problem: OrderProblem, field?: CatalogueField, mayBeEmpty = false): string {
  if (problem === "required") {
    const missing: Record<string, string> = {
      name: "Write the customer's name.",
      phone: "Write the customer's phone number.",
      channel: "Choose how the order came.",
      consentNote: "Write how the customer agreed to their details being kept.",
      [answerName(customPieceInWords)]: "Describe the piece in a few words.",
    };
    if (name in missing) return missing[name];
    return (addressParts as readonly string[]).includes(name) && mayBeEmpty ? "Fill in the whole address, or leave all of it empty." : "Please fill this in.";
  }
  const { min, max } = name === "quantity" || !field ? quantityRange : numberRange(field);
  return {
    tooShort: "This is too short.",
    tooLong: "This is too long. Please shorten it.",
    phone: "Write a phone number of 10 to 15 digits.",
    email: "Write an email address like name@example.com, or leave it empty.",
    pincode: "Write the 6-digit PIN code.",
    number: `Write a whole number from ${min} to ${max.toLocaleString("en-IN")}.`,
    choice: "Choose one of the options, or leave it open.",
    datePast: "Choose today or a later date, or leave it empty.",
    consent: "Write how the customer agreed to their details being kept.",
  }[problem];
}

const inSentences = (problems: Record<string, OrderProblem>, fields: CatalogueField[] = [], mayBeEmpty = false) =>
  Object.fromEntries(Object.entries(problems).map(([name, problem]) => [name, sentence(name, problem, fields.find((field) => answerName(field.key) === name), mayBeEmpty)]));

/**
 * Checks an address: all of it, by the rules of the website's form. With
 * `mayBeEmpty` it may also be left out as a whole. What is wrong comes back in
 * sentences, by the form's field name.
 */
export function checkAddress(raw: Record<string, string>, today: string, mayBeEmpty = false): { ok: true; address: Address } | { ok: false; problems: Record<string, string> } {
  if (mayBeEmpty && addressParts.every((name) => !(raw[name] ?? "").trim())) return { ok: true, address: noAddress };
  const { addressLine1, addressLine2, city, state, pincode } = detailRules(today);
  const rules = z.object({ addressLine1, addressLine2, city, state, pincode });
  const checked = rules.safeParse(typedFor(raw, rules.shape));
  return checked.success ? { ok: true, address: checked.data } : { ok: false, problems: inSentences(problemsOf(checked.error), [], mayBeEmpty) };
}

/** What is known of an order that was added by hand, beside the same details as of any other. The price is for the whole order. */
export type ManualOrder = OrderDetails & { channel: OrderChannel; consentNote: string; agreedPriceInr: number | null };
export type ManualOrderCheck = { ok: true; order: ManualOrder } | { ok: false; problems: Record<string, string> };

/**
 * Checks an order that is added by hand. `piece` holds the questions and the
 * sizes and options of the chosen product, or for a custom piece the questions
 * of `customOrderFields()` and no variants. `today` is the date in India.
 */
export function checkManualOrder(raw: Record<string, string>, piece: { custom: boolean; fields: CatalogueField[]; variants: { id: string }[] }, today: string): ManualOrderCheck {
  const { name, phone, email, notes, neededBy } = detailRules(today);
  const rules = z.object({
    name,
    phone,
    email,
    notes,
    neededBy,
    channel: z.string().min(1, "required").pipe(z.enum(Object.keys(channelNames) as [OrderChannel, ...OrderChannel[]], "required")),
    consentNote: z.string().trim().min(1, "required").min(3, "tooShort").max(manualLimits.consentNote, "tooLong"),
  });
  const base = rules.safeParse(typedFor(raw, rules.shape));
  const address = checkAddress(raw, today, true);
  const { variantId, problem } = checkVariant(raw, piece.variants, false);
  const questions = manualQuestions(piece.fields);
  const { problems: wrongAnswers, answers } = checkAnswers(raw, questions, (field) => piece.custom && field.key === customPieceInWords);

  const pieces = (raw.quantity ?? "").trim() || "1";
  const quantity = /^\d{1,4}$/.test(pieces) ? Number(pieces) : 0;
  const agreedPriceInr = readRupees(raw.agreedPrice ?? "");
  const problems: Record<string, string> = {
    ...inSentences({ ...(base.success ? {} : problemsOf(base.error)), ...(problem ? { [variantField]: problem } : {}), ...wrongAnswers, ...(quantity < quantityRange.min || quantity > quantityRange.max ? { quantity: "number" as const } : {}) }, questions),
    ...(address.ok ? {} : address.problems),
    ...(agreedPriceInr === undefined ? { agreedPrice: priceProblem } : {}),
  };
  if (!base.success || !address.ok || agreedPriceInr === undefined || Object.keys(problems).length > 0) return { ok: false, problems };
  const { email: mail, neededBy: day, ...rest } = base.data;
  return { ok: true, order: { ...rest, ...address.address, email: mail || undefined, neededBy: day || undefined, quantity, answers, agreedPriceInr, ...(variantId ? { variantId } : {}) } };
}
