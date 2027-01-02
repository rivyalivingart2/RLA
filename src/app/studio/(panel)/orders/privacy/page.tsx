import type { Metadata } from "next";
import { Breadcrumbs } from "@/components/studio/breadcrumbs";
import { PrivacyNote } from "@/components/studio/instagram/privacy-note";
import { AskedPart } from "@/components/studio/orders/privacy/asked-part";
import { DuePart } from "@/components/studio/orders/privacy/due-part";
import { dueRow, keptLong } from "@/components/studio/orders/privacy/due-rows";
import { NotDeletedHere } from "@/components/studio/orders/privacy/not-here";
import { StudioHeading } from "@/components/studio/studio-shell";
import { ViewSwitch } from "@/components/studio/view-switch";
import { getDb } from "@/db/client";
import { isOrderCode } from "@/features/orders/code";
import { listDue, orderPrivacy, ordersMissingInPrivacy } from "@/features/orders/privacy";
import { todayInIndia } from "@/features/orders/schema";
import { requireOwner } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Customers' data" };

/**
 * Deleting customers' data, for the owner: what is due by the rules of the
 * privacy page, or (`?view=asked`) what a customer asked for. A link from an
 * order brings its ID along as `?order=`. An order ID says nothing about
 * anybody; a phone number or a name never stands in the address.
 */
export default async function StudioPrivacyPage({ searchParams }: PageProps<"/studio/orders/privacy">) {
  const owner = await requireOwner();
  const query = await searchParams;
  const order = typeof query.order === "string" && isOrderCode(query.order) ? query.order : "";
  const view = order || query.view === "asked" ? "asked" : "due";
  const [{ due, held, more }, missing] = await Promise.all([listDue(getDb(), owner), ordersMissingInPrivacy(getDb(), owner)]);
  const today = todayInIndia();

  return (
    <>
      <Breadcrumbs items={[{ label: "Orders", href: "/studio/orders" }, { label: "Customers' data" }]} />
      <StudioHeading title="Customers' data" note="Nothing is deleted by itself. You tick what may go, and Studio shows once more exactly what goes before it is deleted." />
      {/* Only one part is on the page, so the ticks of the two never mix. */}
      <ViewSwitch
        label="Parts of this page"
        views={[
          { text: `Due now (${due.length}${more ? "+" : ""})`, href: "/studio/orders/privacy", current: view === "due" },
          { text: "A customer asked", href: "/studio/orders/privacy?view=asked", current: view === "asked" },
        ]}
      />
      <div className="max-w-3xl">
        {view === "asked" ? (
          <AskedPart key={order} order={order} today={today} />
        ) : (
          <DuePart due={due.map((line) => dueRow(line, today))} held={held.map((line) => dueRow(line, today))} more={more} keptLong={keptLong} />
        )}
        <NotDeletedHere />
        {missing ? (
          <div className="mt-10">
            <PrivacyNote pageId={missing.pageId} sentences={orderPrivacy} missing="The privacy page does not say yet all that you keep about an order, and what stays after a deletion." />
          </div>
        ) : null}
      </div>
    </>
  );
}
