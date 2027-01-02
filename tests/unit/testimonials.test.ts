import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { neonConfig } from "@neondatabase/serverless";
import { eq } from "drizzle-orm";
import { activityLog, media, revisions, staff as staffTable, storedFiles, testimonials } from "../../src/db/schema";
import { websitePath } from "../../src/features/content/docs";
import {
  arrangeRecords,
  countRecords,
  createTestimonial,
  deleteForGood,
  getStudioRecord,
  listRecordRevisions,
  logConsentRecord,
  logName,
  publishRecord,
  recordById,
  restoreRecord,
  saveRecordDraft,
  setRecordStatus,
} from "../../src/features/content/records";
import { loadLiveSections } from "../../src/features/home/load";
import { deleteMedia, getMedia, onlyUsedBy, updateMedia } from "../../src/features/media/studio";
import type { Staff } from "../../src/features/staff/store";
import { changedTestimonialParts, testimonialDocSchema, testimonialPhotoProblems, testimonialProblems, type TestimonialDoc } from "../../src/features/testimonials/doc";
import { loadTestimonials } from "../../src/features/testimonials/load";
import { listTestimonials } from "../../src/features/testimonials/studio";
import { testimonialFromDoc } from "../../src/features/testimonials/types";
import { createNeonTestDatabase } from "../helpers/neon-database";

/*
 * Every entry here is made up for the test and says so in its words. None of
 * them is ever written anywhere but in the database of the test.
 */

type Database = Awaited<ReturnType<typeof createNeonTestDatabase>>["db"];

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
const today = "2027-01-05";

/** A picture of the library, with an address of its own. */
async function add(db: Database, { visualization = false, alt = "A test portrait" } = {}): Promise<string> {
  const [row] = await db.insert(media).values({ url: `/media/test-${randomUUID()}.webp`, alt: { en: alt }, contentType: "image/webp", width: 640, height: 480, visualization }).returning({ id: media.id });
  return row.id;
}

const complete: TestimonialDoc = {
  quote: { en: "Words of test entry one." },
  authorName: "Test person one",
  authorDetail: { en: "" },
  rating: null,
  photoId: null,
  source: "The test itself",
  permission: "The test agreed in writing",
  approvedOn: "2026-12-30",
};

/** Starts a testimonial, saves a complete document for it and publishes it. */
async function publish(db: Database, owner: Staff, doc: Partial<TestimonialDoc> = {}, now = minute(1)): Promise<string> {
  const { id } = await createTestimonial(db, owner, { quote: "Words to begin with.", authorName: "Test person" });
  const saved = await saveRecordDraft(db, owner, "testimonial", id, 1, { ...complete, ...doc }, now);
  assert.ok(saved.ok);
  const result = await publishRecord(db, owner, "testimonial", id, saved.version, now);
  assert.ok(result.ok, JSON.stringify(result));
  return id;
}

/** Runs `meanwhile` just before a batch that holds rows is sent. */
function atTheLastMoment(meanwhile: () => Promise<unknown>) {
  const send = neonConfig.fetchFunction;
  neonConfig.fetchFunction = async (address: unknown, init?: { body?: unknown }) => {
    if (String(init?.body).includes("for update")) {
      neonConfig.fetchFunction = send;
      await meanwhile();
    }
    return send(address, init);
  };
}

/* -------------------------------------------------------------------------- */
/* The document                                                                */
/* -------------------------------------------------------------------------- */

test("a testimonial is kept within its limits, and a rating is a whole number of stars or none", () => {
  const parsed = testimonialDocSchema.parse({ ...complete, quote: { en: " Words of test entry one.\u0000", hi: "", gu: " શબ્દો " }, rating: 5 });
  assert.deepEqual(parsed, { ...complete, quote: { en: "Words of test entry one.", gu: "શબ્દો" }, rating: 5 });
  const refusal = (patch: object) => testimonialDocSchema.safeParse({ ...complete, ...patch }).error?.issues[0].message;
  assert.equal(refusal({ quote: { en: "x".repeat(601) } }), "The quote may be up to 600 characters.");
  assert.equal(refusal({ authorName: "x".repeat(81) }), "The name may be up to 80 characters.");
  for (const rating of [0, 6, 4.5, "5"]) assert.equal(refusal({ rating }), "A rating is a whole number from 1 to 5, or none.", String(rating));
  assert.equal(refusal({ photoId: "x" }), "The customer's photo is not from the library. Choose it again.");
  assert.equal(refusal({ approvedOn: "tomorrow" }), "Choose the approval date from the calendar.");
});

