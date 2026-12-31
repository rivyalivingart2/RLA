import { desc, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { products, reviews, type LocalizedText, type ReviewStatus } from "@/db/schema";
import type { Staff } from "@/features/staff/store";
import { readFile, type PrivateFile } from "@/lib/storage";

export type StudioReview = { id: string; productId: string; productName: LocalizedText; rating: number; body: string; authorName: string; hasPhoto: boolean; status: ReviewStatus; createdAt: Date };

/** Every review, newest first, for the Studio screen. */
export async function listReviews(db: Db): Promise<StudioReview[]> {
  const rows = await db
    .select({ id: reviews.id, productId: reviews.productId, productName: products.name, rating: reviews.rating, body: reviews.body, authorName: reviews.authorName, photoKey: reviews.photoKey, status: reviews.status, createdAt: reviews.createdAt })
    .from(reviews)
    .innerJoin(products, eq(products.id, reviews.productId))
    .orderBy(desc(reviews.createdAt))
    .limit(300);
  return rows.map(({ photoKey, ...row }) => ({ ...row, hasPhoto: Boolean(photoKey) }));
}

/** Approves or hides a review. Only the owner calls this. Approval records who approved and when. */
export async function setReviewStatus(db: Db, owner: Staff, reviewId: string, status: ReviewStatus, now = new Date()): Promise<boolean> {
  const approved = status === "approved";
  const changed = await db.update(reviews).set({ status, approvedBy: approved ? owner.id : null, approvedAt: approved ? now : null }).where(eq(reviews.id, reviewId)).returning({ id: reviews.id });
  return changed.length > 0;
}

export async function reviewPhotoFile(db: Db, reviewId: string): Promise<PrivateFile | undefined> {
  if (!/^[0-9a-f-]{36}$/.test(reviewId)) return undefined;
  const [review] = await db.select({ key: reviews.photoKey }).from(reviews).where(eq(reviews.id, reviewId)).limit(1);
  return review?.key ? readFile(db, review.key) : undefined;
}
