"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db/client";
import type { ActionState } from "@/features/staff/actions";
import { logActivity } from "@/features/staff/store";
import { loginEnded } from "@/lib/auth/constants";
import { requireOwner } from "@/lib/auth/session";
import { homeSectionDefs, homeSectionKeys } from "./sections";
import { arrangeHome, showHomeSection } from "./studio";

const listChanged = "The sections were not moved, because the list on this page is out of date. Reload the page and try again.";

/** Puts the sections of the home page in a new order: `{ order }`, the key of every section that can be moved, first to last. Visitors see it at once. Only the owner may. */
export async function arrangeHomeAction(input: unknown): Promise<ActionState> {
  const owner = await requireOwner({ stay: true });
  if (!owner) return { error: loginEnded };
  const parsed = z.object({ order: z.array(z.enum(homeSectionKeys)).max(homeSectionKeys.length) }).safeParse(input);
  if (!parsed.success) return { error: listChanged };
  const result = await arrangeHome(getDb(), owner, parsed.data.order);
  if (result !== "done") return { error: result === "forbidden" ? "Only the owner can move the sections." : listChanged };
  updateTag("pages");
  await logActivity(getDb(), owner, "home.arrange", "Changed the order of the home page", { type: "home", id: "order" });
  return { done: "Order saved. The home page shows it now." };
}

/** Shows a section of the home page or hides it: `{ key, visible }`. Visitors see it at once. Only the owner may. */
export async function showHomeSectionAction(input: unknown): Promise<ActionState> {
  const owner = await requireOwner({ stay: true });
  if (!owner) return { error: loginEnded };
  const parsed = z.object({ key: z.enum(homeSectionKeys), visible: z.boolean() }).safeParse(input);
  if (!parsed.success) return { error: "That could not be sent. Reload the page and try again." };
  const { key, visible } = parsed.data;
  const { name } = homeSectionDefs[key];
  const result = await showHomeSection(getDb(), owner, key, visible);
  if (result === "forbidden") return { error: "Only the owner can hide or show a section." };
  if (result === "fixed") return { error: `"${name}" is always shown.` };
  updateTag("pages");
  if (result === "same") return { error: `"${name}" was ${visible ? "shown" : "hidden"} already.` };
  await logActivity(getDb(), owner, "home.show", `${visible ? "Shown again on" : "Hidden from"} the home page: ${name}`, { type: "home", id: key });
  return { done: visible ? `"${name}" is on the home page again.` : `"${name}" is hidden from the home page now.` };
}
