import Link from "next/link";
import { ExportOrders } from "@/components/studio/orders/export/export-orders";
import { StudioHeading } from "@/components/studio/studio-shell";
import { ViewSwitch } from "@/components/studio/view-switch";
import { buttonVariants } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { orderStatuses } from "@/db/schema";
import { orderStatusDisplay } from "@/features/orders/status";
import { deliveredShownDays } from "@/features/orders/studio";
import { searchOrdersAction } from "@/features/orders/studio-actions";
import { cn } from "@/lib/utils";
import { ordersHref, type OrderView } from "./address";
import { ShowButton } from "./show-button";

/** The top of the order list and of the board: how many orders there are, what the owner can do here, the switch between the two, and the search. */
export function OrdersHead({ at, note, owner }: { at: OrderView; note?: string; owner: boolean }) {
  return (
    <>
      <StudioHeading title="Orders" note={note}>
        {owner ? (
          // One line on a phone as well: the two quiet buttons give up some of their room at the sides.
          <div className="flex items-center gap-1 max-sm:[&>:not(:first-child)]:px-2">
            <Link href="/studio/orders/new" className={cn(buttonVariants({ size: "sm" }), "min-h-11")}>
              Add an order
            </Link>
            <ExportOrders key={at.status} status={at.status} />
            <Link href="/studio/orders/privacy" className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "min-h-11")}>
              Customers&rsquo; data
            </Link>
          </div>
        ) : null}
      </StudioHeading>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-stretch">
        <ViewSwitch
          label="Ways to see the orders"
          views={[
            { text: "List", href: ordersHref({ ...at, view: "list", page: 1 }), current: at.view === "list" },
            { text: "Board", href: ordersHref({ ...at, view: "board" }), current: at.view === "board" },
          ]}
        />
        {/* Made anew when the address changes, so that it never shows a search that is not the one on the page. */}
        <form key={ordersHref(at)} action={searchOrdersAction} className="grid flex-1 grid-cols-[minmax(0,1fr)_auto] gap-2 sm:flex sm:gap-3">
          <input type="hidden" name="view" value={at.view} />
          <Input type="search" name="search" defaultValue={at.search} maxLength={100} autoComplete="off" placeholder="Order ID, name, phone or piece" aria-label="Search orders" className={cn("text-ellipsis", at.view === "list" && "max-sm:col-span-2")} />
          {at.view === "board" ? (
            // The columns are the statuses. One that was chosen in the list waits here for the way back.
            <input type="hidden" name="status" value={at.status} />
          ) : (
            <div className="sm:w-56 sm:shrink-0">
              <Select name="status" defaultValue={at.status} aria-label="Status">
                <option value="">Every status</option>
                <option value="open">All open orders</option>
                {orderStatuses.map((value) => (
                  <option key={value} value={value}>
                    {orderStatusDisplay[value].label}
                  </option>
                ))}
              </Select>
            </div>
          )}
          <ShowButton />
        </form>
      </div>
    </>
  );
}

const quietLink = "inline-flex min-h-11 items-center text-accent-strong underline underline-offset-4";

/** What stands in the place of the orders when there are none to show. */
export function NoOrders({ at, owner }: { at: OrderView; owner: boolean }) {
  // The board leaves out cancelled orders and those delivered a while ago, so "there is no such order" would be wrong here.
  if (at.view === "board" && (at.search || !owner)) {
    return (
      <div className="mt-8 flex flex-wrap items-center gap-x-4">
        <p>
          {at.search ? "No order on the board matches." : "None of your orders is on the board just now."} Cancelled orders, and those delivered more than {deliveredShownDays} days ago, are only in the list.
        </p>
        <Link href={ordersHref({ view: "list", sealed: at.sealed })} className={quietLink}>
          {at.search ? "Search in the list" : "Open the list"}
        </Link>
      </div>
    );
  }
  if (at.search || (at.status && at.view === "list")) {
    return (
      <div className="mt-8 flex flex-wrap items-center gap-x-4">
        <p>{at.search ? "No order matches. Try fewer words." : "No order has this status now."}</p>
        <Link href={ordersHref({ view: at.view })} className={quietLink}>
          Show all orders
        </Link>
      </div>
    );
  }
  if (!owner) return <p className="mt-8">No order is assigned to you just now. When the owner assigns one, it appears here.</p>;
  return (
    <div className="mt-8 flex flex-wrap items-center gap-x-4">
      <p>{at.view === "board" ? "No open orders." : "No orders yet."} An order placed on the website appears here at once.</p>
      <Link href="/studio/orders/new" className={quietLink}>
        Add one by hand
      </Link>
    </div>
  );
}
