import assert from "node:assert/strict";
import { test } from "node:test";
import { staffSessions } from "../../src/db/schema";
import { changeAccess, createFirstOwner, createPasswordLink, hasAnyStaff, listStaff, logIn, logOut, passwordLinkFor, sessionRules, sessionStaff, redeemPasswordLink } from "../../src/features/staff/store";
import { hashPassword, passwordProblem, verifyPassword } from "../../src/lib/auth/passwords";
import { createNeonTestDatabase } from "../helpers/neon-database";

const password = "a long owner password 1";

test("passwords are hashed with argon2id and never stored", async () => {
  assert.equal(passwordProblem("short"), "tooShort");
  assert.equal(passwordProblem("x".repeat(201)), "tooLong");
  assert.equal(passwordProblem(password), undefined);
  const hash = await hashPassword(password);
  assert.ok(hash.startsWith("$argon2id$") && !hash.includes(password));
  assert.equal(await verifyPassword(password, hash), true);
  assert.equal(await verifyPassword("another password 123", hash), false);
  assert.equal(await verifyPassword(password, "not a hash"), false);
});

test("only the first account becomes owner, and login starts a session with the plan's limits", async () => {
  const { db } = await createNeonTestDatabase();
  assert.equal(await hasAnyStaff(db), false);
  assert.equal(await createFirstOwner(db, { login: " Owner@Example.com ", name: "Owner", password }), true);
  assert.equal(await createFirstOwner(db, { login: "second@example.com", name: "Second", password }), false, "setup works once");
  assert.equal((await listStaff(db)).length, 1);

  const now = new Date("2027-01-01T10:00:00Z");
  assert.deepEqual(await logIn(db, "owner@example.com", "the wrong password!!", "v", now), { ok: false, reason: "wrong" });
  assert.deepEqual(await logIn(db, "nobody@example.com", password, "v", now), { ok: false, reason: "wrong" });
  const result = await logIn(db, "OWNER@example.com", password, "v", now);
  assert.ok(result.ok && result.staff.role === "owner");

  const [stored] = await db.select().from(staffSessions);
  assert.notEqual(stored.tokenHash, result.token, "only a hash of the token is stored");
  const after = (minutes: number) => new Date(now.getTime() + minutes * 60_000);
  assert.equal((await sessionStaff(db, result.token, after(20)))?.name, "Owner");
  assert.equal((await sessionStaff(db, result.token, after(45)))?.name, "Owner", "each visit keeps the session alive");
  assert.equal(await sessionStaff(db, result.token, after(45 + 31)), null, "30 idle minutes end it");
  assert.equal(await sessionStaff(db, "made-up-token", now), null);

  // Kept in use, a session still ends 8 hours after login.
  const long = await logIn(db, "owner@example.com", password, "v", now);
  assert.ok(long.ok);
  for (let minutes = 25; minutes < 8 * 60; minutes += 25) assert.ok(await sessionStaff(db, long.token, after(minutes)));
  assert.equal(await sessionStaff(db, long.token, new Date(now.getTime() + sessionRules.longest + 1000)), null);

  const third = await logIn(db, "owner@example.com", password, "v", now);
  assert.ok(third.ok);
  await logOut(db, third.token);
  assert.equal(await sessionStaff(db, third.token, now), null);
});

test("ten wrong passwords lock a login for 15 minutes", async () => {
  const { db } = await createNeonTestDatabase();
  await createFirstOwner(db, { login: "owner@example.com", name: "Owner", password });
  const now = new Date("2027-01-01T10:00:00Z");
  for (let attempt = 0; attempt < 10; attempt += 1) assert.deepEqual(await logIn(db, "owner@example.com", "wrong wrong wrong wrong", "v", now), { ok: false, reason: "wrong" });
  assert.deepEqual(await logIn(db, "owner@example.com", password, "v", now), { ok: false, reason: "locked" }, "even the right password waits");
  assert.ok((await logIn(db, "owner@example.com", password, "v", new Date(now.getTime() + 16 * 60_000))).ok);
});

test("password links work once, for 30 minutes; access changes sign people out; the last owner is protected", async () => {
  const { db } = await createNeonTestDatabase();
  await createFirstOwner(db, { login: "owner@example.com", name: "Owner", password });
  const now = new Date("2027-01-01T10:00:00Z");
  const owner = await logIn(db, "owner@example.com", password, "v", now);
  assert.ok(owner.ok);

  const invite = await createPasswordLink(db, owner.staff, { kind: "account", login: "Helper@example.com", name: "Helper" }, now);
  assert.ok(invite);
  assert.equal(await createPasswordLink(db, owner.staff, { kind: "account", login: "owner@example.com", name: "Dup" }, now), undefined, "a login in use is refused");
  assert.deepEqual(await passwordLinkFor(db, invite, now), { kind: "account", login: "helper@example.com", name: "Helper" });
  assert.equal(await redeemPasswordLink(db, invite, "helper password 12345", new Date(now.getTime() + 31 * 60_000)), false, "expired after 30 minutes");
  assert.equal(await redeemPasswordLink(db, invite, "helper password 12345", now), true);
  assert.equal(await redeemPasswordLink(db, invite, "another password 12345", now), false, "a link works once");
  assert.equal(await passwordLinkFor(db, invite, now), undefined);

  const helper = await logIn(db, "helper@example.com", "helper password 12345", "v", now);
  assert.ok(helper.ok && helper.staff.role === "staff", "a new account starts as staff");

  const reset = await createPasswordLink(db, owner.staff, { kind: "password_reset", staffId: helper.staff.id }, now);
  assert.ok(reset && (await redeemPasswordLink(db, reset, "a brand new password 1", now)));
  assert.equal(await sessionStaff(db, helper.token, now), null, "a reset signs the person out");
  assert.deepEqual(await logIn(db, "helper@example.com", "helper password 12345", "v", now), { ok: false, reason: "wrong" });
  const again = await logIn(db, "helper@example.com", "a brand new password 1", "v", now);
  assert.ok(again.ok);

  assert.equal(await changeAccess(db, helper.staff.id, { active: false }), "done");
  assert.equal(await sessionStaff(db, again.token, now), null, "switching an account off signs it out");
  assert.deepEqual(await logIn(db, "helper@example.com", "a brand new password 1", "v", now), { ok: false, reason: "wrong" });
  assert.equal(await changeAccess(db, owner.staff.id, { role: "staff" }), "lastOwner");
  assert.equal(await changeAccess(db, owner.staff.id, { active: false }), "lastOwner");
  assert.ok(await sessionStaff(db, owner.token, now), "the owner is still signed in");
});
