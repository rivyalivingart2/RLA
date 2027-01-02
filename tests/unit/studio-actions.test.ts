import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mock, test } from "node:test";
import { neonConfig } from "@neondatabase/serverless";
import { creations, faqs, instagramPosts, staff as staffTable, testimonials } from "../../src/db/schema";
import { createCreation, createTestimonial, recordById, type ConsentKind } from "../../src/features/content/records";
import { showHomeSection } from "../../src/features/home/studio";
import type { Staff } from "../../src/features/staff/store";
import type { TestimonialDoc } from "../../src/features/testimonials/doc";
import { createNeonTestDatabase } from "../helpers/neon-database";
import { request, run } from "../helpers/next-server";

/*
 * The buttons of Studio for creations, testimonials and Instagram posts, when
 * the connection to the database does not hold. Every entry is made up for
 * the test and says so in its words.
 */

const content = () => import("../../src/features/content/studio-actions");
const instagram = () => import("../../src/features/instagram/studio-actions");

async function studio() {
  const { db } = await createNeonTestDatabase();
  const person = (name: string, role: "owner" | "staff") => ({ login: `${name}@example.com`.toLowerCase(), name, passwordHash: "x", role });
  const rows = await db
    .insert(staffTable)
    .values([person("Owner", "owner"), person("Helper", "staff")])
    .returning({ id: staffTable.id, login: staffTable.login, name: staffTable.name, role: staffTable.role });
  const [owner, helper] = rows as [Staff, Staff];
  Object.assign(request, { db, staff: owner });
  return { db, owner, helper };
}

/**
 * Loses the connection at the next statement that holds `part`: on the way
 * there (`arrives` false), or on the way back, when the database has done it
 * and only the answer is lost.
 */
function loseConnection(part: string, { arrives }: { arrives: boolean }) {
  const send = neonConfig.fetchFunction;
  neonConfig.fetchFunction = async (address: unknown, init?: { body?: unknown }) => {
    if (!String(init?.body).includes(part)) return send(address, init);
    neonConfig.fetchFunction = send;
    if (arrives) await send(address, init);
    throw new Error("The connection was lost");
  };
}

/** Runs a task and answers with everything it wrote to the log of the server, as the host would keep it. */
async function logOf(task: () => Promise<unknown>): Promise<string> {
  const log = mock.method(console, "error", () => {});
  try {
    await task();
    return log.mock.calls.map(({ arguments: words }) => words.map((word) => (word instanceof Error ? `${word.stack} ${JSON.stringify(word)}` : String(word))).join(" ")).join("\n");
  } finally {
    log.mock.restore();
  }
}

/* -------------------------------------------------------------------------- */
/* An answer that is lost                                                      */
/* -------------------------------------------------------------------------- */

test("what is deleted for good leaves the website also when the answer of the database was lost", async () => {
  const { db, owner, helper } = await studio();
  const { deleteForGoodAction, deleteFaqAction } = await content();
  const cases: { kind: ConsentKind; make: () => Promise<{ id: string }>; left: () => Promise<number>; tag: string }[] = [
    { kind: "creation", make: () => createCreation(db, owner, { title: "Test entry one" }), left: () => db.$count(creations), tag: "creations" },
    { kind: "testimonial", make: () => createTestimonial(db, owner, { quote: "Words of test entry one.", authorName: "Test person" }), left: () => db.$count(testimonials), tag: "testimonials" },
  ];
  for (const { kind, make, left, tag } of cases) {
    const { id } = await make();
    loseConnection("for update", { arrives: true });
    let first;
    await logOf(async () => (first = await run(() => deleteForGoodAction({ kind, id }))));
    assert.deepEqual(first, { answer: { ok: false, error: `It is not certain that this ${kind} was deleted. Reload the page to see whether it is still there.` }, cleared: [tag] });
    assert.equal(await left(), 0, "it is gone");
    // Pressed once more, it is told like any deletion, and the website is cleared again.
    assert.deepEqual(await run(() => deleteForGoodAction({ kind, id })), { cleared: [tag], to: `/studio/${tag}` });

    // Where nothing arrived, the same answer is true as well, and the next press deletes it.
    const other = await make();
    loseConnection("for update", { arrives: false });
    await logOf(async () => assert.deepEqual((await run(() => deleteForGoodAction({ kind, id: other.id }))).cleared, [tag]));
    assert.equal(await left(), 1);
    request.staff = helper;
    assert.deepEqual(await run(() => deleteForGoodAction({ kind, id: other.id })), { cleared: [], to: "/studio" }, "only the owner may");
    request.staff = owner;
    assert.deepEqual(await run(() => deleteForGoodAction({ kind, id: other.id })), { cleared: [tag], to: `/studio/${tag}` });
    assert.equal(await left(), 0);
  }

  const [question] = await db.insert(faqs).values({ slug: "test-question", question: { en: "Test question?" }, answer: { en: "Test answer." } }).returning({ id: faqs.id });
  loseConnection("for update", { arrives: true });
  await logOf(async () => assert.deepEqual((await run(() => deleteFaqAction(question))).cleared, ["faqs"]));
  assert.deepEqual(await run(() => deleteFaqAction(question)), { cleared: ["faqs"], to: "/studio/pages/questions" });
});

