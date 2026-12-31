import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { getDb } from "@/db/client";
import { loadApprovedReviews, type PublicReview } from "./store";

/** A product's approved reviews. Empty when there are none, and on a computer with no database. */
export async function getApprovedReviews(productId: string): Promise<PublicReview[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("reviews");
  if (!process.env.DATABASE_URL) return [];
  return loadApprovedReviews(getDb(), productId);
}
