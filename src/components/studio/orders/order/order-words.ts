import { calendarDate, dateTime } from "@/components/studio/format";
import type { ApprovalItem, ApprovalWay } from "@/db/schema";
import { approvalNames, historyLine, priceWords, type ApprovalStanding, type OrderEvent } from "@/features/orders/agreed";
import { keptFor } from "@/features/orders/privacy";
import { todayInIndia } from "@/features/orders/schema";
import { channelNames, isOpen, orderStatusDisplay } from "@/features/orders/status";
import type { OrderDetail } from "@/features/orders/studio";
import { isLocale, languageName } from "@/i18n/config";
import { shortDay } from "../list/words";

/*
 * The page of an order in words. They are made on the server, like those of
 * the list, and go to the parts of the page as plain text.
 */

/** Where the order came from and when: "Ordered 2 Jan 2027, 10:55 am, on the website, in Gujarati." */
export function cameFrom({ source, channel, createdAt, locale }: Pick<OrderDetail, "source" | "channel" | "createdAt" | "locale">): string {
  if (source === "website") return `Ordered ${dateTime(createdAt)}, on the website, in ${isLocale(locale) ? languageName[locale] : locale}.`;
  const how = !channel || channel === "other" ? "" : ` It came ${channel === "visit" ? "with a visit" : `by ${channel === "phone" ? "phone" : channelNames[channel]}`}.`;
  return `Added by hand on ${calendarDate(todayInIndia(createdAt))}.${how}`;
}

/** Since when it stands where it stands: "since 3 Jan 2027", or "on 3 Dec 2026" for an order that is closed. */
export function since({ status, closedAt, createdAt, events }: Pick<OrderDetail, "status" | "closedAt" | "createdAt" | "events">): string {
  // The history comes newest first.
  const moved = events.find((event) => event.type === "status" && event.toStatus === status)?.createdAt ?? createdAt;
  return isOpen(status) ? `since ${calendarDate(todayInIndia(moved))}` : `on ${calendarDate(todayInIndia(closedAt ?? moved))}`;
}

/** One item the customer approves, as the page lists it. */
export type ApprovalLine = { item: ApprovalItem; name: string; approved: boolean; text: string };

const approvedHow: Record<ApprovalWay, string> = { whatsapp: "WhatsApp", phone: "by phone", inPerson: "in person" };
const notYet = { price: "Not yet: the price changed", reopened: "Not yet: taken back" } as const;

export const approvalLines = (standing: ApprovalStanding[], today: string): ApprovalLine[] =>
  standing.map(({ item, approved, lapsed }) => ({
    item,
    name: approvalNames[item],
    approved: approved !== null,
    // With the start date the day itself comes first: that is what the customer agreed to.
    text: approved ? `${approved.startOn ? `${shortDay(approved.startOn, today)}. ` : ""}Approved ${shortDay(approved.on, today)}, ${approvedHow[approved.how]}` : lapsed ? notYet[lapsed] : "Not yet",
  }));

/** What the windows about the price and the approval need to know. */
export type Agreement = {
  orderCode: string;
  /** What is still to be approved asks for attention only while the order is not closed. */
  closed: boolean;
  lines: ApprovalLine[];
  /** "₹8,500 for all 2 pieces", or "Not agreed yet". */
  agreed: string;
  agreedPriceInr: number | null;
  /** " (2 pieces)" behind "the whole order". Empty for a single piece. */
  pieces: string;
  /** "₹4,500 for one piece", as the website showed it. Null when it showed none. */
  shown: string | null;
  /** The date in India, YYYY-MM-DD. */
  today: string;
};

export function agreementOf(order: OrderDetail, today: string): Agreement {
  const { shown, agreed } = priceWords(order);
  return {
    orderCode: order.orderCode,
    closed: !isOpen(order.status),
    lines: approvalLines(order.approvals, today),
    agreed,
    agreedPriceInr: order.agreedPriceInr,
    pieces: order.quantity > 1 ? ` (${order.quantity} pieces)` : "",
    shown: order.priceInr === null ? null : shown,
    today,
  };
}

/** What the customer sent, question by question, exactly as it came in. */
export function briefOf(order: OrderDetail): [question: string, answer: string][] {
  const line = (name: string, value: string | null | false): [string, string][] => (value ? [[name, value]] : []);
  return [
    ...line("Piece", order.productId ? `${order.productName} (${order.productId})` : order.productName),
    ...line("Size or option", order.variantName),
    ...line("Pieces", String(order.quantity)),
    ...line("Price on the website", order.source === "website" && priceWords(order).shown),
    ...order.answers.map(({ question, answer }): [string, string] => [question, answer]),
    ...line(order.source === "website" ? "Customer's notes" : "Notes", order.notes),
    ...line("Needed by", order.neededBy ? calendarDate(order.neededBy) : "No date given"),
    ...line("How they agreed that we keep their details", order.consentNote),
  ];
}

/** One line of the history in words. */
export type HistoryRow = { text: string; reason: string | null; by: string };
export const historyRows = (events: OrderEvent[], order: Pick<OrderDetail, "source" | "channel">): HistoryRow[] =>
  events.map((event) => ({ ...historyLine(event, order), by: [event.by, dateTime(event.createdAt)].filter(Boolean).join(", ") }));

/** One staff note in words. */
export type NoteRow = { id: string; body: string; by: string; /** "Follow up on 5 Jan 2027", and whether that day has come. */ followUp: string | null; due: boolean; done: boolean };

/** The staff notes, newest first, with those whose day to follow up has come on top. */
export function noteRows(notes: OrderDetail["staffNotes"], today: string): NoteRow[] {
  const rows = notes.map((note) => ({
    id: note.id,
    body: note.body,
    by: `${note.by ?? "Someone"}, ${dateTime(note.createdAt)}`,
    followUp: note.followUpOn ? `Follow up on ${calendarDate(note.followUpOn)}` : null,
    due: note.followUpOn !== null && note.followUpOn <= today && !note.followUpDoneAt,
    done: note.followUpDoneAt !== null,
  }));
  return [...rows.filter((row) => row.due), ...rows.filter((row) => !row.due)];
}

const dayAfter = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

/**
 * When the data of a closed order may be deleted, in a sentence. `keptUntil`
 * is the last day the whole order is kept (`findCustomer`): both the order and
 * its photos may go from the day after their last one.
 */
export function mayGo(order: Pick<OrderDetail, "status" | "closedAt" | "photos">, keptUntil: string, today: string): string {
  const closedOn = todayInIndia(order.closedAt ?? undefined);
  const whole = dayAfter(keptUntil, 1);
  const photos = dayAfter(closedOn, keptFor.photosDays + 1);
  const closed = `${orderStatusDisplay[order.status].label} on ${calendarDate(closedOn)}.`;
  const line = (what: string, have: "has" | "have", day: string) => (day <= today ? `${what} ${have} been due to go since ${calendarDate(day)}` : `${what} may go from ${calendarDate(day)}`);
  const lines = [order.photos.length > 0 && photos < whole ? line("the photos", "have", photos) : "", line("the whole order", "has", whole)].filter(Boolean).join(", and ");
  return `${closed} ${lines.charAt(0).toUpperCase()}${lines.slice(1)}. Nothing is ever deleted by itself.`;
}
