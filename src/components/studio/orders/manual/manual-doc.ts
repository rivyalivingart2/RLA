/*
 * What the form for an order added by hand knows without being drawn. What is
 * checked, and every sentence about it, is in features/orders/manual.ts.
 */
import { priceWords, readRupees } from "@/features/orders/agreed";
import { askedQuestions } from "@/features/orders/asked";
import { customPieceInWords } from "@/features/orders/manual";
import { answerName, variantField } from "@/features/orders/schema";
import type { CatalogueField } from "@/features/products/types";

/** A piece of the shop to choose from. `id` is its reference, such as DP001, `product` the address part the server knows it by, and `price` what the website says it costs. */
export type Piece = { id: string; product: string; name: string; price: string };

/**
 * The one-time id of a form, by which it can never add its order twice. The
 * page brings one along. Each further empty form of the same visit gets the
 * one after it (`round` counts them), because the first may be used by then.
 */
export const onceFor = (orderId: string, round: number): string => orderId.slice(0, -4) + ((parseInt(orderId.slice(-4), 16) + round) % 0x10000).toString(16).padStart(4, "0");

/** The questions as Studio asks them: a custom piece is described first, in plainer words than the website uses for a visitor. What is saved are the website's own questions. */
const studioWords: Record<string, string> = { [customPieceInWords]: "Describe the piece", kind: "Kind of piece" };
export const customFirst = (fields: CatalogueField[]): CatalogueField[] => [...fields].sort((a, b) => Number(b.key === customPieceInWords) - Number(a.key === customPieceInWords));
export const questionLabel = (field: CatalogueField, custom: boolean): string => (custom && studioWords[field.key]) || field.label.en;

/** The fixed fields of the form by their names, in the order they stand. The questions of the piece come between the two parts. */
const before = { name: "Name", phone: "Phone", email: "Email", channel: "How the order came", consentNote: "How the customer agreed", product: "The piece", [variantField]: "Size or option" };
const after = { quantity: "Number of pieces", agreedPrice: "Agreed price", neededBy: "Needed by", notes: "Notes", addressLine1: "Address", addressLine2: "Area or landmark", city: "City", pincode: "PIN code", state: "State" };

/** What needs another look, in the order of the form, each with the label of its field. Without a label it is about a field that this page does not know of, and then only its sentence can be said. */
export function problemList(problems: Record<string, string>, fields: CatalogueField[], custom: boolean): { name: string; label?: string; text: string }[] {
  const labels = { ...before, ...Object.fromEntries(fields.map((field) => [answerName(field.key), questionLabel(field, custom)])), ...after };
  const known = Object.entries(labels).flatMap(([name, label]) => (problems[name] ? [{ name, label, text: problems[name] }] : []));
  const unknown = Object.entries(problems).flatMap(([name, text]) => (name in labels ? [] : [{ name, text }]));
  return [...known, ...unknown];
}

/** The questions that apply, given the answers so far. */
export const questionsNow = (fields: CatalogueField[], answerOf: (name: string) => string): CatalogueField[] => askedQuestions(fields, (key) => answerOf(answerName(key)));

/** The price as it was understood, "That is ₹12,500 for all 2 pieces.", where a zero too many is easy to see. Nothing while it cannot be read. */
export function priceRead(typed: string, quantity: string): string | undefined {
  const price = readRupees(typed);
  const pieces = /^\d{1,3}$/.test(quantity.trim()) ? Number(quantity) : 1;
  return price ? `That is ${priceWords({ priceInr: null, agreedPriceInr: price, quantity: Math.max(1, pieces) }).agreed}.` : undefined;
}
