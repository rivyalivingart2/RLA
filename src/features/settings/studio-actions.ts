"use server";

import { updateTag } from "next/cache";
import { getDb } from "@/db/client";
import type { ActionState } from "@/features/staff/actions";
import { logActivity } from "@/features/staff/store";
import { loginEnded } from "@/lib/auth/constants";
import { requireOwner } from "@/lib/auth/session";
import { siteConfig } from "@/lib/site-config";
import { announcementSchema } from "./announcement";
import { saveAnnouncement, saveSettings, settingsSchema } from "./studio";

export async function saveSettingsAction(formData: FormData): Promise<ActionState> {
  const owner = await requireOwner();
  const parsed = settingsSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { error: `${String(issue?.path[0] ?? "A field")}: ${issue?.message ?? "please check it"}` };
  }
  await saveSettings(getDb(), parsed.data);
  await logActivity(getDb(), owner, "settings.save", "Changed the contact details");
  updateTag("settings");
  return { done: "Saved. The website shows the new details now." };
}

/** Saves the announcement above the header: `textEn`, `textHi`, `textGu`, `link`, and `active` = yes to show it. Visitors see it at once. */
export async function saveAnnouncementAction(formData: FormData): Promise<ActionState> {
  const owner = await requireOwner({ stay: true });
  if (!owner) return { error: loginEnded };
  const field = (name: string) => formData.get(name) ?? "";
  const parsed = announcementSchema(siteConfig.url).safeParse(
    { text: { en: field("textEn"), hi: field("textHi"), gu: field("textGu") }, link: field("link"), active: formData.get("active") === "yes" },
    { error: () => "Please check the form." },
  );
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Please check the form." };
  const { text, active } = parsed.data;
  if ((await saveAnnouncement(getDb(), owner, parsed.data)) === "forbidden") return { error: "Only the owner can change the announcement." };
  updateTag("settings");
  await logActivity(getDb(), owner, "settings.announcement", active ? `Put an announcement on the website: ${text.en}` : "Took the announcement off the website");
  return { done: active ? "Saved. Every page of the website shows the announcement now." : "Saved. The announcement is switched off, so visitors do not see it." };
}
