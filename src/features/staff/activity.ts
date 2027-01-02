import { desc, inArray, like, or } from "drizzle-orm";
import type { Db } from "@/db/client";
import { activityLog } from "@/db/schema";
import { isOrderCode } from "@/features/orders/code";
import { askedPage, pageOf } from "@/lib/pages";
import type { Staff } from "./store";

/*
 * Reading the activity log. It is the only place that says who downloaded
 * customers' data and why something was deleted, so those lines can be looked
 * at without the many others.
 */

export const activityPerPage = 100;

/** `only`: every line, or only those about orders that were downloaded and about anything that was deleted. */
export type ActivityView = { only: "data" | ""; page: number };

/** Reads the address. What is not known counts as not said. */
export const readActivityView = (query: Record<string, string | string[] | undefined>): ActivityView => ({ only: query.only === "data" ? "data" : "", page: askedPage(query.page) });

/** The address of the screen. Only what differs from the first page of all is written down. */
export function activityHref({ only = "", page = 1 }: Partial<ActivityView> = {}): string {
  const query = new URLSearchParams();
  if (only) query.set("only", only);
  if (page > 1) query.set("page", String(page));
  return `/studio/activity${query.size > 0 ? `?${query}` : ""}`;
}

export type ActivityLine = {
  id: string;
  staffName: string;
  summary: string;
  createdAt: Date;
  /** The page the line is about, where there is one: an order's, which also answers once its data is deleted. */
  href: string | null;
};
export type ActivityPage = { lines: ActivityLine[]; total: number; page: number; pages: number };

const aboutData = or(inArray(activityLog.action, ["order.export", "order.photos", "instagram.remove"]), like(activityLog.action, "%.delete"));

/** One page of the activity log, the newest first. Empty for anybody but the owner. */
export async function listActivity(db: Db, staff: Staff, { only, page }: ActivityView): Promise<ActivityPage> {
  if (staff.role !== "owner") return { lines: [], total: 0, page: 1, pages: 1 };
  const where = only === "data" ? aboutData : undefined;
  const total = await db.$count(activityLog, where);
  const { skip, ...at } = pageOf(total, page, activityPerPage);
  const rows = await db.select().from(activityLog).where(where).orderBy(desc(activityLog.createdAt), desc(activityLog.id)).limit(activityPerPage).offset(skip);
  return {
    ...at,
    total,
    lines: rows.map(({ id, staffName, summary, createdAt, entityType, entityId }) => ({ id, staffName, summary, createdAt, href: entityType === "order" && entityId && isOrderCode(entityId) ? `/studio/orders/${entityId}` : null })),
  };
}
