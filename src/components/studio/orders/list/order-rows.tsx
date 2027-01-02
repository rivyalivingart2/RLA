import Link from "next/link";
import { dateTime } from "@/components/studio/format";
import { PageLinks } from "@/components/studio/page-links";
import { StatusLabel } from "@/components/ui/notice";
import { orderStatusDisplay } from "@/features/orders/status";
import type { OrderListItem, OrderPage } from "@/features/orders/studio";
import { cn } from "@/lib/utils";
import { ordersHref, type OrderView } from "./address";
import { neededTone, neededWords, phoneWords, pieceDetail } from "./words";

const columns = "xl:grid-cols-[9.5rem_minmax(0,1.1fr)_minmax(0,1.3fr)_8.5rem_7rem_6.5rem]";

/**
 * One page of the order list. Each row is one link to the order. On a phone it
 * is a small block, on a tablet four columns of two lines, and on a wide screen
 * a table with headings.
 */
export function OrderRows({ orders, today }: { orders: OrderListItem[]; today: string }) {
  return (
    <ul role="list" className="type-studio-table mt-6">
      <li aria-hidden="true" className={cn("hidden gap-4 border-b border-line-strong pb-2 font-semibold text-muted xl:grid", columns)}>
        <span>Order</span>
        <span>Customer</span>
        <span>Piece</span>
        <span>Needed by</span>
        <span>Assigned to</span>
        <span>Status</span>
      </li>
      {orders.map((order) => (
        <OrderRow key={order.orderCode} order={order} today={today} />
      ))}
    </ul>
  );
}

function OrderRow({ order, today }: { order: OrderListItem; today: string }) {
  const needed = neededWords(order, today);
  const detail = pieceDetail(order);
  return (
    <li>
      <Link
        href={`/studio/orders/${order.orderCode}`}
        className={cn(
          "grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 border-b border-line py-3 transition-colors duration-(--duration-micro) hover:bg-surface/60",
          // What a long name needs goes to the second row, so that the date stays close under the piece.
          "md:grid-cols-[9.5rem_minmax(0,1fr)_minmax(0,1.2fr)_7rem] md:grid-rows-[auto_1fr] xl:grid-rows-none",
          columns,
        )}
      >
        <span className="md:row-span-2 xl:row-span-1">
          <span className="block font-medium text-foreground">{order.orderCode}</span>
          <span className="block text-muted">{dateTime(order.createdAt)}</span>
          {order.source === "manual" ? <span className="block text-muted">Added by hand</span> : null}
        </span>
        <span className="justify-self-end md:col-start-4 md:row-start-1 md:justify-self-start xl:col-start-6">
          <StatusLabel tone={orderStatusDisplay[order.status].tone}>{orderStatusDisplay[order.status].label}</StatusLabel>
        </span>
        <span className="min-w-0 max-md:col-span-2 md:col-start-2 md:row-span-2 md:row-start-1 xl:row-span-1">
          <span className="block text-foreground wrap-anywhere">{order.customerName}</span>
          <span className="text-muted">
            {phoneWords(order.phone)}, {order.city || "no address yet"}
          </span>
        </span>
        <span className="min-w-0 max-md:col-span-2 md:col-start-3 md:row-start-1">
          <span className="line-clamp-2 wrap-anywhere">{order.productName}</span>
          {detail ? <span className="block text-muted">{detail}</span> : null}
        </span>
        <span className={cn("md:col-start-3 xl:col-start-4 xl:row-start-1", neededTone[needed.mark ?? "none"])}>{needed.text}</span>
        <span className="min-w-0 text-muted max-md:justify-self-end max-md:text-right md:col-start-4 xl:col-start-5 xl:row-start-1">
          {order.assignedName ? <span className="sr-only">Assigned to </span> : null}
          {order.assignedName ?? "Not assigned"}
        </span>
      </Link>
    </li>
  );
}

/** The ways to the other pages of the list. Nothing for a list that has one page. */
export const OrderPages = ({ at, shown }: { at: OrderView; shown: Pick<OrderPage, "page" | "pages"> }) => <PageLinks label="Pages of the order list" {...shown} hrefFor={(page) => ordersHref({ ...at, page })} />;
