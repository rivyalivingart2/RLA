import type { Metadata } from "next";
import { counted } from "@/components/studio/format";
import { Board } from "@/components/studio/orders/board/board";
import { withWords } from "@/components/studio/orders/board/board-doc";
import { readOrderView, type OrderView } from "@/components/studio/orders/list/address";
import { OrderPages, OrderRows } from "@/components/studio/orders/list/order-rows";
import { NoOrders, OrdersHead } from "@/components/studio/orders/list/orders-head";
import { getDb } from "@/db/client";
import { todayInIndia } from "@/features/orders/schema";
import { openSearch } from "@/features/orders/search";
import { isOpen } from "@/features/orders/status";
import { getBoard, listOrderPage } from "@/features/orders/studio";
import { requireStaff, type Staff } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Orders" };

/** Every order this person may see, as a list with pages or as a board. The view, the search, the status and the page are kept in the address. */
export default async function StudioOrdersPage({ searchParams }: PageProps<"/studio/orders">) {
  const staff = await requireStaff();
  const at = readOrderView(await searchParams, (sealed) => openSearch(sealed, staff.id));
  return at.view === "board" ? <OrderBoard staff={staff} at={at} /> : <OrderList staff={staff} at={at} />;
}

type ViewProps = { staff: Staff; at: OrderView };

/** "3 orders assigned to you, newest first.", "1,240 orders match, newest first.": the line under the heading. Nothing where there are none, because the page says that itself. */
function howMany(total: number, { owner, some, board = false }: { owner: boolean; some: boolean; board?: boolean }): string | undefined {
  if (total === 0) return undefined;
  const orders = counted(total, board ? "open order" : "order", board ? "open orders" : "orders");
  return `${orders}${owner ? "" : " assigned to you"}${some ? (total === 1 ? " matches" : " match") : ""}, ${board ? "soonest date" : "newest"} first.`;
}

async function OrderList({ staff, at }: ViewProps) {
  const owner = staff.role === "owner";
  const { orders, total, page, pages } = await listOrderPage(getDb(), staff, { status: at.status || undefined, search: at.search, page: at.page });
  return (
    <>
      <OrdersHead at={at} owner={owner} note={howMany(total, { owner, some: Boolean(at.search || at.status) })} />
      {orders.length === 0 ? <NoOrders at={at} owner={owner} /> : <OrderRows orders={orders} today={todayInIndia()} />}
      <OrderPages at={at} shown={{ page, pages }} />
    </>
  );
}

async function OrderBoard({ staff, at }: ViewProps) {
  const owner = staff.role === "owner";
  const today = todayInIndia();
  const columns = await getBoard(getDb(), staff, { search: at.search }, today);
  const open = columns.reduce((sum, column) => sum + (isOpen(column.status) ? column.total : 0), 0);
  return (
    <>
      <OrdersHead at={at} owner={owner} note={howMany(open, { owner, some: Boolean(at.search), board: true })} />
      {columns.every((column) => column.total === 0) ? <NoOrders at={at} owner={owner} /> : null}
      {/* Also without a card, so that what became of the last one can still be read. */}
      <Board columns={withWords(columns, today)} sealed={at.sealed} />
    </>
  );
}
