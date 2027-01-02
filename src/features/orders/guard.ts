import { eq, sql, type SQL } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import type { Db } from "@/db/client";
import { orderEvents, orders } from "@/db/schema";
import type { Staff } from "@/features/staff/store";
import { wasStopped } from "@/lib/storage";

/*
 * How every change of an order is kept from running over somebody else's. The
 * first statement of the batch holds the order until the end and stops the
 * whole batch (a division by zero, see `wasStopped`) unless what the person
 * saw on the screen is still true. So a line of the history is written only
 * when the change really happened, and nobody is overwritten unnoticed.
 */

/** Staff see only the orders assigned to them; the owner sees all (section 11 of the plan). */
export const visibleTo = (staff: Staff): SQL | undefined => (staff.role === "owner" ? undefined : eq(orders.assignedTo, staff.id));

/** The statement that holds an order and stops the batch unless `still` is true of it. Notes and history lines of other people wait for it too. */
const holdOrder = (db: Db, still: SQL | undefined) => db.execute(sql`select 1 / count(*) as held from (select 1 from ${orders} where ${still} for update) as held`);

/** The statement that stops the batch unless `condition` is true. Put after the order is held, it sees all that was written before. */
export const stopUnless = (db: Db, condition: SQL) => db.execute(sql`select 1 / (case when ${condition} then 1 else 0 end) as held`);

/** True in the database while the history of an order has as many lines about approvals and prices as were read. */
export const sameApprovals = (orderId: string, lines: number): SQL => sql`(select count(*) from ${orderEvents} where ${orderEvents.orderId} = ${orderId} and ${orderEvents.details} is not null) = ${lines}::integer`;

/** Runs the writes in one transaction, as long as `still` is true of the order. False when it was not, and nothing is changed then. */
export async function whileStill(db: Db, still: SQL | undefined, writes: BatchItem<"pg">[]): Promise<boolean> {
  try {
    await db.batch([holdOrder(db, still), ...writes]);
    return true;
  } catch (error) {
    if (wasStopped(error)) return false;
    throw error;
  }
}
