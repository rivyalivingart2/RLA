import Link from "next/link";
import { longDate } from "@/components/studio/format";
import { StudioHeading } from "@/components/studio/studio-shell";
import { buttonVariants } from "@/components/ui/button";
import { todayInIndia } from "@/lib/today";

/** Stands where an order was whose data is deleted (`deletedOrder`), so that an old link explains itself to the owner. `summary` is the line of the activity log, which says why, and `by` the name beside it. */
export function DeletedOrder({ orderCode, deletedAt, summary, by }: { orderCode: string; deletedAt: Date; summary: string; by: string }) {
  return (
    <>
      <StudioHeading title={`This order's data was deleted on ${longDate(todayInIndia(deletedAt))}`} note={`Nothing of this order is left in Studio. Only the activity log still names ${orderCode}.`} />
      <p className="mb-6">
        {summary}. By {by}.
      </p>
      <Link href="/studio/orders" className={buttonVariants({ variant: "outline" })}>
        All orders
      </Link>
    </>
  );
}
