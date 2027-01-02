import type { ReactNode } from "react";
import type { Question } from "@/components/studio/confirm-dialog";
import { calendarDate, counted } from "@/components/studio/format";
import type { CustomerLine } from "@/features/orders/privacy";
import { orderStatusDisplay } from "@/features/orders/status";
import { todayInIndia } from "@/lib/today";

/* What the page on customers' data says before and after a deletion. */

/** The most orders of one press, so that the question can name each of them. The server takes more. */
export const tickedAtOnce = 20;

/** Everything that an order takes with it. */
export const everything = "name, phone, email, address, answers, notes, photos and history";

/** "Goes: the whole order, with 2 photos and 1 staff note." */
export function goesWith(what: "order" | "photos", { photos, notes }: { photos: number; notes: number }): string {
  if (what === "photos") return `Goes: ${counted(photos, "photo", "photos")}.`;
  const also = [photos > 0 ? counted(photos, "photo", "photos") : "", notes > 0 ? counted(notes, "staff note", "staff notes") : ""].filter(Boolean);
  return `Goes: the whole order${also.length > 0 ? `, with ${also.join(" and ")}` : ""}.`;
}

/** "Delete the photos of 2 orders" */
export const deleteLabel = (what: "order" | "photos", count: number): string => (what === "photos" ? `Delete the photos of ${counted(count, "order", "orders")}` : `Delete ${counted(count, "whole order", "whole orders")}`);

/** True when a line of the search can be ticked. */
export const canGo = (line: CustomerLine, what: "order" | "photos"): boolean => line.stopped === null && (what === "order" || line.photos > 0);

/** How an order of the search stands, and what has to be done first when that stops its deletion. */
export function standsNow({ status, stopped, holdReason, closedAt }: CustomerLine): string {
  const { label } = orderStatusDisplay[status];
  if (stopped === "open") return `${label}. An open order is never deleted. Deliver or cancel it first.`;
  if (stopped === "held") return `On hold: ${withEnd(holdReason ?? "")} Lift the hold on the order's own page first.`;
  return closedAt ? `${label} on ${calendarDate(todayInIndia(closedAt))}.` : `${label}.`;
}
/** Words somebody typed, ended as a sentence. */
const withEnd = (text: string) => (/[.!?]$/.test(text.trim()) ? text.trim() : `${text.trim()}.`);

/** How long an order would stay if nobody had asked. */
export const standsUntil = (day: string): string => `Without the request it is kept until ${calendarDate(day)}.`;

/** The day by which a request should be done: 30 days after it. */
export function finishBy(askedOn: string): string {
  const last = new Date(`${askedOn}T00:00:00Z`);
  last.setUTCDate(last.getUTCDate() + 30);
  return calendarDate(last.toISOString().slice(0, 10));
}

/** Said of an order that cannot go yet. Nothing else would remember the request until it can. */
export const noteTheRequest = "Until then, write the request in a note on the order's own page, with a follow-up date, so that it is not forgotten.";

/** What was searched for, first; then what has only the same phone or email. Each newest first, as the search brings them. */
export const directFirst = (lines: CustomerLine[]): CustomerLine[] => [...lines].sort((one, other) => Number(other.direct) - Number(one.direct));

const sameName = (name: string) => name.trim().replace(/\s+/g, " ").toLowerCase();

/** What to say beside a tick while it is not sure that the order belongs to the person who asked. Families order with one phone. Null when there is no doubt. */
export function lookAtTheName(line: CustomerLine, lines: CustomerLine[]): string | null {
  if (!line.direct) return "Found by the same phone or email. Look at the name before you tick it.";
  return new Set(lines.map((other) => sameName(other.customerName))).size > 1 ? "These orders carry more than one name. Look at the name before you tick it." : null;
}

/** What is wrong with the day of a request, or undefined. The server looks again by the same rule (deleteOnRequestAction): a year that was mistyped would stand in the log for good. */
export function askedOnProblem(askedOn: string, today: string): string | undefined {
  if (!askedOn) return "Choose the day on which the customer asked.";
  return askedOn > today || askedOn < yearBefore(today) ? "Choose today, or a day within the last year." : undefined;
}
/** The same day a year earlier, YYYY-MM-DD. */
export const yearBefore = (day: string): string => `${Number(day.slice(0, 4)) - 1}${day.slice(4)}`;

/** An order as the question names it. The name and the piece are there for the eye: an ID alone does not show that the wrong customer is ticked. */
export type Ticked = { orderCode: string; customer: string; piece: string; photos: number };

/** A sentence of the server, none of its order IDs broken over two lines. */
export const withWholeIds = (text: string): ReactNode => text.split(/(RLA-\w{5}-\w{5})/).map((part, index) => (index % 2 === 1 ? <span key={index} className="whitespace-nowrap">{part}</span> : part));

/** The orders in a sentence, no ID broken over two lines: "A (Test Customer One, Name Plate), B (...) and C (...)". */
const named = (orders: Ticked[]): ReactNode =>
  orders.map(({ orderCode, customer, piece }, index) => (
    <span key={orderCode}>
      {index === 0 ? null : index === orders.length - 1 ? " and " : ", "}
      <span className="whitespace-nowrap">{orderCode}</span> ({customer}, {piece})
    </span>
  ));

/**
 * The question before a deletion: which orders of whom, what goes of them, and
 * what the activity log keeps. `askedOn` is the day on which the customer asked.
 */
export function deletionQuestion(what: "order" | "photos", ticked: Ticked[], askedOn?: string): Question {
  const one = ticked.length === 1;
  const codes = named(ticked);
  const asked = askedOn ? ` The customer asked for it on ${calendarDate(askedOn)}.` : "";
  const photos = ticked.reduce((sum, order) => sum + order.photos, 0);
  if (what === "photos") {
    return {
      title: `${deleteLabel(what, ticked.length)} for good?`,
      text: (
        <>
          {codes}: {counted(photos, "reference photo goes", "reference photos go")}. {one ? "The order stays" : "The orders stay"}.{asked} The activity log notes it with your name. This cannot be undone. If you still need a photo, save it first.
        </>
      ),
      confirm: "Delete the photos",
      cancel: "Keep them",
      danger: true,
    };
  }
  return {
    title: `${deleteLabel(what, ticked.length)} for good?`,
    text: (
      <>
        {codes} {one ? "goes with everything about it" : "go with everything about them"}: {everything}.{asked} Only the activity log keeps the order {one ? "ID" : "IDs"}, the reason and your name. This cannot be undone.
      </>
    ),
    confirm: "Delete for good",
    cancel: one ? "Keep it" : "Keep them",
    danger: true,
  };
}
