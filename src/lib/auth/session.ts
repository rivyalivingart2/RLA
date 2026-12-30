import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE } from "./constants";

export type Staff = {
  id: string;
  name: string;
  role: "owner" | "staff";
};

/**
 * Returns the logged-in staff member, or null.
 *
 * Login is not built yet: it needs the staff table from the old database.
 * Until then this always returns null, so every Studio page stays locked.
 */
export async function getCurrentStaff(): Promise<Staff | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;

  // TODO: verify the signed token and load the staff row from the database.
  return null;
}

/**
 * Call this first in every Studio page, server action and data function.
 * The layout alone is not enough: page content is rendered separately from
 * the layout, so each page must check for itself before it reads any data.
 */
export async function requireStaff(): Promise<Staff> {
  const staff = await getCurrentStaff();
  if (!staff) redirect("/studio/login");
  return staff;
}
