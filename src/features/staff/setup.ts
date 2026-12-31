import "server-only";
import { getDb } from "@/db/client";
import { siteConfig } from "@/lib/site-config";
import { hasAnyStaff } from "./store";

/**
 * Whether the first account may still be created: only while the site is
 * private (not yet open to the public) and no account exists. Once the owner
 * has an account, or the site is opened, this door is shut for good.
 */
export async function setupIsOpen(): Promise<boolean> {
  return Boolean(process.env.DATABASE_URL) && !siteConfig.indexable && !(await hasAnyStaff(getDb()));
}
