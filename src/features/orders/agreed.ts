import { calendarDate } from "@/components/studio/format";
import type { ApprovalItem, ApprovalWay, OrderEventDetails, OrderStatus, OrderChannel } from "@/db/schema";
import { channelNames, orderStatusDisplay } from "./status";

/*
 * What was agreed with a customer, and how the history of an order reads.
 * Nothing here needs the server.
 *
 * Two prices stand beside each other and are never mixed:
 * - `priceInr` is for ONE piece, as the website showed it when the order came
 *   in. The customer saw it, so it never changes.
 * - `agreedPriceInr` is for the WHOLE order, all pieces together, as it was
 *   agreed with the customer afterwards.
 */

/** The largest agreed price. */
export const agreedPriceMost = 100_000_000;

/** "₹12,500" */
export const rupees = (amount: number): string => `₹${amount.toLocaleString("en-IN")}`;

/**
 * Reads a price as people type it: "12500", "12,500", "₹ 12,500", "Rs. 12500/-".
 * Empty is null (no price). Undefined when it is not a whole number of rupees
 * from 1 up to the largest price.
 */
export function readRupees(typed: string): number | null | undefined {
  const text = typed.trim().replace(/^(₹|rs\.?|inr)\s*/i, "").replace(/\s*\/-$/, "");
  if (!text) return typed.trim() ? undefined : null;
  // Commas stand between groups of digits, in the Indian way or the other. A point would be paise.
  if (!/^\d+$|^\d{1,3}(,\d{2,3})*,\d{3}$/.test(text)) return undefined;
  const amount = Number(text.replaceAll(",", ""));
  return amount >= 1 && amount <= agreedPriceMost ? amount : undefined;
}

/** The price in words, for the order page and the card: what was agreed, or else what the website showed, and what each of them is for. */
export function priceWords({ priceInr, agreedPriceInr, quantity }: { priceInr: number | null; agreedPriceInr: number | null; quantity: number }): { shown: string; agreed: string } {
  const pieces = quantity === 1 ? "" : ` for all ${quantity} pieces`;
  return {
    shown: priceInr === null ? "To be confirmed" : quantity === 1 ? rupees(priceInr) : `${rupees(priceInr)} for one piece`,
    agreed: agreedPriceInr === null ? "Not agreed yet" : `${rupees(agreedPriceInr)}${pieces}`,
  };
}

/* -------------------------------------------------------------------------- */
/* The customer's approval                                                     */
/* -------------------------------------------------------------------------- */

/** What the customer approves, in the order it is shown. */
export const approvalNames: Record<ApprovalItem, string> = { design: "Design", size: "Size", spelling: "Spelling", colours: "Colours", price: "Price", startDate: "Start date" };
export const approvalWayNames: Record<ApprovalWay, string> = { whatsapp: "WhatsApp", phone: "Phone", inPerson: "In person" };
export const allApprovals = Object.keys(approvalNames) as ApprovalItem[];

/** One line of an order's history, as the database keeps it. */
export type OrderEvent = {
  type: string;
  fromStatus: OrderStatus | null;
  toStatus: OrderStatus | null;
  reason: string | null;
  details: OrderEventDetails | null;
  /** Who did it. Null for the customer, and for an account that is gone. */
  by: string | null;
  createdAt: Date;
};

export type ApprovalStanding = {
  item: ApprovalItem;
  /** The approval that holds now: on which day (YYYY-MM-DD), how, and who wrote it down. `startOn` is the day agreed for the start, if it was written down with the start date. Null while the item is not approved. */
  approved: { on: string; how: ApprovalWay; by: string | null; startOn?: string } | null;
  /** Why an approval that was there no longer holds: the agreed price changed, or somebody opened the item again. */
  lapsed: "price" | "reopened" | null;
};

/**
 * What is approved and what is not, worked out from the history, one line for
 * each item. The latest word counts. A change of the agreed price after the
 * customer approved it makes the price open again, also when it is changed
 * back: the customer was told something else in between.
 */
