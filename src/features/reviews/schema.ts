import { z } from "zod";

export const reviewLimits = { name: [2, 80], body: [10, 1000], attemptsPerHour: 6, photoBytes: 3 * 1024 * 1024 } as const;

export type ReviewProblem = "required" | "tooShort" | "tooLong" | "rating" | "consent";

const reviewSchema = z.object({
  rating: z.string().regex(/^[1-5]$/, "rating").transform(Number),
  name: z.string().trim().min(1, "required").min(reviewLimits.name[0], "tooShort").max(reviewLimits.name[1], "tooLong"),
  body: z.string().trim().min(1, "required").min(reviewLimits.body[0], "tooShort").max(reviewLimits.body[1], "tooLong"),
  consent: z.literal("yes", "consent"),
});

export type ReviewInput = { rating: number; name: string; body: string };
export type ReviewCheck = { ok: true; review: ReviewInput } | { ok: false; problems: Record<string, ReviewProblem> };

/** Checks a review on the server before it is saved as "pending". */
export function checkReview(raw: Record<string, string>): ReviewCheck {
  const parsed = reviewSchema.safeParse({ rating: raw.rating ?? "", name: raw.name ?? "", body: raw.body ?? "", consent: raw.consent ?? "" });
  if (parsed.success) return { ok: true, review: { rating: parsed.data.rating, name: parsed.data.name, body: parsed.data.body } };
  const problems: Record<string, ReviewProblem> = {};
  for (const issue of parsed.error.issues) problems[String(issue.path[0])] ??= issue.message as ReviewProblem;
  return { ok: false, problems };
}

/** The average of some ratings to one decimal place, for showing beside the stars. */
export function averageRating(ratings: number[]): number {
  if (ratings.length === 0) return 0;
  return Math.round((ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length) * 10) / 10;
}
