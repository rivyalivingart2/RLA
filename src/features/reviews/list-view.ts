/*
 * Which reviews the Reviews screen shows: the status and the page a person
 * chose, as they stand in the address. Plain code, so the browser can use it.
 */
import { reviewStatuses, type ReviewStatus } from "@/db/schema";
import { askedPage } from "@/lib/pages";

/** An empty status means every review. */
export type ReviewView = { status: ReviewStatus | ""; page: number };

/** Reads the address. What is not known counts as not said. */
export const readReviewView = (query: Record<string, string | string[] | undefined>): ReviewView => ({
  status: reviewStatuses.find((status) => status === query.status) ?? "",
  page: askedPage(query.page),
});

/** The address of the screen with this status and page. Only what differs from the first page of all is written down. */
export function reviewsHref({ status = "", page = 1 }: Partial<ReviewView> = {}): string {
  const query = new URLSearchParams();
  if (status) query.set("status", status);
  if (page > 1) query.set("page", String(page));
  return `/studio/reviews${query.size > 0 ? `?${query}` : ""}`;
}
