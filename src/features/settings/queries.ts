import "server-only";
import { eq } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { getDb } from "@/db/client";
import { type LocalizedText, siteSettings } from "@/db/schema";
import seed from "../../../db/seed/content/settings.json";

export type ContactDetails = {
  whatsapp?: string;
  phone?: string;
  email?: string;
  mapUrl?: string;
  mapPlace?: string;
  address?: string;
  hours?: LocalizedText;
  replyTime?: LocalizedText;
  /** Full link to the Instagram account. */
  instagram?: string;
};

/**
 * The shop's contact details. Settings saved in Studio (in the database) win;
 * the starting details in db/seed/content/settings.json fill any gap.
 */
export async function getContactDetails(): Promise<ContactDetails> {
  "use cache";
  cacheLife("hours");
  cacheTag("settings");

  // The owner's starting details (db/seed/content/settings.json) are used wherever Studio has saved nothing.
  const { social, ...details } = seed;
  const fallback: ContactDetails = { ...details, instagram: social.instagram, whatsapp: process.env.WHATSAPP_NUMBER || seed.whatsapp };
  if (!process.env.DATABASE_URL) return fallback;

  const [row] = await getDb().select().from(siteSettings).where(eq(siteSettings.id, 1)).limit(1);
  // Once settings are saved, they are what is shown: a detail cleared in Studio stays cleared.
  if (!row) return fallback;
  return {
    whatsapp: row.whatsapp || fallback.whatsapp,
    phone: row.phone ?? undefined,
    email: row.email ?? undefined,
    mapUrl: row.mapUrl ?? undefined,
    mapPlace: row.mapPlace ?? undefined,
    address: row.address ?? undefined,
    hours: row.hours ?? undefined,
    replyTime: row.replyTime ?? undefined,
    instagram: row.social.instagram,
  };
}

/** wa.me link for a plain chat, or undefined when no number is configured. */
export function whatsappChatUrl(number: string | undefined, text?: string): string | undefined {
  const digits = number?.replace(/\D/g, "") ?? "";
  if (digits.length < 10) return undefined;
  return `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}
