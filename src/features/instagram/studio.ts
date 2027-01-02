import { eq, inArray } from "drizzle-orm";
import type { Db } from "@/db/client";
import { instagramPosts } from "@/db/schema";
import { privacyLacks } from "@/features/content/privacy";
import { placeInOrder, sameMembers } from "@/features/editing/store";
import { isUuid } from "@/features/products/doc";
import type { Staff } from "@/features/staff/store";
import { instagramOrder, postOf } from "./load";
import { addressesOf, instagramAddress, instagramLink, type AddressRefusal, type InstagramPost } from "./rules";

/*
 * The owner's list of Instagram posts. They have no drafts: what the owner
 * adds, hides, moves or removes, visitors see at once. Instagram is never
 * asked anything, so a post that does not exist there can be added: the owner
 * sees that by opening it.
 */

/** One line of the list. */
export type StudioInstagramPost = InstagramPost & { visible: boolean; addedAt: Date };

/** Every post in the order of the website, the hidden ones among them. Only the owner may see the list: to anyone else it is empty. */
export async function listInstagramPosts(db: Db, staff: Staff): Promise<StudioInstagramPost[]> {
  if (staff.role !== "owner") return [];
  const rows = await db.select().from(instagramPosts).orderBy(...instagramOrder);
  return rows.flatMap((row) => {
    const post = postOf(row);
    return post ? [{ ...post, visible: row.visible, addedAt: row.createdAt }] : [];
  });
}

/** The privacy page while it does not name Instagram yet, to remind the owner of `privacySentences`; null once it does. It stops nothing. */
export const missingInPrivacy = (db: Db, staff: Staff) => privacyLacks(db, staff, "Instagram");

/**
 * Adds a post by its address as it was pasted, tidied (`instagramLink`). It is
 * shown at once, above the others. `twice`: it is in the list already, be it as
 * a post or as a reel, also when it is hidden.
 */
export async function addInstagramPost(db: Db, staff: Staff, pasted: string, now = new Date()): Promise<{ ok: true; id: string; address: string } | { ok: false; reason: "forbidden" | "twice" | AddressRefusal }> {
  if (staff.role !== "owner") return { ok: false, reason: "forbidden" };
  const link = instagramLink(pasted);
  if (typeof link === "string") return { ok: false, reason: link };
  const url = instagramAddress(link);
  const [known] = await db.select({ id: instagramPosts.id }).from(instagramPosts).where(inArray(instagramPosts.url, addressesOf(link))).limit(1);
  if (known) return { ok: false, reason: "twice" };
  // Two people adding the same one at once: the table takes an address only once.
  const [added] = await db.insert(instagramPosts).values({ url, kind: link.kind, createdAt: now }).onConflictDoNothing().returning({ id: instagramPosts.id });
  return added ? { ok: true, id: added.id, address: url } : { ok: false, reason: "twice" };
}

type Change = { ok: true; address: string } | { ok: false; reason: "forbidden" | "unknown" };

/** Shows a post to visitors or hides it, at once. Only the owner may. Doing it twice changes nothing. */
export async function showInstagramPost(db: Db, staff: Staff, id: string, visible: boolean): Promise<Change> {
  if (staff.role !== "owner") return { ok: false, reason: "forbidden" };
  const [row] = isUuid(id) ? await db.update(instagramPosts).set({ visible }).where(eq(instagramPosts.id, id)).returning({ url: instagramPosts.url }) : [];
  return row ? { ok: true, address: row.url } : { ok: false, reason: "unknown" };
}

/** Takes a post off the website and out of the list. Only the owner may. On Instagram nothing changes, and the same address can be added again. */
export async function removeInstagramPost(db: Db, staff: Staff, id: string): Promise<Change> {
  if (staff.role !== "owner") return { ok: false, reason: "forbidden" };
  const [row] = isUuid(id) ? await db.delete(instagramPosts).where(eq(instagramPosts.id, id)).returning({ url: instagramPosts.url }) : [];
  return row ? { ok: true, address: row.url } : { ok: false, reason: "unknown" };
}

/** Puts the posts in a new order, which visitors see at once. Only the owner may. `order` holds the id of every post, the hidden ones too, first to last. `unknown`: the list is out of date. */
export async function arrangeInstagramPosts(db: Db, staff: Staff, order: string[]): Promise<"done" | "forbidden" | "unknown"> {
  if (staff.role !== "owner") return "forbidden";
  const now = await listInstagramPosts(db, staff);
  if (order.length === 0 || !sameMembers(order, now.map((row) => row.id))) return "unknown";
  await placeInOrder(db, instagramPosts, instagramPosts.id, order);
  return "done";
}
