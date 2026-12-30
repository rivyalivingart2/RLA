import "server-only";
import { eq } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db/client";
import { businessSettings } from "@/db/schema";

const detailsSchema = z.object({
  whatsapp: z.string().optional(),
  phone: z.string().optional(),
  email: z.string().optional(),
  map: z.string().optional(),
});

export type ContactDetails = z.infer<typeof detailsSchema>;

/**
 * The shop's contact details. Studio's settings (in the database) win;
 * WHATSAPP_NUMBER from the environment is the fallback.
 */
export async function getContactDetails(): Promise<ContactDetails> {
  "use cache";
  cacheLife("hours");
  cacheTag("settings");

  const fallback: ContactDetails = { whatsapp: process.env.WHATSAPP_NUMBER || undefined };
  if (!process.env.DATABASE_URL) return fallback;

  const [row] = await getDb().select().from(businessSettings).where(eq(businessSettings.id, 1)).limit(1);
  const parsed = detailsSchema.safeParse(row?.details);
  return parsed.success ? { ...fallback, ...parsed.data } : fallback;
}

/** wa.me link for a plain chat, or undefined when no number is configured. */
export function whatsappChatUrl(number: string | undefined, text?: string): string | undefined {
  const digits = number?.replace(/\D/g, "") ?? "";
  if (digits.length < 10) return undefined;
  return `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}
