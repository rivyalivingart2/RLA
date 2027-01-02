import type { Metadata } from "next";
import { ActionForm } from "@/components/studio/action-form";
import { dateTime } from "@/components/studio/format";
import { DeleteReview, ReviewDeletions } from "@/components/studio/reviews/delete-review";
import { StudioHeading } from "@/components/studio/studio-shell";
import { StatusLabel } from "@/components/ui/notice";
import { getDb } from "@/db/client";
import { listReviews } from "@/features/reviews/studio";
import { setReviewStatusAction } from "@/features/reviews/studio-actions";
import { requireOwner } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Reviews" };

const display = { pending: { label: "Waiting", tone: "warning" }, approved: { label: "Shown on the site", tone: "success" }, hidden: { label: "Hidden", tone: "neutral" } } as const;

/** Reviews sent from product pages. Nothing shows on the site until it is approved here. */
export default async function StudioReviewsPage() {
  await requireOwner();
  const reviews = await listReviews(getDb());
  return (
    <>
      <StudioHeading title="Reviews" note="A review shows on its product page only after you approve it. Hide one to take it off again. A hidden one can be deleted for good, for a customer who asks." />
      <ReviewDeletions>
        {reviews.length === 0 ? (
          <p className="text-muted">No reviews yet. When a customer writes one on a product page, it waits here for you.</p>
        ) : (
          <ul>
            {reviews.map((review) => (
              <li key={review.id} className="grid gap-4 border-b border-line py-5 lg:grid-cols-[1fr_auto]">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    <span className="font-semibold">{review.rating} out of 5</span>
                    <StatusLabel tone={display[review.status].tone}>{display[review.status].label}</StatusLabel>
                  </p>
                  <p className="mt-2 whitespace-pre-line">{review.body}</p>
                  <p className="mt-2 text-(length:--text-small) text-muted">
                    {review.authorName}, on {review.productName.en} ({review.productId}), {dateTime(review.createdAt)}
                  </p>
                  {review.hasPhoto ? (
                    <a href={`/studio/files/review/${review.id}`} target="_blank" rel="noopener noreferrer" className="mt-3 block w-32 overflow-hidden rounded-(--radius-image) border border-line">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`/studio/files/review/${review.id}`} alt={`Photo sent with the review by ${review.authorName}`} loading="lazy" className="aspect-square w-full object-cover" />
                    </a>
                  ) : null}
                </div>
                <div className="flex items-start gap-2">
                  {review.status !== "approved" ? (
                    <ActionForm action={setReviewStatusAction} submit="Approve" size="sm">
                      <input type="hidden" name="reviewId" value={review.id} />
                      <input type="hidden" name="status" value="approved" />
                    </ActionForm>
                  ) : null}
                  {review.status !== "hidden" ? (
                    <ActionForm action={setReviewStatusAction} submit="Hide" variant="outline" size="sm">
                      <input type="hidden" name="reviewId" value={review.id} />
                      <input type="hidden" name="status" value="hidden" />
                    </ActionForm>
                  ) : (
                    <DeleteReview reviewId={review.id} author={review.authorName} />
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </ReviewDeletions>
    </>
  );
}
