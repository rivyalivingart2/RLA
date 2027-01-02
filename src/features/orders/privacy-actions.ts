"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db/client";
import type { ActionState } from "@/features/staff/actions";
import { loginEnded } from "@/lib/auth/constants";
import { requireOwner } from "@/lib/auth/session";
import { logFailure } from "@/lib/log";
import { deletedAtOnce, deleteTicked, findCustomer, type CustomerLine, type DeletionReason, type DeletionRefusal, type DeletionResult } from "./privacy";
import { todayInIndia } from "./schema";

/*
 * The buttons of the page on deleting customers' data. What may be deleted is
 * decided in privacy.ts, in the same transaction that deletes. What is
 * searched for is a phone number or an email address, so it travels as an
 * action and never stands in the address of a page.
 */

const cannotBeSent = "That could not be sent. Reload the page and try again.";

/** `lines` is every order of the person, the newest first. It is empty when there is none. */
export type CustomerAnswer = { ok: true; lines: CustomerLine[] } | { ok: false; error: string };

/** Finds the orders of a customer who asked: `{ search }`, an order ID, an email address or a whole phone number in any way of writing it. Only the owner may. */
export async function findCustomerAction(input: { search: string }): Promise<CustomerAnswer> {
  const owner = await requireOwner({ stay: true });
  if (!owner) return { ok: false, error: loginEnded };
  const parsed = z.object({ search: z.string().max(200) }).safeParse(input);
  if (!parsed.success) return { ok: false, error: cannotBeSent };
  try {
    const lines = await findCustomer(getDb(), owner, parsed.data.search);
    return lines ? { ok: true, lines } : { ok: false, error: "Write the whole phone number, the whole email address or the order ID, such as RLA-7KQ4M-X2PDB." };
  } catch (error) {
    logFailure("The orders of a customer could not be looked up", error);
    return { ok: false, error: "The orders could not be looked up just now. Please try again." };
  }
}

/** What a deletion answers: `done` names what is deleted, `error` what is not and why. Both may be there. `deleted` holds the database ids. */
export type DeletionAnswer = ActionState & { deleted?: string[] };

const ids = z.array(z.uuid()).max(deletedAtOnce);
const why: Record<DeletionRefusal, string> = {
  forbidden: "Only the owner can delete a customer's data.",
  open: "is not finished, so it was not deleted. Deliver or cancel it first.",
  held: "is on hold, so it was not deleted.",
  notDue: "is not due any more, because something was added to it a moment ago. It was not deleted.",
  gone: "was deleted already.",
};
const orderIds = (list: { orderCode?: string }[]) => list.flatMap((item) => item.orderCode ?? []).join(", ");

/** The result in sentences. `photosOnly` are the ids of which only the photos were to go. */
function inWords({ deleted, refused, uncertain }: DeletionResult, photosOnly: ReadonlySet<string>): DeletionAnswer {
  const photos = deleted.filter((item) => photosOnly.has(item.id));
  const whole = deleted.filter((item) => !photosOnly.has(item.id));
  const done = [
    ...(whole.length > 0 ? [`${whole.length === 1 ? "Deleted for good: the data of order" : `Deleted for good: the data of ${whole.length} orders,`} ${orderIds(whole)}.`] : []),
    ...(photos.length > 0 ? [`${photos.length === 1 ? "The photos of this order are deleted for good:" : `The photos of ${photos.length} orders are deleted for good:`} ${orderIds(photos)}.`] : []),
  ].join(" ");
  const error = [
    ...refused.map((item) => (item.why === "forbidden" ? why.forbidden : item.orderCode ? `Order ${item.orderCode} ${why[item.why]}` : "One of the orders was deleted already.")),
    ...(uncertain.length > 0 ? [`It is not certain that ${uncertain.length === 1 ? "one of the orders was" : `${uncertain.length} of the orders were`} deleted. Reload the page to see what is still there.`] : []),
  ].join(" ");
  return { ...(done ? { done } : {}), ...(error ? { error } : {}), deleted: deleted.map((item) => item.id) };
}

/** Deletes what the form ticked. `reason` gives the reason, or a sentence when it cannot be read; it is asked once the login is checked. */
async function remove(formData: FormData, reason: () => DeletionReason | string): Promise<DeletionAnswer> {
  const owner = await requireOwner({ stay: true });
  if (!owner) return { error: loginEnded };
  const parsed = z.object({ whole: ids, photos: ids }).safeParse({ whole: formData.getAll("order"), photos: formData.getAll("photos") });
  if (!parsed.success) return { error: formData.getAll("order").length + formData.getAll("photos").length > deletedAtOnce ? `Tick at most ${deletedAtOnce} at a time.` : cannotBeSent };
  const whole = new Set(parsed.data.whole);
  // The photos of an order that is deleted as a whole go with it.
  const photos = new Set(parsed.data.photos.filter((id) => !whole.has(id)));
  if (whole.size + photos.size === 0) return { error: "Tick at least one order first." };
  if (whole.size + photos.size > deletedAtOnce) return { error: `Tick at most ${deletedAtOnce} at a time.` };
  const given = reason();
  if (typeof given === "string") return { error: given };
  const result = await deleteTicked(getDb(), owner, [...[...whole].map((id) => ({ id, what: "order" as const })), ...[...photos].map((id) => ({ id, what: "photos" as const }))], given);
  refresh();
  return inWords(result, photos);
}

/**
 * Deletes what is due and was ticked. Only the owner may. The form sends, by
 * the database id, `order` for each order that goes as a whole and `photos`
 * for each of which only the photos go. That it is still due, closed and not
 * on hold is looked at again.
 */
export async function deleteDueAction(formData: FormData): Promise<DeletionAnswer> {
  return remove(formData, () => ({ by: "period" }));
}

/**
 * Deletes what a customer asked for, whether it is due or not. Only the owner
 * may. The form sends `order` and `photos` as above, and `askedOn`, the day of
 * the request (YYYY-MM-DD). An open order and a hold stop it here too.
 */
export async function deleteOnRequestAction(formData: FormData): Promise<DeletionAnswer> {
  const today = todayInIndia();
  const askedOn = z.iso.date().safeParse(formData.get("askedOn"));
  return remove(formData, () => {
    if (!askedOn.success) return "Choose the day on which the customer asked for it.";
    // A year that was mistyped would stand in the log for good.
    const yearAgo = `${Number(today.slice(0, 4)) - 1}${today.slice(4)}`;
    return askedOn.data > today || askedOn.data < yearAgo ? "Choose the day on which the customer asked for it: today, or a day within the last year." : { by: "request", askedOn: askedOn.data };
  });
}
