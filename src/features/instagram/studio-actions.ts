"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db/client";
import { onHomePage } from "@/features/home/on-home-page";
import { isHomeSectionShown } from "@/features/home/studio";
import type { ActionState } from "@/features/staff/actions";
import { logActivity, type Staff } from "@/features/staff/store";
import { loginEnded } from "@/lib/auth/constants";
import { requireOwner } from "@/lib/auth/session";
import { logFailure } from "@/lib/log";
import { addressRefusals } from "./rules";
import { addInstagramPost, arrangeInstagramPosts, removeInstagramPost, showInstagramPost } from "./studio";

const cannotBeSent = "That could not be sent. Reload the page and try again.";
const ownerOnly = "Only the owner can change the Instagram posts.";
const notThere = "That post is not in the list any more. Reload the page.";
/** Where visitors see the posts that are shown, for the answer after adding or showing one: it must not promise more. */
const whereShown = async (owner: Staff) => ((await isHomeSectionShown(getDb(), owner, "instagram")) ? `The home page shows the first ${onHomePage.instagram}.` : "Their section of the home page is hidden, so visitors do not see it yet.");

/*
 * The website is told of a change also when the answer of the database was
 * lost on the way, and when nothing was left to change: a post that is gone,
 * or in the list already, may be so because of an earlier press that seemed
 * to fail. Without that the home page would show the old posts for a day.
 */

const notCertain: ActionState = { error: "It is not certain that this went through. Reload the page to see how it stands now." };

/** Runs a change of the posts. Undefined when the database failed: it may be done all the same. */
async function attempt<T>(change: () => Promise<T>): Promise<T | undefined> {
  try {
    return await change();
  } catch (error) {
    logFailure("The Instagram posts could not be changed", error);
    updateTag("instagram");
    return undefined;
  }
}

/** Adds a post or a reel: the form sends `address`, as it was copied. Visitors see it at once. Only the owner may. */
export async function addInstagramPostAction(formData: FormData): Promise<ActionState> {
  const owner = await requireOwner({ stay: true });
  if (!owner) return { error: loginEnded };
  const parsed = z.object({ address: z.string() }).safeParse({ address: formData.get("address") });
  if (!parsed.success) return { error: cannotBeSent };
  const result = await attempt(() => addInstagramPost(getDb(), owner, parsed.data.address));
  if (!result) return notCertain;
  const refusal = result.ok ? undefined : result.reason;
  if (refusal === "forbidden") return { error: ownerOnly };
  if (refusal && refusal !== "twice") return { error: addressRefusals[refusal] };
  updateTag("instagram");
  if (!result.ok) return { error: "This post is in the list already. If it is hidden, show it again there." };
  await logActivity(getDb(), owner, "instagram.add", `Added an Instagram post: ${result.address}`, { type: "instagram", id: result.id });
  return { done: `Added, above the others. ${await whereShown(owner)} Open it once to check that the address is right.` };
}

/** Shows a post on the website or hides it: `{ id, visible }`. Visitors see it at once. Only the owner may. */
export async function showInstagramPostAction(input: { id: string; visible: boolean }): Promise<ActionState> {
  const owner = await requireOwner({ stay: true });
  if (!owner) return { error: loginEnded };
  const parsed = z.object({ id: z.uuid(), visible: z.boolean() }).safeParse(input);
  if (!parsed.success) return { error: cannotBeSent };
  const { id, visible } = parsed.data;
  const result = await attempt(() => showInstagramPost(getDb(), owner, id, visible));
  if (!result) return notCertain;
  if (!result.ok && result.reason === "forbidden") return { error: ownerOnly };
  updateTag("instagram");
  if (!result.ok) return { error: notThere };
  await logActivity(getDb(), owner, "instagram.show", `${visible ? "Shown again on" : "Hidden from"} the website: ${result.address}`, { type: "instagram", id });
  return { done: visible ? `The post is shown again. ${await whereShown(owner)}` : "The post is hidden from the website now." };
}

/** Takes a post off the website and out of the list: `{ id }`. Only the owner may. */
export async function removeInstagramPostAction(input: { id: string }): Promise<ActionState> {
  const owner = await requireOwner({ stay: true });
  if (!owner) return { error: loginEnded };
  const parsed = z.object({ id: z.uuid() }).safeParse(input);
  if (!parsed.success) return { error: cannotBeSent };
  const result = await attempt(() => removeInstagramPost(getDb(), owner, parsed.data.id));
  if (!result) return notCertain;
  if (!result.ok && result.reason === "forbidden") return { error: ownerOnly };
  updateTag("instagram");
  if (!result.ok) return { error: notThere };
  await logActivity(getDb(), owner, "instagram.remove", `Removed an Instagram post: ${result.address}`, { type: "instagram", id: parsed.data.id });
  return { done: "Removed from the website. On Instagram nothing has changed." };
}

/** Puts the posts in a new order: `{ order }`, the id of every post, first to last. Visitors see it at once. Only the owner may. */
export async function arrangeInstagramPostsAction(input: { order: string[] }): Promise<ActionState> {
  const owner = await requireOwner({ stay: true });
  if (!owner) return { error: loginEnded };
  const parsed = z.object({ order: z.array(z.uuid()).max(500) }).safeParse(input);
  if (!parsed.success) return { error: cannotBeSent };
  const result = await attempt(() => arrangeInstagramPosts(getDb(), owner, parsed.data.order));
  if (!result) return notCertain;
  if (result !== "done") return { error: result === "forbidden" ? ownerOnly : "The posts were not moved, because the list on this page is out of date. Reload the page and try again." };
  updateTag("instagram");
  await logActivity(getDb(), owner, "instagram.arrange", "Changed the order of the Instagram posts", { type: "instagram", id: "order" });
  return { done: "Order saved. The website shows it now." };
}
