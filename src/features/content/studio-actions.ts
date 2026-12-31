"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db/client";
import { contentStatuses } from "@/db/schema";
import { todayInIndia } from "@/features/orders/schema";
import type { ActionState } from "@/features/staff/actions";
import { logActivity } from "@/features/staff/store";
import { requireOwner, requireStaff } from "@/lib/auth/session";
import { listContent, setContentStatus, updateFaq } from "./studio";

const tags = { page: "pages", faq: "faqs", post: "journal" } as const;

/** Publishes, hides or returns to draft the ticked items of one kind. Only the owner may. */
export async function setContentStatusAction(formData: FormData): Promise<ActionState> {
  const owner = await requireOwner();
  const everything = formData.get("all") === "yes";
  const parsed = z
    .object({ kind: z.enum(["page", "faq", "post"]), status: z.enum(contentStatuses), slugs: z.array(z.string().regex(/^[a-z0-9-]{1,200}$/)).max(300) })
    .safeParse({ kind: formData.get("kind"), status: formData.get("status"), slugs: everything ? [] : formData.getAll("slug") });
  if (!parsed.success) return { error: "Please check the form." };
  const { kind } = parsed.data;
  // "Every item" means every item of this kind, read here on the server, not a list sent by the browser.
  const slugs = everything ? (await listContent(getDb())).filter((row) => row.kind === kind).map((row) => row.slug) : parsed.data.slugs;
  if (slugs.length === 0) return { error: "Tick at least one item first." };
  const changed = await setContentStatus(getDb(), kind, slugs, parsed.data.status, todayInIndia());
  await logActivity(getDb(), owner, "content.status", `${changed} ${kind} item(s) set to ${parsed.data.status}`);
  updateTag(tags[kind]);
  return { done: `${changed} ${changed === 1 ? "item is" : "items are"} now ${parsed.data.status}.` };
}

/** Saves the wording of a question and answer. Staff may edit; publishing stays with the owner. */
export async function updateFaqAction(formData: FormData): Promise<ActionState> {
  const staff = await requireStaff();
  const parsed = z
    .object({ slug: z.string().regex(/^[a-z0-9-]{1,200}$/), question: z.string().trim().min(5, "Write the question.").max(300), answer: z.string().trim().min(10, "Write the answer.").max(4000) })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Please check the form." };
  if (!(await updateFaq(getDb(), parsed.data.slug, parsed.data))) return { error: "That question could not be found." };
  await logActivity(getDb(), staff, "faq.edit", `Edited the question "${parsed.data.question.slice(0, 80)}"`, { type: "faq", id: parsed.data.slug });
  updateTag("faqs");
  return { done: "Saved." };
}
