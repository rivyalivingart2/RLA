import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/db/client";
import { siteSettings } from "@/db/schema";
import type { Staff } from "@/features/staff/store";
import type { Announcement } from "./announcement";

const optional = (max: number) => z.string().trim().max(max);
const link = z.union([z.literal(""), z.url().max(300).refine((value) => value.startsWith("https://"), "Use a link that starts with https://")]);

/** What the owner may change on the Settings screen, with its limits. */
export const settingsSchema = z.object({
  whatsapp: z.string().trim().transform((value) => value.replace(/\D/g, "")).pipe(z.string().regex(/^(\d{10,15})?$/, "Enter 10 to 15 digits, with the country code")),
  phone: optional(30),
  email: z.union([z.literal(""), z.email().max(180)]),
  address: optional(300),
  hours: optional(200),
  replyTime: optional(200),
  mapUrl: link,
  mapPlace: optional(200),
  instagram: link,
});
export type SettingsInput = z.infer<typeof settingsSchema>;

export async function readSettings(db: Db): Promise<SettingsInput> {
  const [row] = await db.select().from(siteSettings).where(eq(siteSettings.id, 1)).limit(1);
  return {
    whatsapp: row?.whatsapp ?? "",
    phone: row?.phone ?? "",
    email: row?.email ?? "",
    address: row?.address ?? "",
    hours: row?.hours?.en ?? "",
    replyTime: row?.replyTime?.en ?? "",
    mapUrl: row?.mapUrl ?? "",
    mapPlace: row?.mapPlace ?? "",
    instagram: row?.social.instagram ?? "",
  };
}

/** Saves the contact details. Text in other languages and other social links are kept. */
export async function saveSettings(db: Db, input: SettingsInput, now = new Date()): Promise<void> {
  const [row] = await db.select().from(siteSettings).where(eq(siteSettings.id, 1)).limit(1);
  const social = { ...(row?.social ?? {}) };
  if (input.instagram) social.instagram = input.instagram;
  else delete social.instagram;
  const values = {
    whatsapp: input.whatsapp || null,
    phone: input.phone || null,
    email: input.email || null,
    address: input.address || null,
    hours: input.hours ? { ...(row?.hours ?? {}), en: input.hours } : null,
    replyTime: input.replyTime ? { ...(row?.replyTime ?? {}), en: input.replyTime } : null,
    mapUrl: input.mapUrl || null,
    mapPlace: input.mapPlace || null,
    social,
    updatedAt: now,
  };
  await db.insert(siteSettings).values({ id: 1, ...values }).onConflictDoUpdate({ target: siteSettings.id, set: values });
}

/** The announcement as it is saved, also while it is switched off. Only the owner may see the Settings screen. */
export async function readAnnouncement(db: Db, staff: Staff): Promise<Announcement | "forbidden"> {
  if (staff.role !== "owner") return "forbidden";
  const [row] = await db.select().from(siteSettings).where(eq(siteSettings.id, 1)).limit(1);
  return { text: row?.announcement ?? { en: "" }, link: row?.announcementLink ?? "", active: row?.announcementActive ?? false };
}

/** Saves the announcement, and nothing else of the settings. Only the owner may. Visitors see it at once when it is switched on. */
export async function saveAnnouncement(db: Db, staff: Staff, { text, link, active }: Announcement, now = new Date()): Promise<"done" | "forbidden"> {
  if (staff.role !== "owner") return "forbidden";
  const values = { announcement: text.en ? text : null, announcementLink: link || null, announcementActive: active, updatedAt: now };
  await db.insert(siteSettings).values({ id: 1, ...values }).onConflictDoUpdate({ target: siteSettings.id, set: values });
  return "done";
}
