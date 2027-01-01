"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db/client";
import { logActivity } from "@/features/staff/store";
import { loginEnded } from "@/lib/auth/constants";
import { requireStaff } from "@/lib/auth/session";
import { finishSchema, startSchema, uploadProblems } from "./rules";
import { logMediaEdit, type MediaItem } from "./studio";
import { cancelUpload, finishUpload, startUpload } from "./upload";

/** `gone`: the upload cannot be tried again, the file has to be chosen anew. `loggedOut`: the login has ended, and nothing was changed. */
export type UploadRefusal = { ok: false; error: string; gone?: true; loggedOut?: true };
export type StartUploadResult = { ok: true; uploadId: string; chunkBytes: number; chunks: number } | UploadRefusal;
/** `missing`: the parts that did not arrive. Send those again, then finish again. */
export type FinishUploadResult = { ok: true; item: MediaItem } | (UploadRefusal & { missing?: number[] });

const loggedOut: UploadRefusal = { ok: false, error: loginEnded, loggedOut: true };
const cannotBeSent = "That could not be sent. Reload the page and try again.";

/** Starts an upload (`StartUpload` in rules.ts). Its parts go to /studio/files/upload/<uploadId>/<position>, with PUT. */
export async function startUploadAction(input: unknown): Promise<StartUploadResult> {
  const staff = await requireStaff({ stay: true });
  if (!staff) return loggedOut;
  const parsed = startSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: cannotBeSent };
  const started = await startUpload(getDb(), staff, parsed.data);
  return started.ok ? started : { ok: false, error: uploadProblems[started.problem] };
}

/** Adds an upload whose parts have all been sent to the library (`FinishUpload` in rules.ts). */
export async function finishUploadAction(input: unknown): Promise<FinishUploadResult> {
  const staff = await requireStaff({ stay: true });
  if (!staff) return loggedOut;
  const parsed = finishSchema.safeParse(input, { error: () => cannotBeSent });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? cannotBeSent };
  const { poster, ...details } = parsed.data;
  const result = await finishUpload(getDb(), staff, { ...details, poster: poster ? new Uint8Array(await poster.arrayBuffer()) : undefined });
  if (!result.ok) {
    const again = result.problem === "missing" || result.problem === "full";
    return { ok: false, error: uploadProblems[result.problem], ...(result.missing ? { missing: result.missing } : {}), ...(again ? {} : { gone: true as const }) };
  }
  const { item } = result;
  if (!result.again) await logActivity(getDb(), staff, "media.add", `Added a ${item.kind === "video" ? "video" : "picture"} to the library: ${item.alt.en}`, { type: "media", id: item.id });
  else if (result.corrected) await logMediaEdit(getDb(), staff, item.id, item.alt.en);
  // So that the library the browser kept has the new item in it. Work typed on the open page stays.
  refresh();
  return { ok: true, item };
}

/** Takes back an upload that is not in the library yet: `{ uploadId }`. */
export async function cancelUploadAction(input: unknown): Promise<{ ok: true } | UploadRefusal> {
  const staff = await requireStaff({ stay: true });
  if (!staff) return loggedOut;
  const parsed = z.object({ uploadId: z.uuid() }).safeParse(input);
  if (!parsed.success) return { ok: false, error: cannotBeSent };
  const result = await cancelUpload(getDb(), staff, parsed.data.uploadId);
  return result === "cancelled" ? { ok: true } : { ok: false, error: "This file is in the library already. The owner can delete it there.", gone: true };
}
