import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import { Suspense } from "react";
import { Breadcrumbs } from "@/components/studio/breadcrumbs";
import { FormSkeleton } from "@/components/studio/content/form-skeleton";
import { NewOrder } from "@/components/studio/orders/manual/new-order";
import { StudioHeading } from "@/components/studio/studio-shell";
import { customOrderFields } from "@/features/orders/custom";
import { manualQuestions } from "@/features/orders/manual";
import { todayInIndia } from "@/features/orders/schema";
import { priceLine, startingPrice } from "@/features/products/price";
import { getProducts } from "@/features/products/queries";
import { getDictionary } from "@/i18n/dictionaries";
import { requireOwner } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Add an order" };

/** The owner types in an order that did not come from the website. Saving it opens the order's own page. */
export default function StudioNewOrderPage() {
  return (
    <Suspense fallback={<FormSkeleton fields={6} />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  const owner = await requireOwner();
  const t = getDictionary("en");
  const pieces = (await getProducts("en")).map((product) => ({ id: product.id, product: product.slug, name: product.name, price: priceLine(startingPrice(product), "en", t) }));
  return (
    <>
      <Breadcrumbs items={[{ label: "Orders", href: "/studio/orders" }, { label: "Add an order" }]} />
      <StudioHeading title="Add an order" note="For an order that came by WhatsApp, by phone or with a visit. Only the first two parts are needed. No message is sent to the customer." />
      {/* One form for each person: what one typed is never shown to another on the same computer. */}
      <NewOrder key={owner.id} pieces={pieces} customFields={manualQuestions(customOrderFields())} today={todayInIndia()} orderId={randomUUID()} />
    </>
  );
}
