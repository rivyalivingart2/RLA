import { Star } from "lucide-react";
import { getApprovedReviews } from "@/features/reviews/queries";
import { averageRating } from "@/features/reviews/schema";
import { format } from "@/i18n/dictionaries";
import { getText } from "@/i18n/server";
import { ReviewForm } from "./review-form";

function Stars({ rating, label }: { rating: number; label: string }) {
  return (
    <span role="img" aria-label={label} className="flex gap-0.5">
      {[1, 2, 3, 4, 5].map((value) => (
        <Star key={value} aria-hidden="true" className={value <= Math.round(rating) ? "size-4 fill-gold text-gold" : "size-4 text-line-strong"} />
      ))}
    </span>
  );
}

/**
 * A product's approved reviews and the button to write one. With no approved
 * review there is no heading, no stars and no count: only the button.
 */
export async function ProductReviews({ productId, productSlug }: { productId: string; productSlug: string }) {
  const { locale, t } = await getText();
  const reviews = await getApprovedReviews(productId);
  const labels = t.reviews;
  const form = <ReviewForm product={productSlug} locale={locale} labels={labels} />;
  if (reviews.length === 0) return <div className="mt-(--section-space)">{form}</div>;

  const average = averageRating(reviews.map((review) => review.rating));
  const date = new Intl.DateTimeFormat(`${locale}-IN`, { dateStyle: "long", timeZone: "Asia/Kolkata" });
  return (
    <section aria-labelledby="reviews" className="mt-(--section-space)">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id="reviews" className="type-h2">
            {labels.title}
          </h2>
          <p className="mt-2 flex items-center gap-3 text-muted">
            <Stars rating={average} label={format(labels.ratingOf, { rating: average })} />
            {format(reviews.length === 1 ? labels.summaryOne : labels.summary, { average, count: reviews.length })}
          </p>
        </div>
        {form}
      </div>
      <ul className="mt-6 grid gap-x-12 lg:grid-cols-2">
        {reviews.map((review) => (
          <li key={review.id} className="border-b border-line py-5">
            <Stars rating={review.rating} label={format(labels.ratingOf, { rating: review.rating })} />
            <p className="mt-3 whitespace-pre-line">{review.body}</p>
            <p className="type-caption mt-3">
              {review.authorName}, {date.format(review.createdAt)}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
