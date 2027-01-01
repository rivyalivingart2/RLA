"use server";

import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db/client";
import { logActivity } from "@/features/staff/store";
import { loginEnded } from "@/lib/auth/constants";
import { requireOwner, requireStaff } from "@/lib/auth/session";
import { textSchema } from "../products/doc";
import { ownerChangesIt, saveMediaSchema } from "./rules";
import { deleteMedia, logMediaEdit, mediaSearchLimit, pictureTags, searchMedia, updateMedia, type StudioMedia } from "./studio";

/** `conflict`: someone else has changed the item since the form was opened. Who, and when (ISO time). Nothing was saved. */
export type MediaResult = { ok: true; message: string } | { ok: false; error: string; loggedOut?: true; conflict?: { by: string; at: string } };

const loggedOut: MediaResult = { ok: false, error: loginEnded, loggedOut: true };
const cannotBeSent = "That could not be sent. Reload the page and try again.";
const notFound = "This item is not in the library any more.";

/** Pictures of the library for the picture picker: `{ search?, limit?, films?, realFirst? }` (`MediaSearch`), newest first. Null when the login has ended. */
export async function searchMediaAction(input: unknown): Promise<StudioMedia[] | null> {
  const staff = await requireStaff({ stay: true });
  if (!staff) return null;
  const parsed = z.object({ search: textSchema().max(100).optional(), limit: z.number().int().min(1).max(mediaSearchLimit).optional(), films: z.boolean().optional(), realFirst: z.boolean().optional() }).safeParse(input ?? {});
  return parsed.success ? searchMedia(getDb(), staff, parsed.data) : [];
}

/** Saves the description, caption and point to keep in view of one item (`SaveMedia` in rules.ts). They show on the website at once. */
export async function saveMediaAction(input: unknown): Promise<MediaResult> {
  const staff = await requireStaff({ stay: true });
  if (!staff) return loggedOut;
  const parsed = saveMediaSchema.safeParse(input, { error: () => cannotBeSent });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? cannotBeSent };
  const { id, seen, overwrite, ...details } = parsed.data;
  const result = await updateMedia(getDb(), staff, id, details, overwrite ? undefined : seen);
  if (!result.ok) {
    if (result.reason === "conflict") return { ok: false, error: "Someone else changed this after you opened it.", conflict: { by: result.by, at: result.at } };
    if (result.reason === "shownAsReal") {
      const places = result.places.map(({ type, label }) => (type === "creation" ? `the creation "${label}"` : `the testimonial of ${label}`));
      return { ok: false, error: `Visitors see this as real in ${new Intl.ListFormat("en-GB").format(places)}, so it was not marked as a design visualization and nothing was saved. Take it out there first, or hide that.` };
    }
    return { ok: false, error: { forbidden: "Only the owner can change whether this is a design visualization.", onWebsite: ownerChangesIt, unknown: notFound }[result.reason] };
  }
  for (const tag of pictureTags) updateTag(tag);
  await logMediaEdit(getDb(), staff, id, details.alt.en);
  refresh();
  return { ok: true, message: "Saved. The description and the point to keep in view show wherever this is used." };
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
