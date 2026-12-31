"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db/client";
import { staffRoles } from "@/db/schema";
import { passwordLength } from "@/lib/auth/passwords";
import { endSessionCookie, requireOwner, startSessionCookie } from "@/lib/auth/session";
import { addressFrom, visitorKey } from "@/lib/rate-limit";
import { siteConfig } from "@/lib/site-config";
import { setupIsOpen } from "./setup";
import { changeAccess, createFirstOwner, createPasswordLink, logActivity, logIn, logOut, redeemPasswordLink } from "./store";

/** What a Studio form gets back: a message to show, and for password links the link itself. */
export type ActionState = { error?: string; done?: string; link?: string };

const login = z.string().trim().min(3, "Enter a login name of at least 3 characters.").max(120);
const name = z.string().trim().min(2, "Enter a name.").max(80);
const password = z.string().min(passwordLength.min, `Use a password of at least ${passwordLength.min} characters.`).max(passwordLength.max, "That password is too long.");
const firstProblem = (error: z.ZodError) => error.issues[0]?.message ?? "Please check the form.";
const unavailable: ActionState = { error: "Studio cannot reach the database just now. Please try again in a minute." };

export async function setupAction(formData: FormData): Promise<ActionState> {
  const parsed = z.object({ login, name, password }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: firstProblem(parsed.error) };
  if (formData.get("password") !== formData.get("again")) return { error: "The two passwords are not the same." };
  if (!(await setupIsOpen())) return { error: "An owner account already exists. Log in instead." };
  if (!(await createFirstOwner(getDb(), parsed.data))) return { error: "An owner account already exists. Log in instead." };
  redirect("/studio/login?created=1");
}

export async function logInAction(formData: FormData): Promise<ActionState> {
  const parsed = z.object({ login: z.string().trim().min(1).max(120), password: z.string().min(1).max(passwordLength.max) }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Enter your login name and password." };
  if (!process.env.DATABASE_URL) return unavailable;
  const visitor = visitorKey(addressFrom(await headers()), process.env.SESSION_SECRET || process.env.DATABASE_URL);
  const result = await logIn(getDb(), parsed.data.login, parsed.data.password, visitor);
  if (!result.ok) {
    return { error: result.reason === "locked" ? "Too many wrong tries for this login. Wait 15 minutes, then try again." : "That login name or password is not right." };
  }
  await startSessionCookie(result.token);
  redirect("/studio");
}

export async function logOutAction(): Promise<void> {
  const token = await endSessionCookie();
  if (token && process.env.DATABASE_URL) await logOut(getDb(), token);
  redirect("/studio/login");
}

const linkFor = (token: string) => `${siteConfig.url}/studio/set-password/${token}`;

export async function inviteAction(formData: FormData): Promise<ActionState> {
  const owner = await requireOwner();
  const parsed = z.object({ login, name }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: firstProblem(parsed.error) };
  const token = await createPasswordLink(getDb(), owner, { kind: "account", ...parsed.data });
  if (!token) return { error: "That login name is already in use." };
  await logActivity(getDb(), owner, "staff.invite", `Made a link for a new account: ${parsed.data.name}`);
  return { done: `Send this link to ${parsed.data.name}. It works once, for 30 minutes.`, link: linkFor(token) };
}

export async function resetLinkAction(formData: FormData): Promise<ActionState> {
  const owner = await requireOwner();
  const staffId = z.uuid().safeParse(formData.get("staffId"));
  if (!staffId.success) return { error: "Unknown account." };
  const token = await createPasswordLink(getDb(), owner, { kind: "password_reset", staffId: staffId.data });
  if (!token) return { error: "Unknown account." };
  await logActivity(getDb(), owner, "staff.reset", "Made a password link", { type: "staff", id: staffId.data });
  return { done: "Send this link to that person. It works once, for 30 minutes.", link: linkFor(token) };
}

export async function changeAccessAction(formData: FormData): Promise<ActionState> {
  const owner = await requireOwner();
  const parsed = z
    .object({ staffId: z.uuid(), role: z.enum(staffRoles).optional(), active: z.enum(["yes", "no"]).optional() })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Unknown account." };
  const change = { role: parsed.data.role, active: parsed.data.active ? parsed.data.active === "yes" : undefined };
  const result = await changeAccess(getDb(), parsed.data.staffId, change);
  if (result === "lastOwner") return { error: "This is the only owner. Make someone else owner first." };
  if (result === "unknown") return { error: "Unknown account." };
  await logActivity(getDb(), owner, "staff.access", `Changed access: ${JSON.stringify(change)}`, { type: "staff", id: parsed.data.staffId });
  return { done: "Saved. That person has been signed out everywhere." };
}

export async function setPasswordAction(formData: FormData): Promise<ActionState> {
  const parsed = z.object({ token: z.string().min(20).max(100), password }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: firstProblem(parsed.error) };
  if (formData.get("password") !== formData.get("again")) return { error: "The two passwords are not the same." };
  if (!process.env.DATABASE_URL) return unavailable;
  if (!(await redeemPasswordLink(getDb(), parsed.data.token, parsed.data.password))) return { error: "This link has been used or is more than 30 minutes old. Ask the owner for a new one." };
  redirect("/studio/login?created=1");
}
