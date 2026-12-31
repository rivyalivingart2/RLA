import { z } from "zod";
import type { OrderAnswer } from "../../db/schema";
import type { CatalogueField } from "../products/types";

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

const baseSchema = (today: string) =>
  z.object({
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
    consent: z.literal("yes", "consent"),
  });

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
};

export type OrderCheck = { ok: true; order: OrderDetails } | { ok: false; problems: Record<string, OrderProblem> };

/**
 * Questions the catalogue asks that the order form already covers: the
 * delivery step asks for the full address and the date needed.
 */
const coveredByForm = new Set(["city", "timing"]);

/** The questions of a product that its order form shows. */
export function orderQuestions<F extends { key: string }>(fields: F[]): F[] {
  return fields.filter((field) => !coveredByForm.has(field.key));
}

/** The form's name for a product question. */
export const answerName = (key: string) => `answer.${key}`;

/** True when a question applies, given the answers so far. */
export function isAsked(field: CatalogueField, raw: Record<string, string>): boolean {
  return !field.visibleWhen || raw[answerName(field.visibleWhen.field)] === field.visibleWhen.value;
}

/**
 * Checks everything a customer typed, against the fixed rules and the
 * product's own questions. `today` is the current date in India (YYYY-MM-DD).
 * Runs on the server for every order; nothing is saved unless it passes.
 */
export function checkOrder(raw: Record<string, string>, fields: CatalogueField[], today: string): OrderCheck {
  const problems: Record<string, OrderProblem> = {};
  const base = baseSchema(today).safeParse({
    name: raw.name ?? "",
    phone: raw.phone ?? "",
    email: (raw.email ?? "").trim(),
    addressLine1: raw.addressLine1 ?? "",
    addressLine2: raw.addressLine2 ?? "",
    city: raw.city ?? "",
    state: raw.state ?? "",
    pincode: raw.pincode ?? "",
    notes: raw.notes ?? "",
    neededBy: raw.neededBy ?? "",
    consent: raw.consent ?? "",
  });
  if (!base.success) {
    for (const issue of base.error.issues) {
      const name = String(issue.path[0]);
      problems[name] ??= issue.message as OrderProblem;
    }
  }

  const answers: OrderAnswer[] = [];
  let quantity = 1;
  for (const field of orderQuestions(fields)) {
    if (!isAsked(field, raw)) continue;
    const name = answerName(field.key);
    const value = (raw[name] ?? "").trim();
    if (!value) {
      if (field.required) problems[name] = "required";
      continue;
    }
    if (field.type === "number") {
      const number = Number(value);
      if (!/^\d+$/.test(value) || number < (field.min ?? 1) || number > (field.max ?? 500)) problems[name] = "number";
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

  if (!base.success || Object.keys(problems).length > 0) return { ok: false, problems };
  const { consent: _consent, email, neededBy, ...rest } = base.data;
  void _consent;
  return { ok: true, order: { ...rest, email: email || undefined, neededBy: neededBy || undefined, quantity, answers } };
}

/** Today's date in India, as YYYY-MM-DD: "not in the past" is judged where the studio is. */
export function todayInIndia(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(now);
}
