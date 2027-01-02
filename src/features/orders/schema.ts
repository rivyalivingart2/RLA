import { z } from "zod";
import type { OrderAnswer } from "../../db/schema";
import type { CatalogueField } from "../products/types";
import { askedQuestions } from "./asked";

/** "Not in the past" is judged where the studio is. */
export { todayInIndia } from "../../lib/today";

/** The limits of section 6 of docs/PLAN.md. Change a limit here and nowhere else. */
export const orderLimits = {
  notes: 1200,
  answer: 240,
  photos: 3,
  /** Largest reference photo accepted, before it is made smaller. */
  photoBytes: 3 * 1024 * 1024,
  attemptsPerHour: 6,
} as const;

/** What can be wrong with one answer. The form shows the sentence for it from the dictionary. */
export type OrderProblem = "required" | "tooShort" | "tooLong" | "phone" | "email" | "pincode" | "number" | "choice" | "datePast" | "consent";

const line = (min: number, max: number) => z.string().trim().min(1, "required").min(min, "tooShort").max(max, "tooLong");

/** Digits only. A 10-digit number is taken to be Indian and gets 91 in front. */
export function normalizePhone(value: string): string {
  const digits = value.replace(/\D/g, "").replace(/^0+/, "");
  return digits.length === 10 ? `91${digits}` : digits;
}

/** The fixed rules, field by field: everything that is not a question of the product. An order added by hand goes by the same ones (manual.ts). */
export const detailRules = (today: string) => ({
  name: line(2, 100),
  phone: z.string().trim().min(1, "required").transform(normalizePhone).pipe(z.string().regex(/^\d{10,15}$/, "phone")),
  email: z.union([z.literal(""), z.email("email").max(180, "tooLong")]),
  addressLine1: line(3, 200),
  addressLine2: z.string().trim().max(200, "tooLong"),
  city: line(2, 80),
  state: line(2, 80),
  pincode: z.string().trim().min(1, "required").regex(/^\d{6}$/, "pincode"),
  notes: z.string().trim().max(orderLimits.notes, "tooLong"),
  neededBy: z.union([z.literal(""), z.iso.date("datePast").refine((date) => date >= today, "datePast")]),
});

const baseSchema = (today: string) => z.object({ ...detailRules(today), consent: z.literal("yes", "consent") });

/** The parts of a form that a set of rules is about, as they were typed. What the form did not send is empty. */
export const typedFor = <Rules extends Record<string, unknown>>(raw: Record<string, string>, rules: Rules) =>
  Object.fromEntries(Object.keys(rules).map((name) => [name, name === "email" ? (raw[name] ?? "").trim() : (raw[name] ?? "")]));

/** What is wrong, by the form's field name: the first problem of each. */
export function problemsOf(error: z.ZodError): Record<string, OrderProblem> {
  const problems: Record<string, OrderProblem> = {};
  for (const issue of error.issues) problems[String(issue.path[0])] ??= issue.message as OrderProblem;
  return problems;
}

export type OrderDetails = {
  name: string;
  phone: string;
  email?: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  state: string;
  pincode: string;
  notes: string;
  /** YYYY-MM-DD */
  neededBy?: string;
  quantity: number;
  /** The product's own questions and their answers, in English, for Studio and the WhatsApp message. */
  answers: OrderAnswer[];
  /** The id of the size or option chosen, for a product that has variants. */
  variantId?: string;
};

export type OrderCheck = { ok: true; order: OrderDetails } | { ok: false; problems: Record<string, OrderProblem> };

/**
 * Questions the catalogue asks that the order form already covers: the
 * delivery step asks for the full address and the date needed.
 */
export const coveredByForm = new Set(["city", "timing"]);

/** The questions of a product that its order form shows. */
export function orderQuestions<F extends { key: string }>(fields: F[]): F[] {
  return fields.filter((field) => !coveredByForm.has(field.key));
}

/** The form's name for a product question. */
export const answerName = (key: string) => `answer.${key}`;

/** The form's name for the choice of size or option. Its value is the variant's id. */
export const variantField = "variant";

/**
 * The form's name for the list of questions it showed: their short names with
 * a space between. A product can change in Studio while a form is open, and
 * this tells what the customer could see.
 */
export const shownField = "shown";

/** The smallest and largest answer to a number question whose own limits are left empty. */
export const numberDefaults = { min: 1, max: 500 } as const;

