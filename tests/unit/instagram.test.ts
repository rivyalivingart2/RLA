import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { globSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { instagramPosts, staff as staffTable } from "../../src/db/schema";
import { loadLiveSections } from "../../src/features/home/load";
import { loadInstagramPosts, postOf } from "../../src/features/instagram/load";
import { addressRefusals, embedAddress, instagramAddress, instagramLink } from "../../src/features/instagram/rules";
import { addInstagramPost, arrangeInstagramPosts, listInstagramPosts, removeInstagramPost, showInstagramPost } from "../../src/features/instagram/studio";
import type { Staff } from "../../src/features/staff/store";
import { createNeonTestDatabase } from "../helpers/neon-database";

/* The codes here are made up for the test: they name no real post. */

async function studio() {
  const { db } = await createNeonTestDatabase();
  const person = (name: string, role: "owner" | "staff") => ({ login: `${name}@example.com`.toLowerCase(), name, passwordHash: "x", role });
  const rows = await db
    .insert(staffTable)
    .values([person("Owner", "owner"), person("Helper", "staff")])
    .returning({ id: staffTable.id, login: staffTable.login, name: staffTable.name, role: staffTable.role });
  const [owner, helper] = rows as [Staff, Staff];
  return { db, owner, helper };
}

const minute = (count: number) => new Date(Date.UTC(2027, 0, 5, 10, count));

/* -------------------------------------------------------------------------- */
/* Addresses                                                                   */
/* -------------------------------------------------------------------------- */

test("the address of a post is tidied, however it was copied", () => {
  const post = "https://www.instagram.com/p/TEST_code-1/";
  const reel = "https://www.instagram.com/reel/TEST_code-1/";
  const tidied = (pasted: string) => {
    const link = instagramLink(pasted);
    return typeof link === "string" ? link : instagramAddress(link);
  };
  for (const pasted of [
    post,
    "https://www.instagram.com/p/TEST_code-1",
    "  https://www.instagram.com/p/TEST_code-1/?igsh=abc&utm_source=qr#top\n",
    "http://instagram.com/p/TEST_code-1/",
    "instagram.com/p/TEST_code-1",
    "www.instagram.com/p/TEST_code-1/",
    "HTTPS://WWW.Instagram.com/p/TEST_code-1/",
    "https://m.instagram.com/p/TEST_code-1/",
    "https://www.instagram.com/some.name_1/p/TEST_code-1/?img_index=2",
    "https://www.instagram.com/tv/TEST_code-1/",
    "https://www.instagram.com//p//TEST_code-1//",
  ]) assert.equal(tidied(pasted), post, pasted);
  for (const pasted of [reel, "https://www.instagram.com/reels/TEST_code-1/", "instagram.com/some.name/reel/TEST_code-1?x=1"]) assert.equal(tidied(pasted), reel, pasted);
  assert.equal(embedAddress({ code: "TEST_code-1" }), "https://www.instagram.com/p/TEST_code-1/embed/");
});

test("anything else is refused, above all what only looks like Instagram", () => {
  const notInstagram = [
    "https://www.instagram.com.example.com/p/TESTcode1/",
    "https://instagram.com@example.com/p/TESTcode1/",
    "https://www.instagram.com:pass@example.com/p/TESTcode1/",
    "https://name@www.instagram.com/p/TESTcode1/",
    "https://www.instagram.com:8443/p/TESTcode1/",
    "https://my-instagram.com/p/TESTcode1/",
    "https://instagram.com.co/p/TESTcode1/",
    "https://www.instаgram.com/p/TESTcode1/", // with a Cyrillic letter
    "https://instagram.example/p/TESTcode1/",
    "https://example.com/?next=https://www.instagram.com/p/TESTcode1/",
    "https://example.com/www.instagram.com/p/TESTcode1/",
    "javascript:alert(1)//www.instagram.com/p/TESTcode1/",
    "data:text/html,www.instagram.com/p/TESTcode1/",
    "ftp://www.instagram.com/p/TESTcode1/",
    "//example.com/p/TESTcode1/",
    "Look at this https://www.instagram.com/p/TESTcode1/",
    "TESTcode1",
    `https://www.instagram.com/p/TESTcode1/?x=${"x".repeat(2000)}`,
  ];
  for (const pasted of notInstagram) assert.equal(instagramLink(pasted), "notInstagram", pasted);
  for (const pasted of [
    "https://www.instagram.com/",
    "https://www.instagram.com/some.name/",
    "https://www.instagram.com/stories/some.name/123456789/",
    "https://www.instagram.com/p/",
    "https://www.instagram.com/p/abc/",
    "https://www.instagram.com/p/TEST code/",
    "https://www.instagram.com/p/TEST%2Fcode/",
    "https://www.instagram.com/p/TESTcode1%22onload=x/",
    "https://www.instagram.com/p/TESTcode1/embed/",
    "https://www.instagram.com/p/../reel/TESTcode1/x/y",
    "https://www.instagram.com/explore/tags/resin/",
    "https://www.instagram.com/constructor/TESTcode1/",
    `https://www.instagram.com/p/${"x".repeat(65)}/`,
  ]) assert.equal(instagramLink(pasted), "notPost", pasted);
  for (const pasted of ["https://www.instagram.com/share/p/TESTcode1/", "https://www.instagram.com/share/TESTcode1"]) assert.equal(instagramLink(pasted), "share", pasted);
  assert.equal(instagramLink("  "), "empty");
  for (const refusal of Object.values(addressRefusals)) assert.ok(refusal.endsWith("."), refusal);
});

/* -------------------------------------------------------------------------- */
/* The owner's list                                                            */
/* -------------------------------------------------------------------------- */

test("the owner adds, hides, moves and removes posts, and visitors see it at once", async () => {
  const { db, owner, helper } = await studio();
  assert.deepEqual([await loadInstagramPosts(db), await listInstagramPosts(db, owner)], [[], []]);

  const first = await addInstagramPost(db, owner, "instagram.com/p/TESTcode1?igsh=x", minute(1));
  assert.ok(first.ok);
  assert.equal(first.address, "https://www.instagram.com/p/TESTcode1/");
  const second = await addInstagramPost(db, owner, "https://www.instagram.com/reels/TESTcode2/", minute(2));
  assert.ok(second.ok);
  const shown = async () => (await loadInstagramPosts(db)).map((post) => post.code);
  assert.deepEqual(await shown(), ["TESTcode2", "TESTcode1"], "the one added last stands first");
  assert.deepEqual((await loadInstagramPosts(db))[0], { id: second.id, kind: "reel", code: "TESTcode2", href: "https://www.instagram.com/reel/TESTcode2/", embed: "https://www.instagram.com/p/TESTcode2/embed/" });
  assert.equal((await loadLiveSections(db)).instagram, true);

  for (const again of ["https://www.instagram.com/p/TESTcode1/", "http://instagram.com/reel/TESTcode1", "https://www.instagram.com/p/TESTcode2/?x"]) assert.deepEqual(await addInstagramPost(db, owner, again), { ok: false, reason: "twice" }, again);
  const both = await Promise.all([addInstagramPost(db, owner, "instagram.com/p/TESTcode3", minute(3)), addInstagramPost(db, owner, "instagram.com/p/TESTcode3", minute(3))]);
  assert.equal(both.filter((result) => result.ok).length, 1, "also in the same moment");
  assert.deepEqual(await addInstagramPost(db, owner, "https://example.com/p/TESTcode4/"), { ok: false, reason: "notInstagram" });

  const ids = (await listInstagramPosts(db, owner)).map((post) => post.id);
  const [third] = ids;
  assert.deepEqual(await showInstagramPost(db, owner, second.id, false), { ok: true, address: "https://www.instagram.com/reel/TESTcode2/" });
  assert.deepEqual(await shown(), ["TESTcode3", "TESTcode1"]);
  assert.deepEqual((await listInstagramPosts(db, owner)).map(({ code, visible }) => [code, visible]), [["TESTcode3", true], ["TESTcode2", false], ["TESTcode1", true]]);
  assert.deepEqual(await addInstagramPost(db, owner, "instagram.com/reel/TESTcode2"), { ok: false, reason: "twice" }, "a hidden one is in the list as well");

  assert.equal(await arrangeInstagramPosts(db, owner, [first.id, third]), "unknown", "the hidden one is missing");
  assert.equal(await arrangeInstagramPosts(db, owner, []), "unknown");
  assert.equal(await arrangeInstagramPosts(db, owner, [first.id, second.id, third]), "done");
  assert.ok((await showInstagramPost(db, owner, second.id, true)).ok);
  assert.deepEqual(await shown(), ["TESTcode1", "TESTcode2", "TESTcode3"]);

  assert.deepEqual(await removeInstagramPost(db, owner, first.id), { ok: true, address: "https://www.instagram.com/p/TESTcode1/" });
  assert.deepEqual(await removeInstagramPost(db, owner, first.id), { ok: false, reason: "unknown" });
  assert.deepEqual(await showInstagramPost(db, owner, "x", true), { ok: false, reason: "unknown" });
  const back = await addInstagramPost(db, owner, "https://www.instagram.com/p/TESTcode1/", minute(9));
  assert.ok(back.ok);
  assert.deepEqual(await shown(), ["TESTcode1", "TESTcode2", "TESTcode3"], "what is new stands above what was arranged");

  // All of it is the owner's.
  assert.deepEqual(await listInstagramPosts(db, helper), []);
  const forbidden = { ok: false, reason: "forbidden" };
  assert.deepEqual([await addInstagramPost(db, helper, "instagram.com/p/TESTcode5"), await showInstagramPost(db, helper, second.id, false), await removeInstagramPost(db, helper, second.id)], [forbidden, forbidden, forbidden]);
  assert.equal(await arrangeInstagramPosts(db, helper, [back.id, second.id, third]), "forbidden");
  assert.equal((await shown()).length, 3);
});

test("an address that came into the table some other way is never framed", async () => {
  const { db, owner } = await studio();
  await db.insert(instagramPosts).values({ url: "https://www.instagram.com.example.com/p/TESTcode1/" });
  assert.deepEqual([await loadInstagramPosts(db), await listInstagramPosts(db, owner)], [[], []]);
  assert.equal(postOf({ id: randomUUID(), url: "javascript:alert(1)" }), undefined);
});

test("the server never asks Instagram for anything", async () => {
  const { db, owner } = await studio();
  const asked: string[] = [];
  const real = globalThis.fetch;
  globalThis.fetch = async (input) => {
    asked.push(String(input));
    return new Response(null, { status: 404 });
  };
  // The database of the test does not go through this one, so nothing at all may.
  try {
    const added = await addInstagramPost(db, owner, "instagram.com/p/TESTcode1");
    assert.ok(added.ok);
    await loadInstagramPosts(db);
    await showInstagramPost(db, owner, added.id, false);
    await removeInstagramPost(db, owner, added.id);
  } finally {
    globalThis.fetch = real;
  }
  assert.deepEqual(asked, []);
  for (const file of globSync("src/features/instagram/*.ts")) assert.doesNotMatch(readFileSync(file, "utf8"), /\bfetch\(/, file);
});
