import { MessageCircle } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/studio/action-form";
import { calendarDate, dateTime } from "@/components/studio/format";
import { StudioHeading } from "@/components/studio/studio-shell";
import { buttonVariants } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { StatusLabel } from "@/components/ui/notice";
import { getDb } from "@/db/client";
import { orderStatuses } from "@/db/schema";
import { orderStatusDisplay } from "@/features/orders/status";
import { getOrder } from "@/features/orders/studio";
import { addNoteAction, assignAction, changeStatusAction, finishFollowUpAction } from "@/features/orders/studio-actions";
import { listStaff } from "@/features/staff/store";
import { requireStaff } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Order" };

/** One order: what the customer sent, its photos, and the studio's own status, notes and history. */
export default async function StudioOrderPage({ params }: PageProps<"/studio/orders/[orderCode]">) {
  const staff = await requireStaff();
  const order = await getOrder(getDb(), staff, (await params).orderCode);
  if (!order) notFound();
  // Someone switched off stays in the list only on the orders still assigned to them, so the order never shows "No one" wrongly.
  const people = staff.role === "owner" ? (await listStaff(getDb())).filter((person) => person.active || person.id === order.assignedTo) : [];
  const status = orderStatusDisplay[order.status];
  const facts: [string, string][] = [
    ["Piece", order.productId ? `${order.productName} (${order.productId})` : order.productName],
    ...(order.variantName ? [["Size or option", order.variantName] as [string, string]] : []),
    ...(order.quantity > 1 ? [["Quantity", String(order.quantity)] as [string, string]] : []),
    ["Price", order.priceInr ? `₹${order.priceInr.toLocaleString("en-IN")}` : "To be confirmed"],
    ...order.answers.map(({ question, answer }) => [question, answer] as [string, string]),
    ...(order.notes ? [["Customer's notes", order.notes] as [string, string]] : []),
    ["Needed by", order.neededBy ? calendarDate(order.neededBy) : "No date given"],
    ["Ordered", `${dateTime(order.createdAt)}, in ${{ en: "English", hi: "Hindi", gu: "Gujarati" }[order.locale] ?? order.locale}`],
  ];

  return (
    <>
      <p className="mb-2 text-(length:--text-small)">
        <Link href="/studio/orders" className="link-underline text-muted hover:text-accent-strong">
          Orders
        </Link>
      </p>
      <StudioHeading title={order.orderCode}>
        <StatusLabel tone={status.tone}>{status.label}</StatusLabel>
      </StudioHeading>

      <div className="grid gap-x-12 gap-y-10 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div>
          <section aria-labelledby="customer">
            <h2 id="customer" className="type-studio-heading">
              Customer
            </h2>
            <p className="mt-2">{order.customerName}</p>
            <p className="text-muted">
              +{order.phone}
              {order.email ? `, ${order.email}` : ""}
            </p>
            <p className="whitespace-pre-line text-muted">{order.addressLines.join("\n")}</p>
            <a href={`https://wa.me/${order.phone}`} target="_blank" rel="noopener noreferrer" className={`${buttonVariants({ variant: "outline", size: "sm" })} mt-3`}>
              <MessageCircle aria-hidden="true" /> Open WhatsApp chat
            </a>
          </section>

          <section aria-labelledby="brief" className="mt-8">
            <h2 id="brief" className="type-studio-heading">
              What the customer sent
            </h2>
            <dl className="mt-2">
              {facts.map(([label, value]) => (
                <div key={label} className="grid gap-x-6 gap-y-0.5 border-b border-line py-2.5 sm:grid-cols-[14rem_1fr]">
                  <dt className="text-(length:--text-small) text-muted">{label}</dt>
                  <dd className="whitespace-pre-line break-words">{value}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section aria-labelledby="photos" className="mt-8">
            <h2 id="photos" className="type-studio-heading">
              Reference photos
            </h2>
            {order.photos.length === 0 ? (
              <p className="mt-2 text-(length:--text-small) text-muted">The customer sent no photos.</p>
            ) : (
              <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {order.photos.map((photo, index) => (
                  <li key={photo.id}>
                    <a href={`/studio/files/order/${photo.id}`} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-(--radius-image) border border-line bg-surface">
                      {/* A private file, served only to logged-in staff, so it is not run through the public image optimizer. */}
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`/studio/files/order/${photo.id}`} alt={`Reference photo ${index + 1} from ${order.customerName}`} loading="lazy" className="aspect-square w-full object-cover" />
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <div>
          <section aria-labelledby="status" className="card p-5">
            <h2 id="status" className="type-studio-heading">
              Change status
            </h2>
            <ActionForm action={changeStatusAction} submit="Save status" className="mt-3 flex flex-col gap-4">
              <input type="hidden" name="orderCode" value={order.orderCode} />
              <Field label="Status" required>
                <Select name="status" defaultValue={order.status}>
                  {orderStatuses.map((value) => (
                    <option key={value} value={value}>
                      {orderStatusDisplay[value].label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Reason" hint="Needed when an order is cancelled or moved back. It is kept in the history.">
                <Input name="reason" maxLength={500} />
              </Field>
            </ActionForm>
          </section>

          {staff.role === "owner" ? (
            <section aria-labelledby="assign" className="card mt-4 p-5">
              <h2 id="assign" className="type-studio-heading">
                Assigned to
              </h2>
              <ActionForm action={assignAction} submit="Save" variant="outline" className="mt-3 flex flex-col gap-4">
                <input type="hidden" name="orderCode" value={order.orderCode} />
                <Select name="staffId" defaultValue={order.assignedTo ?? ""} aria-label="Assigned to">
                  <option value="">No one</option>
                  {people.map((person) => (
                    <option key={person.id} value={person.id}>
                      {person.name}
                      {person.active ? "" : " (switched off)"}
                    </option>
                  ))}
                </Select>
              </ActionForm>
            </section>
          ) : null}

          <section aria-labelledby="notes" className="mt-8">
            <h2 id="notes" className="type-studio-heading">
              Studio notes
            </h2>
            <ActionForm action={addNoteAction} submit="Add note" variant="outline" resetOnDone className="mt-3 flex flex-col gap-4">
              <input type="hidden" name="orderCode" value={order.orderCode} />
              <Field label="Note" hint="Only staff see notes. The customer's own words above are never changed." required>
                <Textarea name="body" rows={3} maxLength={2000} />
              </Field>
              <Field label="Follow up on" optionalText="optional">
                <Input name="followUpOn" type="date" className="max-w-56" />
              </Field>
            </ActionForm>
            <ul className="mt-4">
              {order.staffNotes.map((note) => (
                <li key={note.id} className="border-b border-line py-3">
                  <p className="whitespace-pre-line">{note.body}</p>
                  <p className="mt-1 text-(length:--text-small) text-muted">
                    {note.by ?? "Someone"}, {dateTime(note.createdAt)}
                    {note.followUpOn ? `. Follow up on ${calendarDate(note.followUpOn)}${note.followUpDoneAt ? " (done)" : ""}` : ""}
                  </p>
                  {note.followUpOn && !note.followUpDoneAt ? (
                    <ActionForm action={finishFollowUpAction} submit="Follow-up done" variant="ghost" size="sm" className="mt-1">
                      <input type="hidden" name="noteId" value={note.id} />
                    </ActionForm>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="history" className="mt-8">
            <h2 id="history" className="type-studio-heading">
              History
            </h2>
            <ol className="mt-2">
              {order.events.map((event, index) => (
                <li key={index} className="border-b border-line py-2.5 text-(length:--text-small)">
                  <span className="block text-foreground">
                    {event.type === "status" && event.toStatus
                      ? event.fromStatus
                        ? `${orderStatusDisplay[event.fromStatus].label} to ${orderStatusDisplay[event.toStatus].label}`
                        : "Order received from the website"
                      : (event.reason ?? "Changed")}
                  </span>
                  {event.type === "status" && event.reason ? <span className="block text-muted">Reason: {event.reason}</span> : null}
                  <span className="text-muted">
                    {event.by ? `${event.by}, ` : ""}
                    {dateTime(event.createdAt)}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>
    </>
  );
}
