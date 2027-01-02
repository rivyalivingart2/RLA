import { count, desc, eq, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { activityLog, products, reviews, type LocalizedText, type ReviewStatus } from "@/db/schema";
import { isUuid } from "@/features/products/doc";
import type { Staff } from "@/features/staff/store";
import { pageOf } from "@/lib/pages";
import { deleteFolder, readFile, wasStopped, type PrivateFile } from "@/lib/storage";
import type { ReviewView } from "./list-view";

export type StudioReview = { id: string; productId: string; productName: LocalizedText; rating: number; body: string; authorName: string; hasPhoto: boolean; status: ReviewStatus; createdAt: Date };

export const reviewsPerPage = 100;
/** `counts` is how many reviews there are of each status, whatever is chosen, and `total` how many the choice leaves. `page` is the page that is shown: the last one when a later one was asked for. */
export type ReviewPage = { reviews: StudioReview[]; counts: Record<ReviewStatus, number>; total: number; page: number; pages: number };

/** One page of the reviews with the chosen status, or of all of them, newest first. Empty for anybody but the owner. */
export async function listReviews(db: Db, staff: Staff, { status = "", page = 1 }: Partial<ReviewView> = {}): Promise<ReviewPage> {
  const counts: ReviewPage["counts"] = { pending: 0, approved: 0, hidden: 0 };
  if (staff.role !== "owner") return { reviews: [], counts, total: 0, page: 1, pages: 1 };
  for (const row of await db.select({ status: reviews.status, total: count() }).from(reviews).groupBy(reviews.status)) counts[row.status] = row.total;
  const total = status ? counts[status] : counts.pending + counts.approved + counts.hidden;
  const { skip, ...at } = pageOf(total, page, reviewsPerPage);
  const rows = await db
    .select({ id: reviews.id, productId: reviews.productId, productName: products.name, rating: reviews.rating, body: reviews.body, authorName: reviews.authorName, photoKey: reviews.photoKey, status: reviews.status, createdAt: reviews.createdAt })
    .from(reviews)
    .innerJoin(products, eq(products.id, reviews.productId))
    .where(status ? eq(reviews.status, status) : undefined)
    .orderBy(desc(reviews.createdAt), desc(reviews.id))
    .limit(reviewsPerPage)
    .offset(skip);
  return { ...at, total, counts, reviews: rows.map(({ photoKey, ...row }) => ({ ...row, hasPhoto: Boolean(photoKey) })) };
}

/** Approves or hides a review. Only the owner may. Approval records who approved and when. */
export async function setReviewStatus(db: Db, owner: Staff, reviewId: string, status: ReviewStatus, now = new Date()): Promise<boolean> {
  if (owner.role !== "owner") return false;
  const approved = status === "approved";
  const changed = await db.update(reviews).set({ status, approvedBy: approved ? owner.id : null, approvedAt: approved ? now : null }).where(eq(reviews.id, reviewId)).returning({ id: reviews.id });
  return changed.length > 0;
}

/**
 * Deletes a hidden review for good, with its photo, for a customer who asks.
 * Only the owner may. A review that is shown or waiting is hidden first, so
 * that nothing on the website disappears by one press (`notHidden`, also when
 * somebody showed it again a moment ago). The line in the activity log names
 * no one; if it cannot be written, nothing is deleted. The earlier lines about
 * a review never held a name or a word of it.
 */
export async function deleteReview(db: Db, staff: Staff, reviewId: string, now = new Date()): Promise<"done" | "forbidden" | "notHidden" | "gone"> {
  if (staff.role !== "owner") return "forbidden";
  if (!isUuid(reviewId)) return "gone";
  try {
    await db.batch([
      // Holds the review until the end, and stops everything (a division by zero) when it is gone or not hidden.
      db.execute(sql`select 1 / count(*) as held from (select 1 from ${reviews} where ${reviews.id} = ${reviewId} and ${reviews.status} = 'hidden' for update) as held`),
      db.insert(activityLog).values({ staffId: staff.id, staffName: staff.name, action: "review.delete", summary: "Deleted a hidden review for good", entityType: "review", entityId: reviewId, createdAt: now }),
      deleteFolder(db, `reviews/${reviewId}/`),
      db.delete(reviews).where(eq(reviews.id, reviewId)),
    ]);
    return "done";
  } catch (error) {
    if (!wasStopped(error)) throw error;
    return (await db.$count(reviews, eq(reviews.id, reviewId))) > 0 ? "notHidden" : "gone";
  }
}

export async function reviewPhotoFile(db: Db, reviewId: string): Promise<PrivateFile | undefined> {
  if (!/^[0-9a-f-]{36}$/.test(reviewId)) return undefined;
  const [review] = await db.select({ key: reviews.photoKey }).from(reviews).where(eq(reviews.id, reviewId)).limit(1);
  return review?.key ? readFile(db, review.key) : undefined;
}
