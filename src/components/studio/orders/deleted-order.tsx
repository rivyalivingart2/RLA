import Link from "next/link";
import { longDate } from "@/components/studio/format";
import { StudioHeading } from "@/components/studio/studio-shell";
import { buttonVariants } from "@/components/ui/button";
import { todayInIndia } from "@/lib/today";

/** Stands where an order was whose data is deleted (`deletedOrder`), so that an old link explains itself to the owner. */
export function DeletedOrder({ orderCode, deletedAt }: { orderCode: string; deletedAt: Date }) {
  return (
    <>
      <StudioHeading title={`This order's data was deleted on ${longDate(todayInIndia(deletedAt))}`} note={`Nothing about the customer is left. Only the activity log still names ${orderCode}, with what was done, why and by whom.`} />
      <Link href="/studio/orders" className={buttonVariants({ variant: "outline" })}>
        All orders
      </Link>
    </>
  );
}
