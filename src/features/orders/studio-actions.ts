"use server";

import { z } from "zod";
import { getDb } from "@/db/client";
import { orderStatuses } from "@/db/schema";
import type { ActionState } from "@/features/staff/actions";
import { logActivity } from "@/features/staff/store";
import { requireOwner, requireStaff } from "@/lib/auth/session";
import { todayInIndia } from "./schema";
import { addOrderNote, assignOrder, changeOrderStatus, finishFollowUp } from "./studio";

const orderCode = z.string().regex(/^RLA-[2-9A-HJ-NP-Z]{5}-[2-9A-HJ-NP-Z]{5}$/);

export async function changeStatusAction(formData: FormData): Promise<ActionState> {
  const staff = await requireStaff();
  const parsed = z.object({ orderCode, status: z.enum(orderStatuses), reason: z.string().trim().max(500) }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Choose a status. A reason may be up to 500 characters." };
  const result = await changeOrderStatus(getDb(), staff, parsed.data.orderCode, parsed.data.status, parsed.data.reason);
  if (result === "reasonNeeded") return { error: "Write a short reason: it is needed when an order is cancelled or moved back." };
  if (result === "same") return { error: "The order already has that status." };
  if (result === "unknown") return { error: "That order could not be found." };
  await logActivity(getDb(), staff, "order.status", `Order ${parsed.data.orderCode} moved to ${parsed.data.status}`, { type: "order", id: parsed.data.orderCode });
  return { done: "Status changed." };
}

export async function addNoteAction(formData: FormData): Promise<ActionState> {
  const staff = await requireStaff();
  const parsed = z
    .object({ orderCode, body: z.string().trim().min(1, "Write the note first.").max(2000, "A note may be up to 2,000 characters."), followUpOn: z.union([z.literal(""), z.iso.date()]) })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Please check the note." };
  if (parsed.data.followUpOn && parsed.data.followUpOn < todayInIndia()) return { error: "Choose today or a later date to follow up on." };
  if (!(await addOrderNote(getDb(), staff, parsed.data.orderCode, parsed.data.body, parsed.data.followUpOn || undefined))) return { error: "That order could not be found." };
  return { done: "Note added." };
}

export async function finishFollowUpAction(formData: FormData): Promise<ActionState> {
  const staff = await requireStaff();
  const noteId = z.uuid().safeParse(formData.get("noteId"));
  if (!noteId.success || !(await finishFollowUp(getDb(), staff, noteId.data))) return { error: "That follow-up could not be found." };
  return { done: "Marked as done." };
}

export async function assignAction(formData: FormData): Promise<ActionState> {
  const owner = await requireOwner();
  const parsed = z.object({ orderCode, staffId: z.union([z.literal(""), z.uuid()]) }).safeParse(Object.fromEntries(formData));
  if (!parsed.success || !(await assignOrder(getDb(), owner, parsed.data.orderCode, parsed.data.staffId || null))) return { error: "That could not be saved." };
  await logActivity(getDb(), owner, "order.assign", `Order ${parsed.data.orderCode} assigned`, { type: "order", id: parsed.data.orderCode });
  return { done: "Saved." };
}