test("what a testimonial lacks is named, and the approval is not in the future", () => {
  assert.deepEqual(testimonialProblems(complete, today), []);
  assert.deepEqual(testimonialProblems({ quote: { en: "Too short" }, authorName: "", authorDetail: { en: "", gu: "સુરત" }, rating: null, photoId: null, source: "", permission: "", approvedOn: null }, today), [
    "Write the quote in English, at least 10 characters.",
    "Write the name, as the customer agreed to be named.",
    "Write the detail in English too, or empty it in every language.",
    "Write the source: where this comes from, and who gave it.",
    "Write the permission: how and when the customer agreed to have this shown.",
    "Choose the approval date.",
  ]);
  assert.deepEqual(testimonialProblems({ ...complete, approvedOn: "2027-01-06" }, today), ["The approval date is in the future. Choose the day it was approved."]);
  assert.deepEqual(testimonialPhotoProblems(undefined), []);
  assert.deepEqual(testimonialPhotoProblems({ alt: { en: "x" }, visualization: true }), ["The customer's photo is a design visualization. Choose a photograph, or take it out."]);
  assert.deepEqual(testimonialPhotoProblems({ alt: { en: "" }, visualization: false }), ["The customer's photo has no description. Open it in the library and write one."]);
  assert.deepEqual(changedTestimonialParts(complete, { ...complete, rating: 4, authorName: "Test person two", approvedOn: null, quote: { ...complete.quote, hi: "शब्द" } }), ["Name", "Rating", "Approval date", "Translations"]);
  assert.equal(websitePath("testimonial", "any"), "/testimonials");
});

test("it is drawn in the language of the page, else in English, and only with what the customer gave", () => {
  const plain = testimonialFromDoc("a", complete, undefined, "hi");
  assert.deepEqual(plain, { id: "a", quote: "Words of test entry one.", quoteLang: "en", name: "Test person one" }, "no stars, no detail and no photo when there are none");
  const photo = { src: "/media/a.webp", width: 640, height: 480, focalX: 40, focalY: 60, alt: { en: "A portrait", hi: "एक चित्र" }, caption: { en: "Not shown" }, visualization: false };
  const full = testimonialFromDoc("a", { ...complete, quote: { en: "Words", hi: "शब्द" }, authorDetail: { en: "Surat" }, rating: 4 }, photo, "hi");
  assert.deepEqual(full, { id: "a", quote: "शब्द", quoteLang: "hi", name: "Test person one", detail: "Surat", rating: 4, photo: { src: "/media/a.webp", width: 640, height: 480, focalX: 40, focalY: 60, alt: "एक चित्र" } });
  assert.equal(testimonialFromDoc("a", complete, { ...photo, visualization: true }, "en").photo, undefined, "a visualization is no portrait");
});

/* -------------------------------------------------------------------------- */
/* Writing and publishing                                                      */
/* -------------------------------------------------------------------------- */

test("a testimonial is found and ticked by its id, and nothing else is taken for one", async () => {
  const { db, owner, helper } = await studio();
  const { id } = await createTestimonial(db, helper, { quote: "Words to begin with.", authorName: "Test person" });
  assert.equal((await getStudioRecord(db, helper, "testimonial", id))?.id, id);
  assert.deepEqual([(await recordById(db, helper, "testimonial", id))?.slug, (await listTestimonials(db, helper))[0].slug], [id, id]);
  for (const nonsense of ["test-person", "new", "", `${id}x`]) {
    assert.equal(await getStudioRecord(db, helper, "testimonial", nonsense), undefined, nonsense);
    assert.equal(await recordById(db, helper, "testimonial", nonsense), undefined, nonsense);
    assert.deepEqual(await setRecordStatus(db, owner, "testimonial", [nonsense], "hidden"), { changed: [], refused: [] }, nonsense);
  }
  assert.equal(await getStudioRecord(db, helper, "testimonial", randomUUID()), undefined);
  assert.equal(await getStudioRecord(db, helper, "creation", id), undefined, "its id opens nothing of another kind");
  assert.equal(await countRecords(db, helper, "testimonial"), 1);
});

