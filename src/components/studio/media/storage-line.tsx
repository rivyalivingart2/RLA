import { MB } from "@/components/studio/format";
import { cn } from "@/lib/utils";

/** How full the store is, and whether the person may delete from it. Uploads stop at `capBytes`; customers' photos are taken up to `customerCapBytes`. */
export type Storage = { usedBytes: number; capBytes: number; customerCapBytes: number; owner: boolean };

/** From this share of the room on, the page says that it is nearly full. */
const nearlyFull = 0.8;

/** What is used and what there is, in whole MB. What is used is never rounded up to all of it. */
function inMB({ usedBytes, capBytes }: Pick<Storage, "usedBytes" | "capBytes">) {
  const most = Math.round(capBytes / MB);
  const used = Math.round(usedBytes / MB);
  return { most, used: usedBytes < capBytes ? Math.min(used, most - 1) : most };
}

const advice = (owner: boolean) => (owner ? "Delete uploads that are not used" : "Ask the owner to delete uploads that are not used");

/** Said of a file that there is no room for. */
export function noRoomFor(storage: Omit<Storage, "customerCapBytes">): string {
  const { used, most } = inMB(storage);
  return `There is no room for this file: ${used} of ${most} MB is used. ${storage.owner ? `${advice(true)}, then try again.` : `${advice(false)}.`}`;
}

/** How much of the room for files is used, over a thin bar. Near the end it also says what can be done. */
export function StorageLine({ storage, onShowUnused }: { storage: Storage; /** Shows the uploads that are not used. */ onShowUnused: () => void }) {
  const { used, most } = inMB(storage);
  const share = Math.min(1, storage.usedBytes / storage.capBytes);
  // Less room than the smallest photo is likely to need.
  const full = storage.capBytes - storage.usedBytes < MB;
  const warn = share >= nearlyFull;
  const forCustomers = Math.round((storage.customerCapBytes - storage.capBytes) / MB);
  const customersToo = storage.customerCapBytes - storage.usedBytes < MB;
  return (
    // At the end of the strip's first row where there is room for it. With more to say, and on narrower screens, a row of its own at the bottom.
    <div className={cn("order-last basis-full text-(length:--text-small)", !warn && "xl:order-none xl:ml-auto xl:basis-72")}>
      <p className={warn ? "text-warning" : "text-muted"}>
        {full ? "There is no room left: " : warn ? "Nearly full: " : ""}
        {used} of {most} MB used, including customers&apos; photos.{" "}
        {customersToo ? "Customers cannot send photos with their orders either." : `Another ${forCustomers} MB is kept for customers, so that they can still send photos with an order.`}
      </p>
      <span aria-hidden="true" className="mt-1.5 block h-1 overflow-hidden rounded-full bg-surface-raised">
        <span className={cn("block h-full rounded-full", warn ? "bg-warning" : "bg-gold")} style={{ width: `${Math.max(1, Math.round(share * 100))}%` }} />
      </span>
      {warn ? (
        <p className="mt-2 flex flex-wrap items-center gap-x-3">
          {advice(storage.owner)}.
          <button type="button" onClick={onShowUnused} className="-my-3 inline-flex min-h-11 items-center font-semibold text-accent-strong">
            <span className="link-underline">Show them</span>
          </button>
        </p>
      ) : null}
    </div>
  );
}
