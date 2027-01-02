import { sentElsewhere } from "@/components/studio/sent-elsewhere";
import type { ApprovalItem, OrderStatus } from "@/db/schema";
import { moveOrderAction, type MoveAnswer } from "@/features/orders/studio-actions";

/** Said when no answer came back at all: the change may have been made all the same. */
export const noAnswer = "No answer came back, so it is not certain that this went through. Check your connection and reload the page to see how it stands now.";

/** Sends a move of an order to the server. Undefined when the browser is on its way to another page, and there is nothing left to say here. */
export async function sendMove(move: { orderCode: string; from: OrderStatus; to: OrderStatus; reason?: string }): Promise<MoveAnswer | undefined> {
  try {
    return await moveOrderAction(move);
  } catch (error) {
    return sentElsewhere(error) ? undefined : { ok: false, why: "uncertain", error: noAnswer };
  }
}

/** A move that waits for its written reason, and why one is needed (`reasonNeeded`). */
export type AskedMove = { orderCode: string; from: OrderStatus; to: OrderStatus; why: "cancel" | "reopen" | "back" | "approval"; open: readonly ApprovalItem[] };
