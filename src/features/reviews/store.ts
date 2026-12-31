import { randomUUID } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { reviews } from "@/db/schema";
import type { PreparedImage } from "@/features/media/images";
import type { Locale } from "@/i18n/config";
import { storeFile } from "@/lib/storage";
import type { ReviewInput } from "./schema";

export type PublicReview = { id: string; rating: number; body: string; authorName: string; createdAt: Date };

/**
 * Saves a visitor's review as "pending". It is not shown anywhere until staff
 * approve it in Studio. A photo, if sent, goes to private storage with it.
 */
export async function savePendingReview(db: Db, productId: string, review: ReviewInput, locale: Locale, photo?: PreparedImage): Promise<void> {
  const id = randomUUID();
  const photoKey = photo ? `reviews/${id}/${randomUUID()}.webp` : null;
  const insert = db.insert(reviews).values({ id, productId, rating: review.rating, body: review.body, authorName: review.name, photoKey, locale });
  if (photo && photoKey) await db.batch([storeFile(db, { key: photoKey, contentType: photo.contentType, data: photo.data }), insert]);
  else await insert;
}

/** The approved reviews of a product, newest first. Pending and hidden ones are never returned. */
export async function loadApprovedReviews(db: Db, productId: string): Promise<PublicReview[]> {
  return db
    .select({ id: reviews.id, rating: reviews.rating, body: reviews.body, authorName: reviews.authorName, createdAt: reviews.createdAt })
    .from(reviews)
    .where(and(eq(reviews.productId, productId), eq(reviews.status, "approved")))
    .orderBy(desc(reviews.createdAt));
}
