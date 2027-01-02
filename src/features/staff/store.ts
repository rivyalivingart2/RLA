import { and, asc, count, eq, gt, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { activityLog, loginAttempts, staff, staffRequests, staffSessions, type StaffRole } from "@/db/schema";
import { hashPassword, verifyPassword } from "@/lib/auth/passwords";
import { hashToken, newToken } from "@/lib/auth/tokens";
import { logFailure } from "@/lib/log";

/** Section 11 of the plan. Times are in milliseconds. */
export const sessionRules = {
  longest: 8 * 60 * 60 * 1000,
  idle: 30 * 60 * 1000,
  loginTries: 10,
  loginWindow: 15 * 60 * 1000,
  linkLife: 30 * 60 * 1000,
} as const;

export type Staff = { id: string; login: string; name: string; role: StaffRole };

const tidyLogin = (login: string) => login.trim().toLowerCase();

export async function hasAnyStaff(db: Db): Promise<boolean> {
  const [row] = await db.select({ total: count() }).from(staff);
  return (row?.total ?? 0) > 0;
}

/**
 * Creates the first account, as owner, only if no account exists. The check
 * and the insert are one statement, so two people cannot both become owner.
 */
export async function createFirstOwner(db: Db, input: { login: string; name: string; password: string }): Promise<boolean> {
  const passwordHash = await hashPassword(input.password);
  const result = await db.execute(sql`
    INSERT INTO "staff" ("login", "name", "password_hash", "role")
    SELECT ${tidyLogin(input.login)}, ${input.name.trim()}, ${passwordHash}, 'owner'
    WHERE NOT EXISTS (SELECT 1 FROM "staff")
    RETURNING "id"`);
  return result.rows.length > 0;
}

export type LoginResult = { ok: true; token: string; staff: Staff } | { ok: false; reason: "wrong" | "locked" };

/**
 * Checks a login and, if it is right, starts a session and returns its token.
 * After 10 failed tries for one login name in 15 minutes it answers "locked"
 * without checking the password, whoever is trying.
 */
export async function logIn(db: Db, login: string, password: string, visitor: string, now = new Date()): Promise<LoginResult> {
  const name = tidyLogin(login);
  const since = new Date(now.getTime() - sessionRules.loginWindow);
  const [failed] = await db
    .select({ total: count() })
    .from(loginAttempts)
    .where(and(eq(loginAttempts.login, name), eq(loginAttempts.success, false), gt(loginAttempts.createdAt, since)));
  if ((failed?.total ?? 0) >= sessionRules.loginTries) return { ok: false, reason: "locked" };

  const [person] = await db.select().from(staff).where(eq(staff.login, name)).limit(1);
  // A password is checked even when the login is unknown, so both cases take the same time.
  const right = await verifyPassword(password, person?.passwordHash ?? "$argon2id$v=19$m=19456,t=2,p=1$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA");
  if (!person || !person.active || !right) {
    await db.insert(loginAttempts).values({ login: name, visitorHash: visitor, success: false, createdAt: now });
    return { ok: false, reason: "wrong" };
  }

  const token = newToken();
  await db.batch([
    db.insert(loginAttempts).values({ login: name, visitorHash: visitor, success: true, createdAt: now }),
    db.insert(staffSessions).values({ tokenHash: hashToken(token), staffId: person.id, expiresAt: new Date(now.getTime() + sessionRules.longest), lastSeenAt: now, createdAt: now }),
    db.update(staff).set({ lastLoginAt: now }).where(eq(staff.id, person.id)),
  ]);
  return { ok: true, token, staff: { id: person.id, login: person.login, name: person.name, role: person.role } };
}

/**
 * Who a session token belongs to, or nothing if it is unknown, older than
 * 8 hours, unused for 30 minutes, or its account is switched off.
 */
export async function sessionStaff(db: Db, token: string, now = new Date()): Promise<Staff | null> {
  const tokenHash = hashToken(token);
  const [row] = await db
    .select({ id: staff.id, login: staff.login, name: staff.name, role: staff.role, active: staff.active, expiresAt: staffSessions.expiresAt, lastSeenAt: staffSessions.lastSeenAt })
    .from(staffSessions)
    .innerJoin(staff, eq(staff.id, staffSessions.staffId))
    .where(eq(staffSessions.tokenHash, tokenHash))
    .limit(1);
  if (!row) return null;
  const expired = row.expiresAt <= now || now.getTime() - row.lastSeenAt.getTime() > sessionRules.idle;
  if (expired || !row.active) {
    await db.delete(staffSessions).where(eq(staffSessions.tokenHash, tokenHash));
    return null;
  }
  // Note the visit, at most once a minute.
  if (now.getTime() - row.lastSeenAt.getTime() > 60_000) await db.update(staffSessions).set({ lastSeenAt: now }).where(eq(staffSessions.tokenHash, tokenHash));
  return { id: row.id, login: row.login, name: row.name, role: row.role };
}

export async function logOut(db: Db, token: string): Promise<void> {
  await db.delete(staffSessions).where(eq(staffSessions.tokenHash, hashToken(token)));
}

export type StaffRow = Staff & { active: boolean; lastLoginAt: Date | null };

export async function listStaff(db: Db): Promise<StaffRow[]> {
  return db.select({ id: staff.id, login: staff.login, name: staff.name, role: staff.role, active: staff.active, lastLoginAt: staff.lastLoginAt }).from(staff).orderBy(asc(staff.name));
}

/**
 * Makes a one-time link for setting a password: for a new account (started
 * as staff) or for someone who forgot theirs. Returns the secret part of the
 * link, shown to the owner once. It works once, for 30 minutes.
 */
export async function createPasswordLink(db: Db, by: Staff, input: { kind: "account"; login: string; name: string } | { kind: "password_reset"; staffId: string }, now = new Date()): Promise<string | undefined> {
  const token = newToken();
  const link = { tokenHash: hashToken(token), tokenExpiresAt: new Date(now.getTime() + sessionRules.linkLife), status: "approved" as const, handledBy: by.id };
  if (input.kind === "account") {
    const login = tidyLogin(input.login);
    const [taken] = await db.select({ id: staff.id }).from(staff).where(eq(staff.login, login)).limit(1);
    if (taken) return undefined;
    await db.insert(staffRequests).values({ kind: "account", login, name: input.name.trim(), ...link });
  } else {
    const [person] = await db.select({ login: staff.login, name: staff.name }).from(staff).where(eq(staff.id, input.staffId)).limit(1);
    if (!person) return undefined;
    await db.insert(staffRequests).values({ kind: "password_reset", login: person.login, name: person.name, staffId: input.staffId, ...link });
  }
  return token;
}

/** The person a password link is for, while the link can still be used. */
export async function passwordLinkFor(db: Db, token: string, now = new Date()): Promise<{ kind: "account" | "password_reset"; login: string; name: string } | undefined> {
  const [request] = await db.select().from(staffRequests).where(eq(staffRequests.tokenHash, hashToken(token))).limit(1);
  if (!request || request.status !== "approved" || !request.tokenExpiresAt || request.tokenExpiresAt <= now) return undefined;
  return { kind: request.kind, login: request.login, name: request.name };
}

/**
 * Sets the password a link was made for and uses the link up. A new account
 * starts as staff. A reset signs that person out everywhere.
 */
export async function redeemPasswordLink(db: Db, token: string, password: string, now = new Date()): Promise<boolean> {
  const tokenHash = hashToken(token);
  const [request] = await db.select().from(staffRequests).where(eq(staffRequests.tokenHash, tokenHash)).limit(1);
  if (!request || request.status !== "approved" || !request.tokenExpiresAt || request.tokenExpiresAt <= now) return false;
  const passwordHash = await hashPassword(password);
  // Marking the link used comes first and checks it is still unused, so it cannot be used twice.
  const used = await db.update(staffRequests).set({ status: "used", usedAt: now }).where(and(eq(staffRequests.tokenHash, tokenHash), eq(staffRequests.status, "approved"))).returning({ id: staffRequests.id });
  if (used.length === 0) return false;
  if (request.kind === "account") {
    await db.insert(staff).values({ login: request.login, name: request.name || request.login, passwordHash, role: "staff" }).onConflictDoNothing();
  } else if (request.staffId) {
    await db.batch([
      db.update(staff).set({ passwordHash, updatedAt: now }).where(eq(staff.id, request.staffId)),
      db.delete(staffSessions).where(eq(staffSessions.staffId, request.staffId)),
    ]);
  }
  return true;
}

/**
 * Changes someone's role or switches their account on or off, and signs them
 * out everywhere. The last active owner cannot be demoted or switched off.
 */
export async function changeAccess(db: Db, staffId: string, change: { role?: StaffRole; active?: boolean }, now = new Date()): Promise<"done" | "lastOwner" | "unknown"> {
  const [person] = await db.select().from(staff).where(eq(staff.id, staffId)).limit(1);
  if (!person) return "unknown";
  const losesOwner = person.role === "owner" && person.active && (change.role === "staff" || change.active === false);
  if (losesOwner) {
    const [owners] = await db.select({ total: count() }).from(staff).where(and(eq(staff.role, "owner"), eq(staff.active, true)));
    if ((owners?.total ?? 0) <= 1) return "lastOwner";
  }
  await db.batch([
    db.update(staff).set({ ...change, updatedAt: now }).where(eq(staff.id, staffId)),
    db.delete(staffSessions).where(eq(staffSessions.staffId, staffId)),
  ]);
  return "done";
}

/**
 * Writes one line of the activity log: who did what to what. By then the
 * change itself is saved, so a line that cannot be written is only noted in
 * the server's own log: the person must not be told that the change failed.
 */
export async function logActivity(db: Db, by: Staff, action: string, summary: string, entity?: { type: string; id: string }): Promise<void> {
  try {
    await db.insert(activityLog).values({ staffId: by.id, staffName: by.name, action, summary, entityType: entity?.type, entityId: entity?.id });
  } catch (error) {
    logFailure(`The activity line for ${action} could not be written`, error);
  }
}
