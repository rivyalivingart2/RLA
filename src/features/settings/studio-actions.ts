"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db/client";
import { logActivity } from "@/features/staff/store";
import { loginEnded } from "@/lib/auth/constants";
import { requireOwner } from "@/lib/auth/session";
import { siteConfig } from "@/lib/site-config";
import { storableText } from "@/lib/text";
import { announcementSchema, type Announcement } from "./announcement";
import { saveAnnouncement, saveSettings, settingsActions, settingsSchema, type SaveSettingsResult, type SettingsField, type SettingsInput } from "./studio";
import type { SettingsAnswer } from "./types";

export type { SettingsAnswer } from "./types";

/** What a form sends: its values as they were typed, the values it was opened with, and `overwrite` for "Save mine anyway". */
type Sent<Values> = { values: Values; seen: Values; overwrite?: true };

const cannotBeSent = { error: "That could not be sent. Reload the page and try again." };
const loggedOut = { error: loginEnded, loggedOut: true } as const;

/** A text as the form was opened with it. It is only compared, so nothing about it is judged. */
const seenText = z.string().max(5000).overwrite(storableText);
const overwrite = z.literal(true).optional();
const seenDetails = z.object({ seen: z.object({ whatsapp: seenText, phone: seenText, email: seenText, address: seenText, hours: seenText, replyTime: seenText, mapUrl: seenText, mapPlace: seenText, instagram: seenText }), overwrite });
const seenAnnouncement = z.object({ seen: z.object({ text: z.object({ en: seenText, hi: seenText.optional(), gu: seenText.optional() }), link: seenText, active: z.boolean() }), overwrite });

/** What is wrong with what was typed, each sentence under the name of its field. The first one of a field is enough. */
function wrongFields<Field extends string>(error: z.ZodError): { error: string; fields: Partial<Record<Field, string>> } {
  const fields: Partial<Record<string, string>> = {};
  for (const { path, message } of error.issues) fields[String(path[0])] ??= message;
  const count = Object.keys(fields).length;
  return { error: `Nothing was saved yet. Please correct ${count === 1 ? "the field that is marked" : `the ${count} fields that are marked`}.`, fields: fields as Partial<Record<Field, string>> };
}

/** A refused save, in words for the owner. */
function refused(result: Extract<SaveSettingsResult, { ok: false }>, what: string) {
  if (result.reason === "forbidden") return { error: `Only the owner can change ${what}.` };
  return { error: `Somebody else changed ${what} after you opened this page.`, conflict: { by: result.by, at: result.at } };
}

/** Saves the contact details: `{ values, seen, overwrite? }`. Only the owner may. Visitors see them at once. */
export async function saveSettingsAction(input: Sent<SettingsInput>): Promise<SettingsAnswer<SettingsField>> {
  const owner = await requireOwner({ stay: true });
  if (!owner) return loggedOut;
  const sent = seenDetails.safeParse(input);
  if (!sent.success) return cannotBeSent;
  const parsed = settingsSchema.safeParse(input.values, { error: () => "Please check this field." });
  if (!parsed.success) return wrongFields<SettingsField>(parsed.error);
  const result = await saveSettings(getDb(), owner, parsed.data, sent.data.overwrite ? undefined : sent.data.seen);
  if (!result.ok) return refused(result, "the contact details");
  updateTag("settings");
  await logActivity(getDb(), owner, settingsActions.details, "Changed the contact details");
  return { done: "Saved. The website shows the new details now." };
}

/** Saves the announcement above the header: `{ values, seen, overwrite? }`. Only the owner may. Visitors see it at once when it is switched on. */
export async function saveAnnouncementAction(input: Sent<Announcement>): Promise<SettingsAnswer<keyof Announcement>> {
  const owner = await requireOwner({ stay: true });
  if (!owner) return loggedOut;
  const sent = seenAnnouncement.safeParse(input);
  if (!sent.success) return cannotBeSent;
  const schema = announcementSchema(siteConfig.url);
  const parsed = schema.safeParse(input.values, { error: () => "Please check this field." });
  if (!parsed.success) return wrongFields<keyof Announcement>(parsed.error);
  // After a save the page may hold the link as it was typed, so what it was opened with is brought into the stored form as well.
  const seen = schema.safeParse(sent.data.seen).data ?? sent.data.seen;
  const result = await saveAnnouncement(getDb(), owner, parsed.data, sent.data.overwrite ? undefined : seen);
  if (!result.ok) return refused(result, "the announcement");
  const { text, active } = parsed.data;
  updateTag("settings");
  await logActivity(getDb(), owner, settingsActions.announcement, active ? `Put an announcement on the website: ${text.en}` : "Took the announcement off the website");
  return { done: active ? "Saved. Every page of the website shows the announcement now." : "Saved. The announcement is switched off, so visitors do not see it." };
}
