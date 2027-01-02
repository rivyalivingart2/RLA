import type { ApprovalItem, OrderChannel, OrderStatus } from "@/db/schema";

/*
 * The words and the small rules of an order's status. Nothing here needs the
 * server, so the board in the browser goes by the same rules as the server.
 */

/** How each order status is named and coloured in Studio. */
export const orderStatusDisplay: Record<OrderStatus, { label: string; tone: "info" | "warning" | "success" | "error" | "neutral" }> = {
  new: { label: "New", tone: "info" },
  confirmed: { label: "Confirmed", tone: "warning" },
  making: { label: "Making", tone: "warning" },
  shipped: { label: "Shipped", tone: "success" },
  delivered: { label: "Delivered", tone: "neutral" },
  cancelled: { label: "Cancelled", tone: "error" },
};

/** The steps an order moves through, which are also the columns of the board. Cancelled stands apart. */
export const orderSteps = ["new", "confirmed", "making", "shipped", "delivered"] as const satisfies readonly OrderStatus[];
/** The statuses of an order that is not finished. Nothing of such an order is ever deleted. */
export const openStatuses = ["new", "confirmed", "making", "shipped"] as const satisfies readonly OrderStatus[];
/** Delivered and cancelled orders are closed. */
export const isOpen = (status: OrderStatus): boolean => (openStatuses as readonly OrderStatus[]).includes(status);

/** How an order that was added by hand came to the studio. */
export const channelNames: Record<OrderChannel, string> = { whatsapp: "WhatsApp", phone: "Phone", visit: "A visit", instagram: "Instagram", other: "Another way" };

/** How long the receipt on the website shows the customer's name, phone and address to whoever has the order ID. */
const receiptDetailsFor = 24 * 60 * 60 * 1000;
/** Until when it does. Null once it does not any more, and for an order added by hand, which has no receipt. */
export function receiptOpenUntil({ source, createdAt }: { source: "website" | "manual"; createdAt: Date }, now: Date): Date | null {
  const until = new Date(createdAt.getTime() + receiptDetailsFor);
  return source === "website" && now <= until ? until : null;
}

/** The days before the date needed from which an order is marked. */
export const dueSoonDays = 7;
const day = 24 * 60 * 60 * 1000;
/** Whole days from `from` to `to`, both YYYY-MM-DD. Below zero when `to` is the earlier one. */
export const daysBetween = (from: string, to: string): number => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / day);

/** Whether an open order is needed within 7 days (`soon`, today included) or should have been there already (`past`). `today` is the date in India. */
export function neededMark(order: { status: OrderStatus; neededBy: string | null }, today: string): "past" | "soon" | null {
  if (!order.neededBy || !isOpen(order.status)) return null;
  const left = daysBetween(today, order.neededBy);
  return left < 0 ? "past" : left <= dueSoonDays ? "soon" : null;
}

/**
 * Why a move must come with a written reason, or null when it need not:
 * - `cancel`: the order is being cancelled
 * - `reopen`: a cancelled order is taken up again
 * - `back`: it moves back a step or more
 * - `approval`: work begins, or is passed over, while the customer has not
 *   approved everything. `open` is what is not approved (`approvalStanding`).
 */
export function reasonNeeded(from: OrderStatus, to: OrderStatus, open: readonly ApprovalItem[] = []): "cancel" | "reopen" | "back" | "approval" | null {
  if (from === to) return null;
  if (to === "cancelled") return "cancel";
  if (from === "cancelled") return "reopen";
  const [before, after, making] = [from, to, "making" as const].map((status) => orderSteps.indexOf(status as (typeof orderSteps)[number]));
  if (after < before) return "back";
  return before < making && after >= making && open.length > 0 ? "approval" : null;
}

/** The shortest reason that is taken, and the longest. */
export const reasonLength = { min: 3, max: 500 } as const;
