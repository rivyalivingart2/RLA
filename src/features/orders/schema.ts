import { z } from "zod";

/**
 * What a customer fills in on the order form.
 *
 * Draft: the field list will be matched to the orders table of the old
 * database once it is imported.
 */
export const orderInputSchema = z.object({
  productId: z.string().min(1),
  customization: z.string().trim().max(2000).default(""),
  /** Date the customer needs the piece by, as YYYY-MM-DD. */
  neededBy: z.iso.date().optional(),
  customerName: z.string().trim().min(2).max(120),
  /** Digits only, with country code. */
  phone: z.string().regex(/^\d{10,15}$/, "Enter the phone number with country code, digits only"),
  addressLine1: z.string().trim().min(3).max(200),
  addressLine2: z.string().trim().max(200).default(""),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(80),
  pincode: z.string().regex(/^\d{6}$/, "Enter a 6-digit PIN code"),
});

export type OrderInput = z.infer<typeof orderInputSchema>;

/** Limits for the reference photos a customer can attach. */
export const orderPhotoLimits = {
  maxFiles: 5,
  maxBytesPerFile: 4 * 1024 * 1024,
  allowedTypes: ["image/jpeg", "image/png", "image/webp"],
} as const;