test("staff write it, the owner publishes it, and the website reads nothing before that", async () => {
  const { db, owner, helper } = await studio();
  assert.deepEqual([await loadTestimonials(db), await listTestimonials(db, helper)], [[], []]);
  const { id } = await createTestimonial(db, helper, { quote: "Words to begin with.", authorName: "Test person" });
  assert.deepEqual(await loadTestimonials(db), [], "the customer may not have agreed yet, so it is not shown, also while the site is private");
  const started = await recordById(db, helper, "testimonial", id);
  assert.deepEqual(started?.published, { quote: { en: "Words to begin with." }, authorName: "Test person", authorDetail: { en: "" }, rating: null, photoId: null, source: "", permission: "", approvedOn: null });
  const early = await publishRecord(db, owner, "testimonial", id, 1, minute(1));
  assert.deepEqual(!early.ok && early.reason === "invalid" && early.problems, ["Write the source: where this comes from, and who gave it.", "Write the permission: how and when the customer agreed to have this shown.", "Choose the approval date."]);

  const portrait = await add(db);
  const doc: TestimonialDoc = { ...complete, rating: 5, photoId: portrait, authorDetail: { en: "A test town" } };
  assert.deepEqual(await saveRecordDraft(db, helper, "testimonial", id, 1, doc, minute(1)), { ok: true, version: 2 });
  assert.deepEqual(await saveRecordDraft(db, owner, "testimonial", id, 1, doc, minute(2)), { ok: false, reason: "conflict", version: 2, by: "Helper", at: minute(1).toISOString() });
  assert.deepEqual(await publishRecord(db, helper, "testimonial", id, 2), { ok: false, reason: "forbidden" });
  assert.deepEqual((await listTestimonials(db, helper)).map(({ name, quote, rating, status, hasDraft, draftBy }) => [name, quote, rating, status, hasDraft, draftBy]), [["Test person one", "Words of test entry one.", 5, "draft", true, "Helper"]]);
  assert.equal((await loadLiveSections(db)).testimonials, false);

  assert.deepEqual(await publishRecord(db, owner, "testimonial", id, 2, minute(3)), { ok: true, version: 3, changed: ["First published"] });
  const [shown, ...others] = await loadTestimonials(db);
  assert.equal(others.length, 0);
  assert.deepEqual(Object.keys(shown).sort(), ["authorDetail", "authorName", "id", "photo", "quote", "rating"], "where it comes from and the permission never leave the server");
  assert.deepEqual([shown.quote, shown.authorName, shown.authorDetail, shown.rating, shown.photo?.alt], [doc.quote, "Test person one", { en: "A test town" }, 5, { en: "A test portrait" }]);
  assert.equal((await loadLiveSections(db)).testimonials, true);

  // An earlier version comes back as a draft, without a photo that has left the library.
  const without = await saveRecordDraft(db, owner, "testimonial", id, 3, { ...doc, photoId: null }, minute(4));
  assert.ok(without.ok && (await publishRecord(db, owner, "testimonial", id, without.version, minute(4))).ok);
  await db.delete(media).where(eq(media.id, portrait));
  const history = await listRecordRevisions(db, helper, "testimonial", id);
  assert.deepEqual(history.map((line) => line.changed), [["Photo"], ["First published"]]);
  const restored = await restoreRecord(db, helper, "testimonial", id, history[1].id, 5);
  assert.deepEqual(restored, { ok: true, version: 6, leftOut: 1 });
  assert.deepEqual((await recordById(db, owner, "testimonial", id))?.draft?.doc, { ...doc, photoId: null });
});

