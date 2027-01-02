"use server";

import { refresh, updateTag } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db/client";
import { reviewStatuses } from "@/db/schema";
import type { ActionState } from "@/features/staff/actions";
import { logActivity } from "@/features/staff/store";
import { loginEnded } from "@/lib/auth/constants";
import { requireOwner } from "@/lib/auth/session";
import { logFailure } from "@/lib/log";
import { deleteReview, setReviewStatus } from "./studio";

const gone = "That review could not be found. It may have been deleted.";

/** Runs a change of a review. Undefined when the answer of the database was lost: it may be done all the same, so the website is made anew in any case. */
async function attempt<T>(change: () => Promise<T>): Promise<T | undefined> {
  try {
    return await change();
  } catch (error) {
    logFailure("A review could not be changed", error);
    updateTag("reviews");
    return undefined;
  }
}

/** Shows a review on the website, hides it, or lets it wait again. The form sends `reviewId` and `status`. */
export async function setReviewStatusAction(formData: FormData): Promise<ActionState> {
  const owner = await requireOwner({ stay: true });
  if (!owner) return { error: loginEnded };
  const parsed = z.object({ reviewId: z.uuid(), status: z.enum(reviewStatuses) }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: gone };
  const changed = await attempt(() => setReviewStatus(getDb(), owner, parsed.data.reviewId, parsed.data.status));
  if (changed === undefined) return { error: "It is not certain that this went through. Reload the page to see how it stands now." };
  if (!changed) return { error: gone };
  updateTag("reviews");
  await logActivity(getDb(), owner, "review.status", `Review set to ${parsed.data.status}`, { type: "review", id: parsed.data.reviewId });
  return { done: parsed.data.status === "approved" ? "Approved. It now shows on the product page." : "Saved." };
}

/** Deletes a hidden review for good, with its photo. Only the owner may. The form sends `reviewId`. */
export async function deleteReviewAction(formData: FormData): Promise<ActionState> {
  const owner = await requireOwner({ stay: true });
  if (!owner) return { error: loginEnded };
  const reviewId = z.uuid().safeParse(formData.get("reviewId"));
  if (!reviewId.success) return { error: gone };
  const result = await attempt(() => deleteReview(getDb(), owner, reviewId.data));
  if (result === undefined) return { error: "It is not certain that this review was deleted. Reload the page to see whether it is still there." };
  if (result === "forbidden") return { error: "Only the owner can delete a review." };
  if (result === "notHidden") return { error: "Hide this review first. Only a hidden review can be deleted." };
  // A hidden review is on no page. But its hiding may have been the change whose answer was lost.
  updateTag("reviews");
  refresh();
  return { done: result === "gone" ? "This review was deleted already." : "The review is deleted for good." };
}
