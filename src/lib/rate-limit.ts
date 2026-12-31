import { createHash } from "node:crypto";
import { lt, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { rateLimits } from "@/db/schema";

/**
 * A name for a visitor that cannot be turned back into their network address:
 * the address is mixed with a secret and hashed. Used only to count attempts.
 */
export function visitorKey(address: string, secret: string): string {
  return createHash("sha256").update(`${secret}:${address}`).digest("hex").slice(0, 32);
}

/** The visitor's network address as the host reports it. */
export function addressFrom(headers: Headers): string {
  return (
    headers.get("x-nf-client-connection-ip") ??
    headers.get("x-real-ip") ??
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown"
  );
}

/**
 * Counts one attempt and returns how many this visitor has made in the
 * current hour, including this one. `what` names the thing being limited
 * ("order", "review"). Counts older than two days are cleared as it goes.
 */
export async function countAttempt(db: Db, what: string, visitor: string, now = new Date()): Promise<number> {
  const windowStart = new Date(Math.floor(now.getTime() / 3_600_000) * 3_600_000);
  const [row] = await db
    .insert(rateLimits)
    .values({ key: `${what}:${visitor}`, windowStart, count: 1 })
    .onConflictDoUpdate({ target: [rateLimits.key, rateLimits.windowStart], set: { count: sql`${rateLimits.count} + 1` } })
    .returning({ count: rateLimits.count });
  const count = row?.count ?? 1;
  if (count === 1) await db.delete(rateLimits).where(lt(rateLimits.windowStart, new Date(now.getTime() - 48 * 3_600_000)));
  return count;
}