test("several are published and hidden from the list; the last one hidden takes the section away", async () => {
  const { db, owner } = await studio();
  const shown = await publish(db, owner);
  const { id: unfinished } = await createTestimonial(db, owner, { quote: "Words to begin with.", authorName: "Test person two" });
  const { id: ready } = await createTestimonial(db, owner, { quote: "Words to begin with.", authorName: "Test person three" });
  assert.ok((await saveRecordDraft(db, owner, "testimonial", ready, 1, { ...complete, authorName: "Test person three" })).ok);
  const ids = [shown, unfinished, ready];
  const result = await setRecordStatus(db, owner, "testimonial", ids, "published", { seen: new Map([[shown, 3], [unfinished, 1], [ready, 2]]) });
  assert.ok(result !== "forbidden");
  assert.deepEqual([result.changed, result.refused.map(({ slug, title, problems }) => [slug, title, problems.length])], [[{ id: ready, slug: ready, title: "Test person three" }], [[unfinished, "Test person two", 3]]]);
  const hidden = await setRecordStatus(db, owner, "testimonial", ids, "hidden");
  assert.ok(hidden !== "forbidden" && hidden.changed.length === 3);
  assert.deepEqual([await loadTestimonials(db), (await loadLiveSections(db)).testimonials], [[], false]);
  const back = await setRecordStatus(db, owner, "testimonial", ids, "shown");
  assert.deepEqual(back !== "forbidden" && back.changed.map((row) => row.id).sort(), [shown, ready].sort());
});

test("the one published last stands first, until the owner arranges them", async () => {
  const { db, owner, helper } = await studio();
  const [one, two] = [await publish(db, owner, {}, minute(1)), await publish(db, owner, {}, minute(2))];
  const order = async () => (await loadTestimonials(db)).map((row) => row.id);
  assert.deepEqual(await order(), [two, one]);
  assert.equal(await arrangeRecords(db, helper, "testimonial", [one, two]), "forbidden");
  assert.equal(await arrangeRecords(db, owner, "testimonial", [one]), "unknown");
  assert.equal(await arrangeRecords(db, owner, "testimonial", []), "unknown");
  assert.equal(await arrangeRecords(db, owner, "testimonial", [one, two]), "done");
  assert.deepEqual(await order(), [one, two]);
  const three = await publish(db, owner, {}, minute(3));
  assert.deepEqual(await order(), [three, one, two]);
});

/* -------------------------------------------------------------------------- */
/* The photo                                                                   */
/* -------------------------------------------------------------------------- */

test("a customer's photo is never a design visualization, and the library knows where it stands", async () => {
  const { db, owner, helper } = await studio();
  const [portrait, drawing] = [await add(db), await add(db, { visualization: true })];
  const { id } = await createTestimonial(db, helper, { quote: "Words to begin with.", authorName: "Test person" });
  assert.ok((await saveRecordDraft(db, helper, "testimonial", id, 1, { ...complete, photoId: drawing })).ok);
  const refused = await publishRecord(db, owner, "testimonial", id, 2);
  assert.deepEqual(!refused.ok && refused.reason === "invalid" && refused.problems, ["The customer's photo is a design visualization. Choose a photograph, or take it out."]);

  const uses = async () => (await getMedia(db, helper, portrait))?.usedIn.map(({ type, label, href, draftOnly }) => [type, label, href, draftOnly]);
  assert.ok((await saveRecordDraft(db, helper, "testimonial", id, 2, { ...complete, photoId: portrait })).ok);
  assert.deepEqual(await uses(), [["testimonial", "Test person one", `/studio/testimonials/${id}`, true]]);
  const mark = { alt: { en: "A test portrait" }, caption: null, focalX: 50, focalY: 50, visualization: true };
  atTheLastMoment(() => updateMedia(db, owner, portrait, mark));
  const overtaken = await publishRecord(db, owner, "testimonial", id, 3);
  assert.match(String(!overtaken.ok && overtaken.reason === "invalid" && overtaken.problems), /marked there as a design visualization, just now/);
  assert.ok((await updateMedia(db, owner, portrait, { ...mark, visualization: false })).ok);
  assert.ok((await publishRecord(db, owner, "testimonial", id, 3)).ok);
  assert.deepEqual(await uses(), [["testimonial", "Test person one", `/studio/testimonials/${id}`, false]]);
  assert.deepEqual(await updateMedia(db, owner, portrait, mark), { ok: false, reason: "shownAsReal", places: [{ type: "testimonial", label: "Test person one" }] });
  assert.deepEqual(await updateMedia(db, helper, portrait, { ...mark, visualization: undefined }), { ok: false, reason: "onWebsite" });
  assert.equal((await deleteMedia(db, owner, portrait)).ok, false);

  // Hidden, its photo may be marked. Then it does not come back with it.
  await setRecordStatus(db, owner, "testimonial", [id], "hidden");
  assert.ok((await updateMedia(db, owner, portrait, mark)).ok);
  const back = await setRecordStatus(db, owner, "testimonial", [id], "shown");
  assert.deepEqual(back, { changed: [], refused: [{ id, slug: id, title: "Test person one", problems: ["The customer's photo is called a design visualization in the library now. Take the photo out of it, then publish it."] }] });
  assert.deepEqual(await loadTestimonials(db), []);
});

