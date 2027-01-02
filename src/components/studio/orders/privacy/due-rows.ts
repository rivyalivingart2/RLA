import { calendarDate } from "@/components/studio/format";
import { keptFor, type DueLine } from "@/features/orders/privacy";
import { todayInIndia } from "@/features/orders/schema";
import { daysBetween, orderStatusDisplay } from "@/features/orders/status";
import { goesWith } from "./privacy-words";

/** One order that is due, as the page lists it. */
export type DueRow = {
  /** The database id, by which a tick is sent. */
  id: string;
  orderCode: string;
  customer: string;
  piece: string;
  /** Everything goes, or only the photos. */
  what: "order" | "photos";
  /** Why it is due, and what goes, in sentences. */
  why: string;
  goes: string;
  photos: number;
  /** Why it is on hold. Null when it is not. */
  holdReason: string | null;
};

/** Puts a line of the due list in words. `today` is the date in India. */
export function dueRow(line: DueLine, today: string): DueRow {
  const closedOn = todayInIndia(line.closedAt);
  const closed = `${orderStatusDisplay[line.status].label} on ${calendarDate(closedOn)}`;
  const ago = (day: string) => `${daysBetween(day, today).toLocaleString("en-IN")} days ago`;
  const why = {
    photos: `${closed}, ${ago(closedOn)}. Photos are kept for ${keptFor.photosDays} days.`,
    inquiry: `Cancelled and never confirmed. Last contact on ${calendarDate(line.lastContactOn)}, ${ago(line.lastContactOn)}. Such inquiries are kept for ${keptFor.inquiryDays} days.`,
    order: `${closed}, more than ${keptFor.orderMonths} months ago.`,
  }[line.why];
  return {
    id: line.id,
    orderCode: line.orderCode,
    customer: line.customerName,
    piece: [line.productName, line.variantName].filter(Boolean).join(", "),
    what: line.what,
    why,
    goes: goesWith(line.what, line),
    photos: line.photos,
    holdReason: line.holdReason,
  };
}

/** How long things are kept, in the words of the privacy page. */
export const keptLong = [
  `Reference photos go ${keptFor.photosDays} days after an order was delivered or cancelled.`,
  `An inquiry that never became an order goes ${keptFor.inquiryDays} days after the last contact: the latest of closing it, a note, and a change of its status, price, approvals or address. A hold, assigning it and deleting its photos do not count.`,
  `Any other order goes ${keptFor.orderMonths} months after it was delivered or cancelled.`,
  "An open order is never due. When an inquiry came to nothing, cancel it: its time starts then.",
];
