import "server-only";
import { eq } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { getDb } from "@/db/client";
import { siteSettings } from "@/db/schema";

export type ContactDetails = { whatsapp?: string; phone?: string; email?: string; mapUrl?: string };

/**
 * The shop's contact details. Settings saved in Studio (in the database) win;
 * WHATSAPP_NUMBER from the environment is the fallback.
 */
export async function getContactDetails(): Promise<ContactDetails> {
  "use cache";
  cacheLife("hours");
  cacheTag("settings");

  const fallback: ContactDetails = { whatsapp: process.env.WHATSAPP_NUMBER || undefined };
  if (!process.env.DATABASE_URL) return fallback;

  const [row] = await getDb().select().from(siteSettings).where(eq(siteSettings.id, 1)).limit(1);
  return {
    whatsapp: row?.whatsapp || fallback.whatsapp,
    phone: row?.phone || undefined,
    email: row?.email || undefined,
    mapUrl: row?.mapUrl || undefined,
  };
}

/** wa.me link for a plain chat, or undefined when no number is configured. */
export function whatsappChatUrl(number: string | undefined, text?: string): string | undefined {
  const digits = number?.replace(/\D/g, "") ?? "";
  if (digits.length < 10) return undefined;
  return `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}
