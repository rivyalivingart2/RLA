"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db/client";
import { reviewStatuses } from "@/db/schema";
import type { ActionState } from "@/features/staff/actions";
import { logActivity } from "@/features/staff/store";
import { requireOwner } from "@/lib/auth/session";
import { setReviewStatus } from "./studio";

export async function setReviewStatusAction(formData: FormData): Promise<ActionState> {
  const owner = await requireOwner();
  const parsed = z.object({ reviewId: z.uuid(), status: z.enum(reviewStatuses) }).safeParse(Object.fromEntries(formData));
  if (!parsed.success || !(await setReviewStatus(getDb(), owner, parsed.data.reviewId, parsed.data.status))) return { error: "That review could not be found." };
  await logActivity(getDb(), owner, "review.status", `Review set to ${parsed.data.status}`, { type: "review", id: parsed.data.reviewId });
  updateTag("reviews");
  return { done: parsed.data.status === "approved" ? "Approved. It now shows on the product page." : "Saved." };
}
