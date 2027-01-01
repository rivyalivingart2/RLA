"use server";

import { headers } from "next/headers";
import { getDb } from "@/db/client";
import { preparePhoto } from "@/features/media/images";
import { getCatalogueProduct } from "@/features/products/queries";
import { defaultLocale, isLocale } from "@/i18n/config";
import { addressFrom, countAttempt, visitorKey } from "@/lib/rate-limit";
import { privateStorageCapBytes, storedBytes } from "@/lib/storage";
import { storableText } from "@/lib/text";
import { checkReview, reviewLimits, type ReviewProblem } from "./schema";
import { savePendingReview } from "./store";

export type ReviewFormResult = {
  saved?: true;
  problems?: Record<string, ReviewProblem>;
  formProblem?: "check" | "photo" | "rateLimited" | "unavailable";
};

/** Saves a visitor's review of a product as "pending". Staff approve it in Studio before anyone sees it. */
export async function submitReview(formData: FormData): Promise<ReviewFormResult> {
  const raw: Record<string, string> = {};
  for (const [name, value] of formData.entries()) if (typeof value === "string") raw[name] = storableText(value);

  const product = await getCatalogueProduct(raw.product ?? "");
  if (!product || !process.env.DATABASE_URL) return { formProblem: "unavailable" };
  const checked = checkReview(raw);
  if (!checked.ok) return { problems: checked.problems, formProblem: "check" };

  const file = formData.get("photo");
  const hasPhoto = file instanceof File && file.size > 0;
  if (hasPhoto && file.size > reviewLimits.photoBytes) return { formProblem: "photo" };
  const photo = hasPhoto ? await preparePhoto(new Uint8Array(await file.arrayBuffer()), 1200) : undefined;
  if (hasPhoto && !photo) return { formProblem: "photo" };

  try {
    const db = getDb();
    const visitor = visitorKey(addressFrom(await headers()), process.env.SESSION_SECRET || process.env.DATABASE_URL);
    if ((await countAttempt(db, "review", visitor)) > reviewLimits.attemptsPerHour) return { formProblem: "rateLimited" };
    // A full photo store never blocks a review: it is saved without its photo.
    const room = photo ? (await storedBytes(db)) + photo.data.length <= privateStorageCapBytes : false;
    await savePendingReview(db, product.id, checked.review, isLocale(raw.locale) ? raw.locale : defaultLocale, room && photo ? photo : undefined);
  } catch (error) {
    console.error("Review could not be saved", error);
    return { formProblem: "unavailable" };
  }
  return { saved: true };
}
