import "server-only";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { sessionRules, sessionStaff, type Staff } from "@/features/staff/store";
import { SESSION_COOKIE } from "./constants";

export type { Staff };

/** Returns the logged-in staff member, or null. Reads the session cookie and checks it against the database. */
export async function getCurrentStaff(): Promise<Staff | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || !process.env.DATABASE_URL) return null;
  // A session is checked against the clock, so it is checked for a real request only, never while a page is prepared ahead.
  await io();
  return sessionStaff(getDb(), token);
}

/**
 * For an action pressed on a page that may hold unsaved work. When the login
 * has ended the check then answers null instead of opening the login page,
 * which would take the person away from what they typed. The action does
 * nothing and answers with `loginEnded` (constants.ts).
 */
type Stay = { stay: true };

/**
 * Call this first in every Studio page, server action and data function.
 * The layout alone is not enough: page content is rendered separately from
 * the layout, so each page must check for itself before it reads any data.
 */
export async function requireStaff(): Promise<Staff>;
export async function requireStaff(options: Stay): Promise<Staff | null>;
export async function requireStaff(options?: Stay): Promise<Staff | null> {
  const staff = await getCurrentStaff();
  if (!staff && !options?.stay) redirect("/studio/login");
  return staff;
}

/** As requireStaff, for what only the owner may do (publish, staff, settings, exports). */
export async function requireOwner(): Promise<Staff>;
export async function requireOwner(options: Stay): Promise<Staff | null>;
export async function requireOwner(options?: Stay): Promise<Staff | null> {
  const staff = options ? await requireStaff(options) : await requireStaff();
  if (staff && staff.role !== "owner") redirect("/studio");
  return staff;
}

/** Puts the session token in the browser: unreadable by scripts, sent only to Studio, gone after 8 hours. */
export async function startSessionCookie(token: string): Promise<void> {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/studio",
    maxAge: sessionRules.longest / 1000,
  });
}

export async function endSessionCookie(): Promise<string | undefined> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  store.set(SESSION_COOKIE, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/studio", maxAge: 0 });
  return token;
}