export function approvalStanding(events: Pick<OrderEvent, "details" | "by" | "createdAt">[], agreedPriceInr: number | null): ApprovalStanding[] {
  const standing = new Map(allApprovals.map((item): [ApprovalItem, ApprovalStanding] => [item, { item, approved: null, lapsed: null }]));
  const lapse = (item: ApprovalItem, why: "price" | "reopened") => {
    if (standing.get(item)?.approved) standing.set(item, { item, approved: null, lapsed: why });
  };
  let approvedPrice: number | null = null;
  for (const { details, by } of [...events].sort((one, other) => one.createdAt.getTime() - other.createdAt.getTime())) {
    if (details?.kind === "approved") {
      const { on, how, startOn } = details;
      for (const item of details.items) if (standing.has(item)) standing.set(item, { item, approved: { on, how, by, ...(item === "startDate" && startOn ? { startOn } : {}) }, lapsed: null });
      if (details.items.includes("price")) approvedPrice = details.priceInr ?? null;
    } else if (details?.kind === "reopened") details.items.forEach((item) => lapse(item, "reopened"));
    else if (details?.kind === "price") lapse("price", "price");
  }
  // Two lines of the same moment may stand in either order, so the amount is compared as well.
  if (approvedPrice !== agreedPriceInr) lapse("price", "price");
  return [...standing.values()];
}

/** The items that are not approved, for `reasonNeeded`. */
export const openItems = (standing: ApprovalStanding[]): ApprovalItem[] => standing.filter((line) => !line.approved).map((line) => line.item);

/** The day agreed for the start of the work (YYYY-MM-DD), while the start date is approved. Null when it is not, or when the day was not written down. */
export const agreedStart = (standing: ApprovalStanding[]): string | null => standing.find((line) => line.item === "startDate")?.approved?.startOn ?? null;

/** "design, size and colours" */
export function listItems(items: readonly ApprovalItem[]): string {
  const names = allApprovals.filter((item) => items.includes(item)).map((item) => approvalNames[item].toLowerCase());
  return names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

/* -------------------------------------------------------------------------- */
/* The history in words                                                        */
/* -------------------------------------------------------------------------- */

const approvedHow: Record<ApprovalWay, string> = { whatsapp: "on WhatsApp", phone: "by phone", inPerson: "in person" };

/** What a line of the history says, and the reason that was written with it. `order` is the order the line belongs to. */
export function historyLine(event: Pick<OrderEvent, "type" | "fromStatus" | "toStatus" | "reason" | "details">, order: { source: "website" | "manual"; channel: OrderChannel | null }): { text: string; reason: string | null } {
  const { details, reason, fromStatus, toStatus } = event;
  const line = (text: string) => ({ text, reason });
  switch (details?.kind) {
    case "approved": {
      // Null is the price of the website, which stands on the same page and never changes.
      const price = typeof details.priceInr === "number" ? rupees(details.priceInr) : details.priceInr === null ? "the price on the website" : "";
      const what = [price, details.startOn ? `start on ${calendarDate(details.startOn)}` : ""].filter(Boolean).join(", ");
      return line(`The customer approved the ${listItems(details.items)}, ${approvedHow[details.how]} on ${calendarDate(details.on)}${what ? ` (${what})` : ""}`);
    }
    case "reopened":
      return line(`Not approved any more: ${listItems(details.items)}`);
    case "price":
      if (details.to === null) return line(`Agreed price of ${rupees(details.from ?? 0)} taken out`);
      return line(details.from === null ? `Agreed price: ${rupees(details.to)} for the whole order` : `Agreed price changed from ${rupees(details.from)} to ${rupees(details.to)}`);
    case "hold":
      return line(details.set ? "Put on hold: nothing of it is deleted" : "Hold lifted");
    case "address":
      return line("Address completed");
    case "photos":
      return line(details.deleted === 1 ? "The reference photo was deleted" : `The ${details.deleted} reference photos were deleted`);
  }
  if (event.type === "status" && toStatus) {
    if (fromStatus) return line(`${orderStatusDisplay[fromStatus].label} to ${orderStatusDisplay[toStatus].label}`);
    if (order.source === "website") return line("Order received from the website");
    return line(order.channel && order.channel !== "other" ? `Order added by hand. It came ${order.channel === "visit" ? "with a visit" : `by ${order.channel === "phone" ? "phone" : channelNames[order.channel]}`}` : "Order added by hand");
  }
  // A line whose text stands in the reason itself, such as "Assigned to ...".
  return { text: reason ?? "Changed", reason: null };
}
