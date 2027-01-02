import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/studio/action-form";
import { calendarDate, dateTime } from "@/components/studio/format";
import { StudioHeading } from "@/components/studio/studio-shell";
import { StatusLabel } from "@/components/ui/notice";
import { getDb } from "@/db/client";
import { todayInIndia } from "@/features/orders/schema";
import { orderStatusDisplay } from "@/features/orders/status";
import { dueFollowUps, listOrders, studioCounts } from "@/features/orders/studio";
import { finishFollowUpAction } from "@/features/orders/studio-actions";
import { requireStaff } from "@/lib/auth/session";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Dashboard" };

/** What is waiting for someone to act, then the newest orders. */
export default async function StudioDashboardPage() {
  const staff = await requireStaff();
  const db = getDb();
  const today = todayInIndia();
  const [counts, followUps, recent] = await Promise.all([studioCounts(db, staff, today), dueFollowUps(db, staff, today), listOrders(db, staff, { status: "open" })]);
  const waiting = [
    { label: "New orders", value: counts.newOrders, href: "/studio/orders?status=new" },
    { label: "Open orders", value: counts.openOrders, href: "/studio/orders?status=open" },
    { label: "Follow-ups due", value: counts.followUpsDue, href: "#follow-ups" },
    ...(staff.role === "owner" ? [{ label: "Reviews to read", value: counts.pendingReviews, href: "/studio/reviews" }] : []),
  ];

  return (
    <>
      <StudioHeading title="Dashboard" note={staff.role === "owner" ? undefined : "You see the orders assigned to you."} />
      {/* Staff have three of them: on a phone the last one takes the whole line. */}
      <ul className={cn("grid grid-cols-2 gap-3 max-sm:*:last:odd:col-span-2", waiting.length === 3 ? "sm:grid-cols-3" : "xl:grid-cols-4")}>
        {waiting.map((item) => (
          <li key={item.label}>
            <Link href={item.href} className="card block p-4 transition-colors duration-(--duration-micro) hover:border-gold">
              <span className="type-studio-metric block">{item.value}</span>
              <span className="text-(length:--text-small) text-muted">{item.label}</span>
            </Link>
          </li>
        ))}
      </ul>

      <section id="follow-ups" className="mt-10">
        <h2 className="type-studio-heading">Follow-ups due</h2>
        {followUps.length === 0 ? (
          <p className="mt-2 text-(length:--text-small) text-muted">Nothing is due. Add a follow-up date to a note on an order and it appears here on that day.</p>
        ) : (
          <ul className="mt-2">
            {followUps.map((item) => (
              <li key={item.noteId} className="flex flex-col items-start gap-3 border-b border-line py-3 sm:flex-row sm:items-center sm:gap-6">
                <Link href={`/studio/orders/${item.orderCode}`} className="min-w-0 flex-1 hover:text-accent-strong">
                  {/* A note may have 2,000 characters. All of it is on the order's own page. */}
                  <span className="line-clamp-3 wrap-anywhere">{item.body}</span>
                  <span className="text-(length:--text-small) text-muted">
                    {item.customerName}, {item.orderCode}, <span className="whitespace-nowrap">due {item.followUpOn ? calendarDate(item.followUpOn) : ""}</span>
                  </span>
                </Link>
                <ActionForm action={finishFollowUpAction} submit="Done" variant="outline" size="sm">
                  <input type="hidden" name="noteId" value={item.noteId} />
                </ActionForm>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-10">
        <h2 className="type-studio-heading">Open orders</h2>
        {recent.length === 0 ? (
          <p className="mt-2 text-(length:--text-small) text-muted">No open orders. A new order from the website appears here at once.</p>
        ) : (
          <ul className="mt-2">
            {recent.slice(0, 10).map((order) => (
              <li key={order.orderCode}>
                <Link href={`/studio/orders/${order.orderCode}`} className="flex items-baseline justify-between gap-4 border-b border-line py-3 hover:text-accent-strong sm:items-center sm:gap-6">
                  <span className="min-w-0">
                    <span className="block wrap-anywhere">
                      {order.customerName}, {order.productName}
                    </span>
                    <span className="text-(length:--text-small) text-muted">
                      {order.orderCode}, {dateTime(order.createdAt)}
                    </span>
                  </span>
                  <StatusLabel tone={orderStatusDisplay[order.status].tone}>{orderStatusDisplay[order.status].label}</StatusLabel>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
