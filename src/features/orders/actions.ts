"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { preparePhoto, type PreparedImage } from "@/features/media/images";
import { getCatalogueProduct } from "@/features/products/queries";
import { defaultLocale, isLocale, localePath } from "@/i18n/config";
import { translationFiles } from "@/i18n/dictionaries";
import { logFailure } from "@/lib/log";
import { addressFrom, countAttempt, visitorKey } from "@/lib/rate-limit";
import { customerPhotosFit } from "@/lib/storage";
import { storableText } from "@/lib/text";
import { customOrderFields } from "./custom";
import { saveOrder } from "./save";
import { asksSomethingNew, checkOrder, orderLimits, todayInIndia, type OrderProblem } from "./schema";

export type OrderFormProblem = keyof typeof translationFiles.en.order.formProblems;
export type OrderFormResult = {
  /** What is wrong with single answers, by the form's field name. */
  problems?: Record<string, OrderProblem>;
  /** What is wrong with the order as a whole; `name` is the photo it is about. */
  formProblem?: { kind: OrderFormProblem; name?: string };
};

/**
 * Saves an order from the product order form or the custom order form.
 * Everything is checked again here, on the server, whatever the browser sent.
 * On success the customer is taken to the receipt; otherwise what is wrong is returned.
 */
export async function submitOrder(formData: FormData): Promise<OrderFormResult> {
  const raw: Record<string, string> = {};
  for (const [name, value] of formData.entries()) if (typeof value === "string") raw[name] = storableText(value);
  const locale = isLocale(raw.locale) ? raw.locale : defaultLocale;

  // The piece: a published product, or a custom order when no product is named. It may have moved to another address while the form was open.
  const product = raw.product ? await getCatalogueProduct(raw.product) : undefined;
  if (raw.product && !product) return { formProblem: { kind: "productGone" } };
  const fields = product ? product.fields : customOrderFields();
  // The sizes and options on offer. A product that has any is ordered as one of them.
  const variants = product?.variants ?? [];

  const checked = checkOrder(raw, fields, todayInIndia(), variants);
  if (!checked.ok) return asksSomethingNew(raw, checked.problems) ? { formProblem: { kind: "productChanged" } } : { problems: checked.problems, formProblem: { kind: "check" } };
  const variant = variants.find((item) => item.id === checked.order.variantId);

  const files = formData.getAll("photos").filter((value): value is File => value instanceof File && value.size > 0);
  if (files.length > orderLimits.photos) return { formProblem: { kind: "tooManyPhotos" } };
  const photos: PreparedImage[] = [];
  for (const file of files) {
    if (file.size > orderLimits.photoBytes) return { formProblem: { kind: "photoSize", name: file.name } };
    const photo = await preparePhoto(new Uint8Array(await file.arrayBuffer()));
    if (!photo) return { formProblem: { kind: "photoType", name: file.name } };
    photos.push(photo);
  }

  if (!process.env.DATABASE_URL) return { formProblem: { kind: "unavailable" } };
  let orderCode: string;
  try {
    const db = getDb();
    const secret = process.env.SESSION_SECRET || process.env.DATABASE_URL;
    const visitor = visitorKey(addressFrom(await headers()), secret);
    if ((await countAttempt(db, "order", visitor)) > orderLimits.attemptsPerHour) return { formProblem: { kind: "rateLimited" } };

    const photoBytes = photos.reduce((sum, photo) => sum + photo.data.length, 0);
    if (photoBytes > 0 && !(await customerPhotosFit(db, photoBytes))) return { formProblem: { kind: "storageFull" } };

    orderCode = await saveOrder(db, {
      ...checked.order,
      productId: product?.id ?? null,
      productName: product ? product.name.en : translationFiles.en.order.custom.product,
      variantName: variant?.name.en,
      priceInr: variant?.priceInr ?? product?.priceInr ?? null,
      locale,
      photos,
    });
  } catch (error) {
    logFailure("An order could not be saved", error);
    return { formProblem: { kind: "unavailable" } };
  }
  redirect(localePath(locale, `/order/${orderCode}`));
}
