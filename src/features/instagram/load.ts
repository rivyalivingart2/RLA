import { asc, desc, eq } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { instagramPosts } from "@/db/schema";
import { embedAddress, instagramAddress, instagramLink, type InstagramPost } from "./rules";

type Database = PgDatabase<PgQueryResultHKT, Record<string, unknown>>;

/** The order of the website: what the owner has not moved yet stands first, the one added last on top, then what was moved, as it was arranged. */
export const instagramOrder = [asc(instagramPosts.sortOrder), desc(instagramPosts.createdAt), asc(instagramPosts.id)];

/** A post as it is shown, or nothing when its stored address is not one of Instagram's: what the website links to and frames is made from the code alone. */
export function postOf({ id, url }: { id: string; url: string }): InstagramPost | undefined {
  const link = instagramLink(url);
  return typeof link === "string" ? undefined : { id, ...link, href: instagramAddress(link), embed: embedAddress(link) };
}

/** The posts that are shown, in the order of the website. Works with any Postgres driver. */
export async function loadInstagramPosts(db: Database): Promise<InstagramPost[]> {
  const rows = await db
    .select({ id: instagramPosts.id, url: instagramPosts.url })
    .from(instagramPosts)
    .where(eq(instagramPosts.visible, true))
    .orderBy(...instagramOrder);
  return rows.flatMap((row) => postOf(row) ?? []);
}
