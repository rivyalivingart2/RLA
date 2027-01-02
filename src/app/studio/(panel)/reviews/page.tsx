import type { Metadata } from "next";
import { dateTime } from "@/components/studio/format";
import { PageLinks } from "@/components/studio/page-links";
import { DeleteReview, ReviewChanges, ReviewStatusButton } from "@/components/studio/reviews/review-changes";
import { StudioHeading } from "@/components/studio/studio-shell";
import { ViewSwitch } from "@/components/studio/view-switch";
import { StatusLabel } from "@/components/ui/notice";
import { getDb } from "@/db/client";
import { readReviewView, reviewsHref } from "@/features/reviews/list-view";
import { listReviews, type StudioReview } from "@/features/reviews/studio";
import { requireOwner } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Reviews" };

const display = { pending: { label: "Waiting", tone: "warning" }, approved: { label: "Shown on the site", tone: "success" }, hidden: { label: "Hidden", tone: "neutral" } } as const;

/** The choices above the list, and what stands in its place when there is nothing to show. */
const choices = [
  { status: "", label: "All", none: "No reviews yet. When a customer writes one on a product page, it waits here for you." },
  { status: "pending", label: "Waiting", none: "No review waits for you just now." },
  { status: "approved", label: "Shown", none: "No review is shown on the site just now." },
  { status: "hidden", label: "Hidden", none: "No review is hidden." },
] as const;

/** Reviews sent from product pages. Nothing shows on the site until it is approved here. The status and the page are kept in the address (`reviewsHref`). */
export default async function StudioReviewsPage({ searchParams }: PageProps<"/studio/reviews">) {
  const owner = await requireOwner();
  const at = readReviewView(await searchParams);
  const { reviews, counts, page, pages } = await listReviews(getDb(), owner, at);
  const all = counts.pending + counts.approved + counts.hidden;
  return (
    <>
      <StudioHeading title="Reviews" note="A review shows on its product page only after you approve it. Hide one to take it off again. A hidden one can be deleted for good, for a customer who asks." />
      <ViewSwitch
        label="Which reviews are shown"
        views={choices.map(({ status, label }) => ({ text: `${label} (${(status ? counts[status] : all).toLocaleString("en-IN")})`, href: reviewsHref({ status }), current: at.status === status }))}
      />
      {/* Made anew with the choice and the page, so that what was said of one list never stands above another. */}
      <ReviewChanges key={reviewsHref(at)}>
        {reviews.length === 0 ? (
          <p className="mt-2 text-muted">{choices.find((choice) => choice.status === (all === 0 ? "" : at.status))?.none}</p>
        ) : (
          <ul role="list">
            {reviews.map((review) => (
              <ReviewRow key={review.id} review={review} />
            ))}
          </ul>
        )}
      </ReviewChanges>
      <PageLinks label="Pages of the reviews" page={page} pages={pages} hrefFor={(next) => reviewsHref({ ...at, page: next })} />
    </>
  );
}

function ReviewRow({ review }: { review: StudioReview }) {
  return (
    <li className="grid gap-4 border-b border-line py-5 lg:grid-cols-[1fr_auto]">
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="font-semibold">{review.rating} out of 5</span>
          <StatusLabel tone={display[review.status].tone}>{display[review.status].label}</StatusLabel>
        </p>
        <p className="mt-2 whitespace-pre-line wrap-anywhere">{review.body}</p>
        <p className="mt-2 text-(length:--text-small) text-muted wrap-anywhere">
          {review.authorName}, on {review.productName.en} ({review.productId}), {dateTime(review.createdAt)}
        </p>
        {review.hasPhoto ? (
          <a href={`/studio/files/review/${review.id}`} target="_blank" rel="noopener noreferrer" className="mt-3 block w-32 overflow-hidden rounded-(--radius-image) border border-line">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/studio/files/review/${review.id}`} alt={`Photo sent with the review by ${review.authorName}`} loading="lazy" className="aspect-square w-full object-cover" />
          </a>
        ) : null}
      </div>
      <div className="flex flex-wrap items-start gap-2">
        {review.status === "approved" ? null : <ReviewStatusButton reviewId={review.id} author={review.authorName} to="approved" />}
        {review.status === "hidden" ? <DeleteReview reviewId={review.id} author={review.authorName} /> : <ReviewStatusButton reviewId={review.id} author={review.authorName} to="hidden" />}
      </div>
    </li>
  );
}
