"use server";

import { updateTag } from "next/cache";
import { getDb } from "@/db/client";
import type { ActionState } from "@/features/staff/actions";
import { logActivity } from "@/features/staff/store";
import { requireOwner } from "@/lib/auth/session";
import { saveSettings, settingsSchema } from "./studio";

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