/** An order holds 1 to 500 pieces, whatever a product's quantity question allows. */
export const quantityRange = { min: 1, max: 500 } as const;

/** The limits that really apply to the answer of a number question. When `min` is above `max`, no answer is accepted. */
export function numberRange(field: { key: string; min?: number; max?: number }): { min: number; max: number } {
  const { min = numberDefaults.min, max = numberDefaults.max } = field;
  return field.key === "quantity" ? { min: Math.max(min, quantityRange.min), max: Math.min(max, quantityRange.max) } : { min, max };
}

/**
 * Checks the answers to a product's own questions. Only the questions that
 * apply are looked at (`askedQuestions`). `needed` says which of them must be
 * answered; what is answered goes by the question's own rules in any case.
 */
export function checkAnswers(raw: Record<string, string>, fields: CatalogueField[], needed: (field: CatalogueField) => boolean = (field) => field.required) {
  const problems: Record<string, OrderProblem> = {};
  const answers: OrderAnswer[] = [];
  let quantity = 1;
  for (const field of askedQuestions(orderQuestions(fields), (key) => raw[answerName(key)])) {
    const name = answerName(field.key);
    const value = (raw[name] ?? "").trim();
    if (!value) {
      if (needed(field)) problems[name] = "required";
      continue;
    }
    if (field.type === "number") {
      const number = Number(value);
      const { min, max } = numberRange(field);
      if (!/^\d+$/.test(value) || number < min || number > max) problems[name] = "number";
      else if (field.key === "quantity") quantity = number;
      else answers.push({ question: field.label.en, answer: value });
    } else if (field.type === "select") {
      const option = field.options.find((candidate) => candidate.value === value);
      if (!option) problems[name] = "choice";
      else answers.push({ question: field.label.en, answer: option.label.en });
    } else if (value.length > (field.maxLength ?? orderLimits.answer)) {
      problems[name] = "tooLong";
    } else {
      answers.push({ question: field.label.en, answer: value });
    }
  }
  return { problems, answers, quantity };
}

/** The size or option that was chosen. A product that has any is ordered as one of them, unless it may be left open (`needed` false). */
export function checkVariant(raw: Record<string, string>, variants: { id: string }[], needed = true): { variantId?: string; problem?: OrderProblem } {
  const chosen = (raw[variantField] ?? "").trim();
  if (variants.length === 0 || (!chosen && !needed)) return {};
  if (!chosen) return { problem: "required" };
  return variants.some((variant) => variant.id === chosen) ? { variantId: chosen } : { problem: "choice" };
}

/**
 * Checks everything a customer typed, against the fixed rules, the product's
 * own questions and, for a product that has them, its sizes and options
 * (`variants`). `today` is the current date in India (YYYY-MM-DD).
 * Runs on the server for every order; nothing is saved unless it passes.
 */
export function checkOrder(raw: Record<string, string>, fields: CatalogueField[], today: string, variants: { id: string }[] = []): OrderCheck {
  const schema = baseSchema(today);
  const base = schema.safeParse(typedFor(raw, schema.shape));
  const { variantId, problem } = checkVariant(raw, variants);
  const { problems: wrongAnswers, answers, quantity } = checkAnswers(raw, fields);
  const problems = { ...(base.success ? {} : problemsOf(base.error)), ...(problem ? { [variantField]: problem } : {}), ...wrongAnswers };

  if (!base.success || Object.keys(problems).length > 0) return { ok: false, problems };
  const { consent: _consent, email, neededBy, ...rest } = base.data;
  void _consent;
  return { ok: true, order: { ...rest, email: email || undefined, neededBy: neededBy || undefined, quantity, answers, ...(variantId ? { variantId } : {}) } };
}

/**
 * True when a problem is about something the customer's form never showed: the
 * product got its first sizes or a new question while the form was open. The
 * form cannot point such a problem out, so it has to be loaded again.
 */
export function asksSomethingNew(raw: Record<string, string>, problems: Record<string, OrderProblem>): boolean {
  if (problems[variantField] && raw[variantField] === undefined) return true;
  if (raw[shownField] === undefined) return false;
  const shown = new Set(raw[shownField].split(" ").map(answerName));
  return Object.keys(problems).some((name) => name.startsWith(answerName("")) && !shown.has(name));
}
