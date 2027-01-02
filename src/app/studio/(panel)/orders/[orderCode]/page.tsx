import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/studio/breadcrumbs";
import { DeletedOrder } from "@/components/studio/orders/deleted-order";
import { neededTone, neededWords, pieceDetail } from "@/components/studio/orders/list/words";
import { BriefPart } from "@/components/studio/orders/order/brief-part";
import { CustomerPart } from "@/components/studio/orders/order/customer-part";
import { HistoryPart } from "@/components/studio/orders/order/history-part";
import { KeepingPart } from "@/components/studio/orders/order/keeping-part";
import { NextStep } from "@/components/studio/orders/order/next-step";
import { NotesPart } from "@/components/studio/orders/order/notes-part";
import { agreementOf, briefOf, cameFrom, historyRows, mayGo, noteRows, since } from "@/components/studio/orders/order/order-words";
import { PricePart } from "@/components/studio/orders/order/price-part";
import { buttonVariants } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { getDb } from "@/db/client";
import { openItems } from "@/features/orders/agreed";
import { isOrderCode } from "@/features/orders/code";
import { deletedOrder, orderKept } from "@/features/orders/privacy";
import { todayInIndia } from "@/features/orders/schema";
import { isOpen } from "@/features/orders/status";
import { getOrder } from "@/features/orders/studio";
import { listStaff } from "@/features/staff/store";
import { requireStaff } from "@/lib/auth/session";
import { cn } from "@/lib/utils";

type Props = PageProps<"/studio/orders/[orderCode]">;

/** An order ID says nothing about the customer, and it tells several open tabs apart. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { orderCode } = await params;
  return { title: isOrderCode(orderCode) ? `Order ${orderCode}` : "Order" };
}

/** One order: where it stands, who ordered what, what was agreed, and the studio's own notes and history. `?saved=before` comes from the form for an order by hand that was sent a second time (`createManualOrderAction`). */
export default async function StudioOrderPage({ params, searchParams }: Props) {
  const staff = await requireStaff();
  const { orderCode } = await params;
  const db = getDb();
  const order = await getOrder(db, staff, orderCode);
  if (!order) {
    const gone = await deletedOrder(db, staff, orderCode);
    if (!gone) notFound();
    return (
      <>
        <Breadcrumbs items={[{ label: "Orders", href: "/studio/orders" }, { label: orderCode }]} />
        <DeletedOrder orderCode={orderCode} {...gone} />
      </>
    );
  }

  const owner = staff.role === "owner";
  const today = todayInIndia();
  const open = isOpen(order.status);
  // Only a closed order has a last day, and the rule for it is the same as on the page that deletes.
  const [people, keptUntil] = await Promise.all([owner ? listStaff(db) : [], orderKept(db, staff, order.orderCode)]);
  const savedBefore = (await searchParams).saved === "before" && order.source === "manual";
  const needed = neededWords(order, today, { year: true });
  const detail = pieceDetail(order);

  return (
    // One page for each person and order, so that a note somebody began is never shown to another on the same computer.
    <div key={`${staff.id}:${order.orderCode}`}>
      <Breadcrumbs items={[{ label: "Orders", href: "/studio/orders" }, { label: order.orderCode }]} />
      <header className="mb-4 flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        {/* A long name takes more lines, and the button stays beside it where there is room for both. */}
        <div className="min-w-0 flex-1 basis-72">
          <h1 className="type-h3">{order.orderCode}</h1>
          <p className="mt-1 font-semibold wrap-anywhere">{[order.productName, detail].filter(Boolean).join(", ")}</p>
          <p className="mt-0.5 text-(length:--text-small) text-muted">
            <span className={neededTone[needed.mark ?? "none"]}>{needed.text}.</span> {cameFrom(order)}
          </p>
        </div>
        {/* Not fetched ahead: the card has a style of its own, which this page has no use for. */}
        <Link href={`/studio/orders/${order.orderCode}/card`} prefetch={false} className={cn(buttonVariants({ variant: "outline", size: "sm" }), "min-h-11")}>
          Order card
        </Link>
      </header>

      {savedBefore ? (
        <Notice tone="info" title="This order was saved at the first try, so nothing was added twice." className="mb-4">
          <p>It stands here as you sent it then. If you changed something since, write it in a note.</p>
        </Notice>
      ) : null}
      <NextStep
        status={order.status}
        since={since(order)}
        open={openItems(order.approvals)}
        agreement={agreementOf(order, today)}
        assigned={{ id: order.assignedTo, name: order.assignedName }}
        // Someone switched off stays in the list only on the orders still assigned to them, so the order never shows "No one" wrongly.
        people={owner ? people.filter((person) => person.active || person.id === order.assignedTo).map((person) => ({ id: person.id, name: person.active ? person.name : `${person.name} (switched off)` })) : undefined}
      />

      {/* On a wide screen price and notes stand beside everything else, over all three rows, so that neither column waits for the other. The order of the code is that of a phone and of the keyboard. */}
      <div className="mt-8 grid gap-x-12 gap-y-8 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] xl:grid-rows-[auto_auto_1fr]">
        <div className="flex min-w-0 flex-col gap-8">
          <CustomerPart orderCode={order.orderCode} name={order.customerName} phone={order.phone} email={order.email} address={order.addressLines} mayComplete={owner && order.addressMissing} />
          <BriefPart byHand={order.source === "manual"} rows={briefOf(order)} photos={order.photos} />
        </div>
        <div className="flex min-w-0 flex-col gap-8 xl:col-start-2 xl:row-span-3 xl:row-start-1">
          <PricePart of={agreementOf(order, today)} />
          <NotesPart orderCode={order.orderCode} notes={noteRows(order.staffNotes, today)} today={today} />
        </div>
        <div className="min-w-0 xl:col-start-1">
          <HistoryPart rows={historyRows(order.events, order)} />
        </div>
        {owner ? (
          <div className="min-w-0 xl:col-start-1">
            <KeepingPart orderCode={order.orderCode} holdReason={order.holdReason} text={open ? "Nothing can be deleted while the order is open." : keptUntil ? mayGo(order, keptUntil, today) : ""} />
          </div>
        ) : null}
      </div>
    </div>
  );
}
