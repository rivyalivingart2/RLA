import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { orderCardOf } from "@/components/studio/orders/card/card-doc";
import { CardScreen } from "@/components/studio/orders/card/card-screen";
import "@/components/studio/orders/card/order-card.css";
import { DeletedOrder } from "@/components/studio/orders/deleted-order";
import { Skeleton } from "@/components/ui/notice";
import { getDb } from "@/db/client";
import { isOrderCode } from "@/features/orders/code";
import { deletedOrder } from "@/features/orders/privacy";
import { getOrder, orderPicture } from "@/features/orders/studio";
import { requireStaff } from "@/lib/auth/session";

type Props = PageProps<"/studio/orders/[orderCode]/card">;

/** The browser puts the title on the paper and into the name of a PDF, so it holds the order ID and nothing of the customer. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { orderCode } = await params;
  return { title: isOrderCode(orderCode) ? `Order card ${orderCode}` : "Order card" };
}

/** The card of one order for the workshop, to be printed: outside the Studio menu, for whoever may see the order. */
export default function StudioOrderCardPage(props: Props) {
  return (
    <Suspense fallback={<CardSkeleton />}>
      <Card {...props} />
    </Suspense>
  );
}

async function Card({ params }: Props) {
  const staff = await requireStaff();
  const { orderCode } = await params;
  const order = await getOrder(getDb(), staff, orderCode);
  if (!order) {
    const gone = await deletedOrder(getDb(), staff, orderCode);
    if (!gone) notFound();
    return (
      <main className="wrap py-8">
        <DeletedOrder orderCode={orderCode} deletedAt={gone.deletedAt} />
      </main>
    );
  }
  const picture = await orderPicture(getDb(), staff, orderCode);
  // One screen for each person and order, so that a tick never carries over to another card.
  return <CardScreen key={`${staff.id}:${order.orderCode}`} card={orderCardOf(order, picture, new Date())} />;
}

/** Holds the place of the card while the order is read. */
function CardSkeleton() {
  return (
    <div className="mx-auto w-full max-w-[210mm] px-4 py-4">
      <p role="status" className="sr-only">
        Loading the order card
      </p>
      <Skeleton className="h-40 w-full" />
      <Skeleton className="mt-6 h-[70vh] w-full" />
    </div>
  );
}
