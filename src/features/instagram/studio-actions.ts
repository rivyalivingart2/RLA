"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db/client";
import type { ActionState } from "@/features/staff/actions";
import { logActivity } from "@/features/staff/store";
import { loginEnded } from "@/lib/auth/constants";
import { requireOwner } from "@/lib/auth/session";
import { addressRefusals } from "./rules";
import { addInstagramPost, arrangeInstagramPosts, removeInstagramPost, showInstagramPost } from "./studio";

const cannotBeSent = "That could not be sent. Reload the page and try again.";
const ownerOnly = "Only the owner can change the Instagram posts.";
const notThere = "That post is not in the list any more. Reload the page.";

/** Adds a post or a reel: the form sends `address`, as it was copied. Visitors see it at once. Only the owner may. */
export async function addInstagramPostAction(formData: FormData): Promise<ActionState> {
  const owner = await requireOwner({ stay: true });
  if (!owner) return { error: loginEnded };
  const parsed = z.object({ address: z.string() }).safeParse({ address: formData.get("address") });
  if (!parsed.success) return { error: cannotBeSent };
  const result = await addInstagramPost(getDb(), owner, parsed.data.address);
  if (!result.ok) {
    if (result.reason === "forbidden") return { error: ownerOnly };
    return { error: result.reason === "twice" ? "This post is in the list already. If it is hidden, show it again there." : addressRefusals[result.reason] };
  }
  updateTag("instagram");
  await logActivity(getDb(), owner, "instagram.add", `Added an Instagram post: ${result.address}`, { type: "instagram", id: result.id });
  return { done: "Added. The website shows it now, above the others. Open it once to check that the address is right." };
}

/** Shows a post on the website or hides it: `{ id, visible }`. Visitors see it at once. Only the owner may. */
export async function showInstagramPostAction(input: { id: string; visible: boolean }): Promise<ActionState> {
  const owner = await requireOwner({ stay: true });
  if (!owner) return { error: loginEnded };
  const parsed = z.object({ id: z.uuid(), visible: z.boolean() }).safeParse(input);
  if (!parsed.success) return { error: cannotBeSent };
  const { id, visible } = parsed.data;
  const result = await showInstagramPost(getDb(), owner, id, visible);
  if (!result.ok) return { error: result.reason === "forbidden" ? ownerOnly : notThere };
  updateTag("instagram");
  await logActivity(getDb(), owner, "instagram.show", `${visible ? "Shown again on" : "Hidden from"} the website: ${result.address}`, { type: "instagram", id });
  return { done: visible ? "The post is on the website again." : "The post is hidden from the website now." };
}

/** Takes a post off the website and out of the list: `{ id }`. Only the owner may. */
export async function removeInstagramPostAction(input: { id: string }): Promise<ActionState> {
  const owner = await requireOwner({ stay: true });
  if (!owner) return { error: loginEnded };
  const parsed = z.object({ id: z.uuid() }).safeParse(input);
  if (!parsed.success) return { error: cannotBeSent };
  const result = await removeInstagramPost(getDb(), owner, parsed.data.id);
  if (!result.ok) return { error: result.reason === "forbidden" ? ownerOnly : notThere };
  updateTag("instagram");
  await logActivity(getDb(), owner, "instagram.remove", `Removed an Instagram post: ${result.address}`, { type: "instagram", id: parsed.data.id });
  return { done: "Removed from the website. On Instagram nothing has changed." };
}

/** Puts the posts in a new order: `{ order }`, the id of every post, first to last. Visitors see it at once. Only the owner may. */
export async function arrangeInstagramPostsAction(input: { order: string[] }): Promise<ActionState> {
  const owner = await requireOwner({ stay: true });
  if (!owner) return { error: loginEnded };
  const parsed = z.object({ order: z.array(z.uuid()).max(500) }).safeParse(input);
  if (!parsed.success) return { error: cannotBeSent };
  const result = await arrangeInstagramPosts(getDb(), owner, parsed.data.order);
  if (result !== "done") return { error: result === "forbidden" ? ownerOnly : "The posts were not moved, because the list on this page is out of date. Reload the page and try again." };
  updateTag("instagram");
  await logActivity(getDb(), owner, "instagram.arrange", "Changed the order of the Instagram posts", { type: "instagram", id: "order" });
  return { done: "Order saved. The website shows it now." };
}
