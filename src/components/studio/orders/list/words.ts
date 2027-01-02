import { calendarDate, counted } from "@/components/studio/format";
import type { OrderStatus } from "@/db/schema";
import { daysBetween, neededMark } from "@/features/orders/status";

/*
 * How the list, the board and the page of an order say the same things. The
 * dates are put into words on the server: a browser may write the name of a
 * month another way, and would then draw the page twice.
 */

/** A day without its year while it is this one: "9 Jan", else "9 Jan 2028". Both are YYYY-MM-DD. */
export function shortDay(day: string, today: string): string {
  const words = calendarDate(day);
  const year = day.slice(0, 4);
  return year === today.slice(0, 4) && words.endsWith(` ${year}`) ? words.slice(0, -5) : words;
}

/** When an order is needed, in words, and how it is coloured. The words carry the meaning, the colour only helps. */
export type Needed = { text: string; mark: "past" | "soon" | null };

/** "Needed 9 Jan, in 7 days", "Needed today", "Needed 30 Dec, 3 days late". A date that is close says by the days which year it is in; with `year` the year is always there. */
export function neededWords(order: { status: OrderStatus; neededBy: string | null }, today: string, { year = false } = {}): Needed {
  if (!order.neededBy) return { text: "No date given", mark: null };
  const mark = neededMark(order, today);
  const left = daysBetween(today, order.neededBy);
  const day = year ? calendarDate(order.neededBy) : shortDay(order.neededBy, mark && Math.abs(left) < 200 ? order.neededBy : today);
  if (!mark) return { text: `Needed ${day}`, mark };
  if (left === 0) return { text: "Needed today", mark };
  const when = left < 0 ? `${counted(-left, "day", "days")} late` : left === 1 ? "tomorrow" : `in ${left} days`;
  // Only the comma may end a line.
  return { text: [`Needed ${day}`, when].map((part) => part.replaceAll(" ", "\u00a0")).join(", "), mark };
}

export const neededTone = { past: "text-error", soon: "text-warning", none: "text-muted" } as const;

/** The size or option and the number of pieces, such as "A3, 2 pieces". Empty for a single piece without a size. */
export const pieceDetail = ({ variantName, quantity }: { variantName: string | null; quantity: number }): string => [variantName, quantity > 1 ? counted(quantity, "piece", "pieces") : ""].filter(Boolean).join(", ");

/** A phone number as it is read: "+91 90000 00001", or for another country the digits with a plus. */
export const phoneWords = (digits: string): string => (/^91\d{10}$/.test(digits) ? `+91 ${digits.slice(2, 7)} ${digits.slice(7)}` : `+${digits}`);