test("what is hidden leaves the website also when the answer of the database was lost", async () => {
  const { db, owner } = await studio();
  const { setRecordStatusAction } = await content();
  const { id } = await createTestimonial(db, owner, { quote: "Words of test entry one.", authorName: "Test person" });
  await db.update(testimonials).set({ status: "published", publishedAt: new Date() });
  const hide = new FormData();
  for (const [name, value] of Object.entries({ kind: "testimonial", status: "hidden", id })) hide.set(name, value);
  loseConnection("hidden", { arrives: true });
  const log = await logOf(async () =>
    assert.deepEqual(await run(() => setRecordStatusAction(hide)), { answer: { error: "It is not certain that this went through. Reload the page to see how it stands now." }, cleared: ["testimonials"] }),
  );
  assert.match(log, /A testimonial could not be published or hidden/);
  assert.equal((await recordById(db, owner, "testimonial", id))?.status, "hidden");
});

test("an Instagram post leaves the home page, or comes to it, also when the answer was lost", async () => {
  const { db, owner } = await studio();
  const { addInstagramPostAction, removeInstagramPostAction, showInstagramPostAction } = await instagram();
  const address = new FormData();
  address.set("address", "https://www.instagram.com/p/TESTcode1/");

  // The home page is right at once, whatever became of the press.
  const notCertain = { answer: { error: "It is not certain that this went through. Reload the page to see how it stands now." }, cleared: ["instagram"] };
  loseConnection("insert into", { arrives: true });
  await logOf(async () => assert.deepEqual(await run(() => addInstagramPostAction(address)), notCertain));
  assert.deepEqual(await run(() => addInstagramPostAction(address)), { answer: { error: "This post is in the list already. If it is hidden, show it again there." }, cleared: ["instagram"] });
  const [{ id }] = await db.select({ id: instagramPosts.id }).from(instagramPosts);

  assert.deepEqual((await run(() => showInstagramPostAction({ id, visible: false }))).cleared, ["instagram"]);
  assert.deepEqual(await run(() => showInstagramPostAction({ id, visible: true })), { answer: { done: "The post is shown again. The home page shows the first 3." }, cleared: ["instagram"] });
  await showHomeSection(db, owner, "instagram", false);
  assert.deepEqual((await run(() => showInstagramPostAction({ id, visible: true }))).answer, { done: "The post is shown again. Their section of the home page is hidden, so visitors do not see it yet." }, "nothing is promised while the section is hidden");

  loseConnection("delete from", { arrives: true });
  await logOf(async () => assert.deepEqual(await run(() => removeInstagramPostAction({ id })), notCertain));
  assert.equal(await db.$count(instagramPosts), 0);
  const gone = { answer: { error: "That post is not in the list any more. Reload the page." }, cleared: ["instagram"] };
  assert.deepEqual(await run(() => removeInstagramPostAction({ id })), gone);
  assert.deepEqual(await run(() => showInstagramPostAction({ id: randomUUID(), visible: false })), gone);

  address.set("address", "https://example.com/p/TESTcode1/");
  assert.deepEqual((await run(() => addInstagramPostAction(address))).cleared, [], "an address that was not taken changes nothing");
});

/* -------------------------------------------------------------------------- */
/* What the log of the host is told                                            */
/* -------------------------------------------------------------------------- */

test("nothing a customer said or is called reaches the log of the host when the database fails", async () => {
  const { db, owner } = await studio();
  const { createCreationAction, createTestimonialAction, publishRecordAction, saveRecordDraftAction } = await content();
  const secret = /nobody|Name Of/i;
  const { id } = await createTestimonial(db, owner, { quote: "Words to begin with.", authorName: "Test person" });
  const doc: TestimonialDoc = { quote: { en: "Words nobody ever said." }, authorName: "Name Of Nobody", authorDetail: { en: "" }, rating: null, photoId: null, source: "A message of nobody", permission: "Nobody agreed", approvedOn: "2026-12-30" };
  const save = (version = 1) => run(() => saveRecordDraftAction({ kind: "testimonial", id, version, doc }));
  const notDone = { answer: { ok: false, error: "That did not go through just now. What you typed is still here. Please try again." }, cleared: [] };

  loseConnection('update \\"testimonials\\"', { arrives: false });
  const ofDraft = await logOf(async () => assert.deepEqual(await save(), notDone));
  assert.match(ofDraft, /A testimonial could not be saved \(NeonDbError.*The connection was lost/);
  assert.doesNotMatch(ofDraft, secret);

  // The draft is saved, and only its line in the activity log is not.
  loseConnection('insert into \\"activity_log\\"', { arrives: false });
  const ofLine = await logOf(async () => assert.equal((await save()).answer?.ok, true));
  assert.match(ofLine, /The activity line for testimonial\.draft could not be written/);
  assert.doesNotMatch(ofLine, secret);
  assert.equal((await recordById(db, owner, "testimonial", id))?.draft?.doc.authorName, "Name Of Nobody");

  loseConnection("for update", { arrives: false });
  // Publishing may have arrived, so the website is cleared in any case.
  const ofPublishing = await logOf(async () => assert.deepEqual(await run(() => publishRecordAction({ kind: "testimonial", id, version: 2 })), { ...notDone, cleared: ["testimonials"] }));
  assert.match(ofPublishing, /A testimonial could not be published/);
  assert.doesNotMatch(ofPublishing, secret);

  const form = (fields: Record<string, string>) => Object.entries(fields).reduce((data, [name, value]) => (data.set(name, value), data), new FormData());
  const starts = [
    () => createTestimonialAction(form({ quote: "Words nobody ever said.", authorName: "Name Of Nobody" })),
    () => createCreationAction(form({ title: "For Name Of Nobody" })),
  ];
  for (const start of starts) {
    loseConnection("insert into", { arrives: false });
    const ofStart = await logOf(async () => assert.deepEqual(await run(start), { answer: { error: "It could not be started just now. Please try again." }, cleared: [] }));
    assert.match(ofStart, /could not be started/);
    assert.doesNotMatch(ofStart, secret);
  }
});
