import type { ApprovalItem, OrderStatus } from "@/db/schema";
import { listItems } from "@/features/orders/agreed";
import { orderSteps, type reasonNeeded } from "@/features/orders/status";
import type { Agreement } from "./order-words";

/* What the next step of an order says. A file of its own, because order-words.ts needs the server. */

/** True when there is a price the customer can approve: the agreed one, or else what the website showed. */
export const priceIsKnown = ({ agreedPriceInr, shown }: Pick<Agreement, "agreedPriceInr" | "shown">): boolean => agreedPriceInr !== null || shown !== null;

const whyReason = {
  back: "Needed because the order moves back. For example: moved by mistake.",
  cancel: "Needed because the order is cancelled. The website does not tell the customer.",
  reopen: "Needed because a cancelled order is taken up again.",
  approval: "Needed because work begins before the customer approved everything.",
} as const;

/** Why a move to this status asks for a written reason. Whoever takes a cancelled order straight up into the work is told as well what is not approved. */
export function reasonHint(why: NonNullable<ReturnType<typeof reasonNeeded>>, to: OrderStatus, open: readonly ApprovalItem[]): string {
  const steps: readonly OrderStatus[] = orderSteps;
  const beginsWork = why === "approval" || (why === "reopen" && steps.indexOf(to) >= steps.indexOf("making"));
  return [whyReason[why], beginsWork && open.length > 0 && `Not approved yet: ${listItems(open)}.`, "It is kept in the history."].filter(Boolean).join(" ");
}