test("one draft that cannot be read does not close the list of the others, and new words of a photo count as a change", async () => {
  const { db, owner, helper } = await studio();
  const shown = await publish(db, owner, { rating: 4 }, minute(1));
  const portrait = await add(db);
  const { id } = await createTestimonial(db, helper, { quote: "Words to begin with.", authorName: "Test person two" });
  assert.ok((await saveRecordDraft(db, helper, "testimonial", id, 1, { ...complete, rating: 5, photoId: portrait }, minute(2))).ok);
  const line = async (of: string) => (await listTestimonials(db, owner)).find((row) => row.id === of);
  assert.deepEqual([(await line(id))?.rating, (await line(id))?.updatedAt], [5, minute(2)]);
  await db.insert(activityLog).values({ staffId: helper.id, staffName: helper.name, action: "media.edit", summary: "x", entityType: "media", entityId: portrait, createdAt: minute(6) });
  assert.deepEqual([(await line(id))?.updatedAt, (await line(shown))?.updatedAt], [minute(6), minute(1)]);

  for (const rating of [4.5, "many", 9]) {
    await db.update(testimonials).set({ draft: { doc: { ...complete, rating }, savedBy: { id: helper.id, name: "Helper" }, savedAt: minute(3).toISOString() } }).where(eq(testimonials.id, id));
    assert.deepEqual([(await line(id))?.rating, (await line(shown))?.rating], [null, 4], String(rating));
  }
});

/* -------------------------------------------------------------------------- */
/* A permission taken back                                                     */
/* -------------------------------------------------------------------------- */

test("the log never names the customer, and a deletion leaves no word behind", async () => {
  const { db, owner, helper } = await studio();
  const id = await publish(db, owner, { authorName: "Name Of Nobody", quote: { en: "Words nobody ever said." } });
  const other = await publish(db, owner);
  const portrait = await add(db);
  // An upload, which the owner may want to delete now.
  await db.insert(storedFiles).values({ key: `media/${portrait}/640.webp`, contentType: "image/webp", bytes: 3, data: Buffer.from([1, 2, 3]) });
  await db.update(media).set({ storageKey: `media/${portrait}/640.webp`, url: null }).where(eq(media.id, portrait));
  assert.ok((await saveRecordDraft(db, helper, "testimonial", id, 3, { ...complete, authorName: "Name Of Nobody", photoId: portrait })).ok);
  assert.equal(logName("testimonial", "Name Of Nobody"), "a testimonial");
  await logConsentRecord(db, helper, "testimonial", id, "testimonial.publish", `Published ${logName("testimonial", "Name Of Nobody")} (Name, Quote)`);
  assert.deepEqual((await db.select().from(activityLog)).map((line) => [line.staffName, line.summary, line.entityType, line.entityId]), [["Helper", "Published a testimonial (Name, Quote)", "testimonial", id]]);
  assert.deepEqual(await onlyUsedBy(db, owner, "testimonial", id), [{ id: portrait, alt: "A test portrait" }]);

  assert.deepEqual(await deleteForGood(db, helper, "testimonial", id), { ok: false, reason: "forbidden" });
  assert.deepEqual(await deleteForGood(db, owner, "testimonial", id), { ok: true });
  const left = JSON.stringify([await db.select().from(testimonials), await db.select().from(revisions), await db.select().from(activityLog)]);
  assert.doesNotMatch(left, /nobody/i);
  assert.deepEqual((await db.select().from(activityLog)).map((line) => line.summary).sort(), ["Deleted a testimonial", "Published a testimonial (deleted since)"]);
  assert.deepEqual((await loadTestimonials(db)).map((row) => row.id), [other]);
  assert.equal((await listRecordRevisions(db, owner, "testimonial", other)).length, 1);
  assert.equal((await getMedia(db, owner, portrait))?.useCount, 0, "the photo stays in the library, used nowhere");
  assert.deepEqual(await deleteForGood(db, owner, "testimonial", id), { ok: false, reason: "unknown" });
});
