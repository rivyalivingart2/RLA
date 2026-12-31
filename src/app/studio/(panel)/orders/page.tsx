import type { Metadata } from "next";
import Link from "next/link";
import { calendarDate, dateTime } from "@/components/studio/format";
import { StudioHeading } from "@/components/studio/studio-shell";
import { buttonVariants } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { StatusLabel } from "@/components/ui/notice";
import { getDb } from "@/db/client";
import { orderStatuses, type OrderStatus } from "@/db/schema";
import { orderStatusDisplay } from "@/features/orders/status";
import { listOrders } from "@/features/orders/studio";
import { requireStaff } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Orders" };

/** Every order this person may see, newest first, with a search and a status filter kept in the address. */
export default async function StudioOrdersPage({ searchParams }: PageProps<"/studio/orders">) {
  const staff = await requireStaff();
  const query = await searchParams;
  const search = typeof query.q === "string" ? query.q.slice(0, 100) : "";
  const chosen = typeof query.status === "string" ? query.status : "";
  const status = chosen === "open" || orderStatuses.includes(chosen as OrderStatus) ? (chosen as OrderStatus | "open") : undefined;
  const orders = await listOrders(getDb(), staff, { status, search });

  return (
    <>
      <StudioHeading title="Orders" note={staff.role === "owner" ? "Newest first. At most 200 are shown; search to find an older one." : "The orders assigned to you, newest first."} />
      <form className="grid gap-3 sm:grid-cols-[1fr_12rem_auto]">
        <Input type="search" name="q" defaultValue={search} placeholder="Order ID, name, phone or piece" aria-label="Search orders" />
        <Select name="status" defaultValue={status ?? ""} aria-label="Status">
          <option value="">Every status</option>
          <option value="open">Open (not delivered or cancelled)</option>
          {orderStatuses.map((value) => (
            <option key={value} value={value}>
              {orderStatusDisplay[value].label}
            </option>
          ))}
        </Select>
        <button type="submit" className={buttonVariants({ variant: "outline" })}>
          Show
        </button>
      </form>

      {orders.length === 0 ? (
        <p className="mt-8 text-muted">{search || status ? "No order matches. Try fewer words, or every status." : "No orders yet. An order placed on the website appears here at once."}</p>
      ) : (
        <ul className="type-studio-table mt-6">
          <li aria-hidden="true" className="hidden grid-cols-[11rem_1.2fr_1.2fr_8rem_8rem_8rem] gap-4 border-b border-line-strong pb-2 font-semibold text-muted lg:grid">
            <span>Order</span>
            <span>Customer</span>
            <span>Piece</span>
            <span>Needed by</span>
            <span>Assigned to</span>
            <span>Status</span>
          </li>
          {orders.map((order) => (
            <li key={order.orderCode}>
              <Link
                href={`/studio/orders/${order.orderCode}`}
                className="grid grid-cols-2 gap-x-4 gap-y-1 border-b border-line py-3 transition-colors duration-(--duration-micro) hover:bg-surface/60 lg:grid-cols-[11rem_1.2fr_1.2fr_8rem_8rem_8rem] lg:items-center"
              >
                <span>
                  <span className="block font-medium text-foreground">{order.orderCode}</span>
                  <span className="text-muted">{dateTime(order.createdAt)}</span>
                </span>
                <span className="justify-self-end lg:order-last lg:justify-self-start">
                  <StatusLabel tone={orderStatusDisplay[order.status].tone}>{orderStatusDisplay[order.status].label}</StatusLabel>
                </span>
                <span className="col-span-2 lg:col-span-1">
                  <span className="block text-foreground">{order.customerName}</span>
                  <span className="text-muted">
                    +{order.phone}, {order.city}
                  </span>
                </span>
                <span className="col-span-2 lg:col-span-1">{order.productName}</span>
                <span className="text-muted">{order.neededBy ? calendarDate(order.neededBy) : "No date"}</span>
                <span className="justify-self-end text-muted lg:justify-self-start">{order.assignedName ?? "No one"}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
