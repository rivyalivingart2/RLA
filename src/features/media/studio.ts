import { and, asc, desc, eq, ilike, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { type LocalizedText, media } from "@/db/schema";
import type { Staff } from "@/features/staff/store";

/** A picture of the library as Studio shows it. `src` is null for a picture that cannot be shown yet. */
export type StudioMedia = { id: string; src: string | null; alt: LocalizedText; width: number | null; height: number | null; visualization: boolean };

/** The most pictures one search returns. */
export const mediaSearchLimit = 60;

/**
 * The address a picture is shown from. Pictures kept in the repository have
 * one; an upload gets one when the photo library is built.
 */
export function mediaSrc(row: { url: string | null }): string | null {
  return row.url;
}

/** Makes typed text safe inside a LIKE pattern, where % and _ have a meaning. */
const likeText = (text: string) => text.replace(/[\\%_]/g, "\\$&");

/**
 * The library's pictures, newest first. With `search`, only those whose
 * description (in any language) or file address contains every word typed.
 * Every signed-in staff member may look through the library.
 */
export async function searchMedia(db: Db, staff: Staff, { search, limit }: { search?: string; limit?: number } = {}): Promise<StudioMedia[]> {
  void staff;
  const words = (search ?? "").trim().split(/\s+/).filter(Boolean).slice(0, 8);
  const text = sql`concat_ws(' ', ${media.alt}->>'en', ${media.alt}->>'hi', ${media.alt}->>'gu', ${media.url})`;
  const rows = await db
    .select({ id: media.id, url: media.url, alt: media.alt, width: media.width, height: media.height, visualization: media.visualization })
    .from(media)
    .where(and(eq(media.kind, "image"), ...words.map((word) => ilike(text, `%${likeText(word)}%`))))
    .orderBy(desc(media.createdAt), asc(media.url), asc(media.id))
    .limit(typeof limit === "number" && Number.isFinite(limit) ? Math.min(Math.max(Math.trunc(limit), 1), mediaSearchLimit) : mediaSearchLimit);
  return rows.map((row) => ({ id: row.id, src: mediaSrc(row), alt: row.alt, width: row.width, height: row.height, visualization: row.visualization }));
}
