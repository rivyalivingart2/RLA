import { and, eq, or, sql, type SQL } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import { z } from "zod";
import type { Db } from "@/db/client";
import { siteSettings } from "@/db/schema";
import { lastChangeBy, readsAs } from "@/features/editing/store";
import { textSchema } from "@/features/products/doc";
import type { Staff } from "@/features/staff/store";
import type { Announcement } from "./announcement";

/*
 * What the owner sets on the Settings screen. All of it is one row, which two
 * forms write, each its own part only. There is no count of saves: each form
 * sends the values it was opened with (`seen`), and the writing statement
 * itself checks that they still stand, so of two owners the second is told and
 * never overwrites the first unnoticed. Saving one form never stops the other.
 */

const line = (max: number, what: string) => textSchema().max(max, `${what} may be up to ${max} characters.`);
const link = (what: string) => line(300, what).refine((value) => value === "" || (value.startsWith("https://") && URL.canParse(value)), `${what} must be a full address that starts with https://.`);

/** The contact details, with their limits. */
export const settingsSchema = z.object({
  whatsapp: textSchema()
    .transform((value) => value.replace(/\D/g, ""))
    .pipe(z.string().regex(/^(\d{10,15})?$/, "The WhatsApp number must have 10 to 15 digits, with the country code.")),
  phone: line(30, "The phone number"),
  email: line(180, "The email address").refine((value) => value === "" || z.email().safeParse(value).success, "Enter an email address such as name@example.com."),
  address: line(300, "The address"),
  hours: line(200, "The visiting hours"),
  replyTime: line(200, "How soon you reply"),
  mapUrl: link("The Google Maps link"),
  mapPlace: line(200, "The place shown on the map"),
  instagram: link("The Instagram link"),
});
export type SettingsInput = z.infer<typeof settingsSchema>;
export type SettingsField = keyof SettingsInput;
const settingsFields = Object.keys(settingsSchema.shape) as SettingsField[];

/** What a save comes to. `conflict`: somebody changed the same values since the form was opened. Who, and when (ISO time). */
export type SaveSettingsResult = { ok: true } | { ok: false; reason: "forbidden" } | { ok: false; reason: "conflict"; by: string; at: string };

/** The activity lines both forms write. They are also how the second of two owners is told who was first. */
export const settingsActions = { details: "settings.save", announcement: "settings.announcement" } as const;

/** Only the owner may see the Settings screen, whose page checks it. */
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

/** Where each contact detail stands in the row. */
const kept: Record<SettingsField, PgColumn | SQL> = {
  whatsapp: siteSettings.whatsapp,
  phone: siteSettings.phone,
  email: siteSettings.email,
  address: siteSettings.address,
  hours: sql`${siteSettings.hours}->>'en'`,
  replyTime: sql`${siteSettings.replyTime}->>'en'`,
  mapUrl: siteSettings.mapUrl,
  mapPlace: siteSettings.mapPlace,
  instagram: sql`${siteSettings.social}->>'instagram'`,
};
/** True in the database while the contact details still read like this. */
const detailsRead = (values: SettingsInput) => and(...settingsFields.map((field) => sql`coalesce(${kept[field]}, '') = ${values[field]}`));
/** What a form was opened with, in the form it is stored in: after a save the page may hold it as it was typed. */
const asStored = (seen: SettingsInput) => Object.fromEntries(settingsFields.map((field) => [field, settingsSchema.shape[field].safeParse(seen[field]).data ?? seen[field]])) as SettingsInput;

/**
 * Saves the contact details, and nothing else of the settings. Only the owner
 * may. Text in other languages and other social links are kept. With `seen`,
 * nothing is written when somebody has changed the details since. Without it
 * they are saved all the same ("Save mine anyway").
 */
export async function saveSettings(db: Db, staff: Staff, input: SettingsInput, seen?: SettingsInput, now = new Date()): Promise<SaveSettingsResult> {
  if (staff.role !== "owner") return { ok: false, reason: "forbidden" };
  const plain = {
    whatsapp: input.whatsapp || null,
    phone: input.phone || null,
    email: input.email || null,
    address: input.address || null,
    mapUrl: input.mapUrl || null,
    mapPlace: input.mapPlace || null,
    updatedAt: now,
  };
  const inEnglish = (column: PgColumn, text: string) => (text ? sql`coalesce(${column}, '{}'::jsonb) || ${JSON.stringify({ en: text })}::jsonb` : null);
  const instagram: Record<string, string> = input.instagram ? { instagram: input.instagram } : {};
  const saved = await db
    .insert(siteSettings)
    .values({ id: 1, ...plain, hours: input.hours ? { en: input.hours } : null, replyTime: input.replyTime ? { en: input.replyTime } : null, social: instagram })
    .onConflictDoUpdate({
      target: siteSettings.id,
      set: {
        ...plain,
        hours: inEnglish(siteSettings.hours, input.hours),
        replyTime: inEnglish(siteSettings.replyTime, input.replyTime),
        social: sql`(${siteSettings.social} - 'instagram') || ${JSON.stringify(instagram)}::jsonb`,
      },
      // Also when they say what is being saved already: the answer to the first try may have been lost.
      setWhere: seen && or(detailsRead(asStored(seen)), detailsRead(input)),
    })
    .returning({ id: siteSettings.id });
  return saved.length > 0 ? { ok: true } : changedMeanwhile(db, settingsActions.details);
}

/** Who was first, for the owner whose save was refused. */
async function changedMeanwhile(db: Db, action: string): Promise<SaveSettingsResult> {
  const last = await lastChangeBy(db, action);
  // The line is written just after the change, so without one the change was made this moment.
  return { ok: false, reason: "conflict", by: last?.by || "Someone else", at: last?.at ?? new Date().toISOString() };
}

/** The announcement as it is saved, also while it is switched off. Only the owner may see the Settings screen. */
export async function readAnnouncement(db: Db, staff: Staff): Promise<Announcement | "forbidden"> {
  if (staff.role !== "owner") return "forbidden";
  const [row] = await db.select().from(siteSettings).where(eq(siteSettings.id, 1)).limit(1);
  return { text: row?.announcement ?? { en: "" }, link: row?.announcementLink ?? "", active: row?.announcementActive ?? false };
}

/** True in the database while the announcement still reads like this. */
const announcementReads = ({ text, link, active }: Announcement) =>
  and(readsAs(siteSettings.announcement, text), sql`coalesce(${siteSettings.announcementLink}, '') = ${link}`, eq(siteSettings.announcementActive, active));

/**
 * Saves the announcement, and nothing else of the settings. Only the owner
 * may. Visitors see it at once when it is switched on. `seen` works as in
 * `saveSettings`.
 */
export async function saveAnnouncement(db: Db, staff: Staff, announcement: Announcement, seen?: Announcement, now = new Date()): Promise<SaveSettingsResult> {
  if (staff.role !== "owner") return { ok: false, reason: "forbidden" };
  const { text, link: to, active } = announcement;
  const values = { announcement: text.en ? text : null, announcementLink: to || null, announcementActive: active, updatedAt: now };
  const saved = await db
    .insert(siteSettings)
    .values({ id: 1, ...values })
    .onConflictDoUpdate({ target: siteSettings.id, set: values, setWhere: seen && or(announcementReads(seen), announcementReads(announcement)) })
    .returning({ id: siteSettings.id });
  return saved.length > 0 ? { ok: true } : changedMeanwhile(db, settingsActions.announcement);
}
