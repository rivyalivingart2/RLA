"use server";

import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db/client";
import { logActivity } from "@/features/staff/store";
import { loginEnded } from "@/lib/auth/constants";
import { requireOwner, requireStaff } from "@/lib/auth/session";
import { mediaDetailsSchema } from "./rules";
import { deleteMedia, pictureTags, updateMedia } from "./studio";

export type MediaResult = { ok: true; message: string } | { ok: false; error: string; loggedOut?: true };

const loggedOut: MediaResult = { ok: false, error: loginEnded, loggedOut: true };
const cannotBeSent = "That could not be sent. Reload the page and try again.";
const notFound = "This item is not in the library any more.";

/** Saves the description, caption and point to keep in view of one item (`MediaDetailsForm` in rules.ts). They show on the website at once. */
export async function saveMediaAction(input: unknown): Promise<MediaResult> {
  const staff = await requireStaff({ stay: true });
  if (!staff) return loggedOut;
  const parsed = mediaDetailsSchema.safeParse(input, { error: () => cannotBeSent });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? cannotBeSent };
  const { id, ...details } = parsed.data;
  const result = await updateMedia(getDb(), staff, id, details);
  if (!result.ok) return { ok: false, error: result.reason === "forbidden" ? "Only the owner can change whether this is a design visualization." : notFound };
  for (const tag of pictureTags) updateTag(tag);
  await logActivity(getDb(), staff, "media.edit", `Changed the details of a library item: ${details.alt.en}`, { type: "media", id });
  refresh();
  return { ok: true, message: "Saved. It shows wherever this is used." };
}

/** Deletes an upload that is used nowhere: `{ id }`. Only the owner may. Opens the library afterwards, because the item's own page is gone. */
export async function deleteMediaAction(input: unknown): Promise<MediaResult> {
  const owner = await requireOwner({ stay: true });
  if (!owner) return loggedOut;
  const parsed = z.object({ id: z.uuid() }).safeParse(input);
  if (!parsed.success) return { ok: false, error: cannotBeSent };
  const result = await deleteMedia(getDb(), owner, parsed.data.id);
  if (!result.ok) {
    const why = {
      forbidden: "Only the owner can delete from the library.",
      unknown: notFound,
      site: "This is one of the website's own files, so it cannot be deleted here.",
      used: "This is used on the website or in a saved draft, so it was not deleted. Take it out there first.",
    };
    return { ok: false, error: why[result.reason] };
  }
  await logActivity(getDb(), owner, "media.delete", `Deleted from the library: ${result.alt}`, { type: "media", id: parsed.data.id });
  // So that the library the browser kept does not show the item any more.
  refresh();
  redirect("/studio/media");
}
