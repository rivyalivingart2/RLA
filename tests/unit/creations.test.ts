import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { neonConfig } from "@neondatabase/serverless";
import { asc, eq } from "drizzle-orm";
import { neonExecutor } from "../../src/db/neon-executor";
import { activityLog, categories, creationImages, creations, media, products, redirects, revisions, staff as staffTable } from "../../src/db/schema";
import { seedProductsIfEmpty } from "../../src/db/seed";
import { websitePath } from "../../src/features/content/docs";
import {
  arrangeRecords,
  createCreation,
  deleteForGood,
  discardRecordDraft,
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
import { changedCreationParts, creationDocSchema, creationLimits, creationPictureProblems, creationProblems, type CreationDoc } from "../../src/features/creations/doc";
import { loadCreation, loadCreationList, loadMovedCreations } from "../../src/features/creations/load";
import { listCreations, listDesigns, previewCreation } from "../../src/features/creations/studio";
import { creationPicture, homeCreations, summaryIn, type CreationPicture } from "../../src/features/creations/types";
import { loadLiveSections } from "../../src/features/home/load";
import { deleteMedia, getMedia, listMedia, onlyUsedBy, searchMedia, updateMedia } from "../../src/features/media/studio";
import type { Staff } from "../../src/features/staff/store";
import { createNeonTestDatabase, url } from "../helpers/neon-database";

/*
 * Every entry here is made up for the test and says so in its words. None of
 * them is ever written anywhere but in the database of the test.
 */

type Database = Awaited<ReturnType<typeof createNeonTestDatabase>>["db"];

async function studio({ withProducts = false } = {}) {
  const { db } = await createNeonTestDatabase();
  if (withProducts) await seedProductsIfEmpty(neonExecutor(url), JSON.parse(readFileSync("db/seed/catalogue.json", "utf8")));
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

/** An item of the library, as an upload leaves it. A photograph of something real unless the test says otherwise. */
async function add(db: Database, by: Staff, { kind = "image", visualization = false, still = true, alt = "A test picture", caption }: { kind?: "image" | "video"; visualization?: boolean; still?: boolean; alt?: string; caption?: string } = {}): Promise<string> {
  const id = randomUUID();
  const files = [...(still ? [`media/${id}/640.webp`] : []), ...(kind === "video" ? [`media/${id}/video.mp4`] : [])];
  for (const key of files) await neonExecutor(url).query(`INSERT INTO "stored_files" ("key", "content_type", "bytes", "data") VALUES ('${key}', 'x/x', 3, '\\x010203')`);
  await db.insert(media).values({
    id,
    kind,
    storageKey: files.at(-1),
    variants: still ? [{ width: 640, storageKey: `media/${id}/640.webp` }] : [],
    alt: { en: alt },
    caption: caption ? { en: caption } : null,
    contentType: kind === "video" ? "video/mp4" : "image/webp",
    width: 640,
    height: 480,
    visualization,
    createdBy: by.id,
  });
  return id;
}

const complete: CreationDoc = {
  slug: "test-entry-one",
  title: { en: "Test entry one" },
  story: { en: "Words of the test." },
  pictures: [],
  productId: null,
  completedOn: null,
  featured: false,
  source: "The test itself",
  permission: "The test agreed in writing",
  approvedOn: "2026-12-30",
};

/** Starts a creation, saves a complete document for it and publishes it. */
async function publish(db: Database, owner: Staff, doc: Partial<CreationDoc>, now = minute(1)) {
  const { id, slug } = await createCreation(db, owner, { title: doc.title?.en ?? complete.title.en });
  const saved = await saveRecordDraft(db, owner, "creation", id, 1, { ...complete, slug, ...doc }, now);
  assert.ok(saved.ok);
  const result = await publishRecord(db, owner, "creation", id, saved.version, now);
  assert.ok(result.ok, JSON.stringify(result));
  return { id, slug: doc.slug ?? slug, version: result.version };
}

async function open(db: Database, staff: Staff, id: string) {
  const record = await recordById(db, staff, "creation", id);
  assert.ok(record);
  return record;
}

/** Saves a change as a draft and tries to publish it. */
async function change(db: Database, owner: Staff, id: string, patch: Partial<CreationDoc>, now = minute(2)) {
  const record = await open(db, owner, id);
  const saved = await saveRecordDraft(db, owner, "creation", id, record.version, { ...(record.draft?.doc ?? record.published), ...patch }, now);
  assert.ok(saved.ok);
  return publishRecord(db, owner, "creation", id, saved.version, now);
}

/** Runs `meanwhile` just before a batch that holds rows is sent: after everything was checked, before anything is written. */
function atTheLastMoment(meanwhile: () => Promise<unknown>, holds = "for update") {
  const send = neonConfig.fetchFunction;
  neonConfig.fetchFunction = async (address: unknown, init?: { body?: unknown }) => {
    if (String(init?.body).includes(holds)) {
      neonConfig.fetchFunction = send;
      await meanwhile();
    }
    return send(address, init);
  };
}

const problemsOf = (result: Awaited<ReturnType<typeof publishRecord>>) => (!result.ok && result.reason === "invalid" ? result.problems : result);

/* -------------------------------------------------------------------------- */
/* The document                                                                */
/* -------------------------------------------------------------------------- */

test("a creation is tidied when it is saved and kept within the limits", () => {
  const id = randomUUID();
  const parsed = creationDocSchema.parse({ ...complete, title: { en: " Test entry one\u0000 ", hi: " " }, pictures: [id, id.toUpperCase()], source: " The test itself ", extra: 1 });
  assert.deepEqual(parsed, { ...complete, pictures: [id] }, "the same picture counts once, and an empty translation is left out");
  const refusal = (patch: object) => creationDocSchema.safeParse({ ...complete, ...patch }).error?.issues[0].message;
  assert.equal(refusal({ title: { en: "x".repeat(121) } }), "The title may be up to 120 characters.");
  assert.equal(refusal({ story: { en: "x", gu: "x".repeat(1201) } }), "The story may be up to 1,200 characters.");
  assert.equal(refusal({ permission: "x".repeat(301) }), "The permission may be up to 300 characters.");
  assert.equal(refusal({ completedOn: "2027-02-30" }), "Choose the finish date from the calendar.");
  assert.equal(refusal({ pictures: ["/media/a.webp"] }), "A picture in the list is not from the library. Remove it and add it again.");
  assert.equal(refusal({ pictures: Array.from({ length: creationLimits.pictures + 1 }, () => randomUUID()) }), "A creation may have up to 24 pictures and films.");
});

test("everything that is missing is named, and nothing may be dated in the future", () => {
  assert.deepEqual(creationProblems({ ...complete, pictures: ["x"] }, today), []);
  const nothing: CreationDoc = { slug: "", title: { en: "" }, story: { en: "", hi: "कुछ" }, pictures: [], productId: null, completedOn: null, featured: false, source: "", permission: "", approvedOn: null };
  assert.deepEqual(creationProblems(nothing, today), [
    "Write the English title, at least 2 characters.",
    "Write the story in English too, or empty it in every language.",
    "Add at least one photograph or film of the finished piece.",
    "The address may use only small letters, numbers and hyphens, such as caring-for-resin.",
    "Write the source: where this comes from, and who gave it.",
    "Write the permission: how and when the customer agreed to have this shown.",
    "Choose the approval date.",
  ]);
  const late = { ...complete, pictures: ["x"], approvedOn: "2027-01-06", completedOn: "2027-01-06" };
  assert.deepEqual(creationProblems(late, today), ["The finish date is in the future. Choose the day the piece was finished, or leave it empty.", "The approval date is in the future. Choose the day it was approved."]);
  assert.deepEqual(creationProblems(late, "2027-01-06"), []);
  assert.deepEqual(creationProblems({ ...complete, pictures: ["x"], slug: "new" }, today).length, 1);

  const picture: CreationPicture = { id: "a", picture: { src: "/a.webp", focalX: 50, focalY: 50 }, alt: { en: "A" }, caption: null, visualization: false };
  const library = { a: picture, drawn: { ...picture, visualization: true }, silent: { ...picture, alt: { en: " " } }, film: { ...picture, picture: null } };
  assert.deepEqual(creationPictureProblems(["a", "film", "gone"], library), [], "what has left the library is said elsewhere");
  assert.deepEqual(creationPictureProblems(["film", "drawn", "silent"], library), [
    "Picture 2 is a design visualization. A creation shows photographs and films of finished pieces only, so take it out.",
    "Picture 3 has no description. Open it in the library and write one.",
    "The first picture is a film without a still, so lists would have nothing to show. Put a photograph first.",
  ]);
  assert.deepEqual(changedCreationParts(complete, { ...complete, pictures: ["x"], permission: "y", featured: true, title: { en: "Test entry one", hi: "परीक्षण" } }), ["Pictures", "Featured", "Permission", "Translations"]);
  assert.equal(websitePath("creation", "a"), "/creations/a");
});

/* -------------------------------------------------------------------------- */
/* Nothing without an entry, and nothing before it is published                */
/* -------------------------------------------------------------------------- */

test("with no entry there is nothing to show, and no answer about one", async () => {
  const { db, helper } = await studio();
  assert.deepEqual(await loadCreationList(db), []);
  assert.equal(await loadCreation(db, "test-entry-one"), undefined);
  assert.deepEqual(await loadMovedCreations(db), {});
  assert.deepEqual(await listCreations(db, helper), []);
  assert.deepEqual(await loadLiveSections(db), { creations: false, testimonials: false, instagram: false });
});

test("a creation is written by staff, published by the owner, and only then read by the website", async () => {
  const { db, owner, helper } = await studio();
  const first = await createCreation(db, helper, { title: "Test entry one" });
  const second = await createCreation(db, helper, { title: "Test entry one" });
  assert.deepEqual([first.slug, second.slug, (await createCreation(db, helper, { title: "परीक्षण" })).slug, (await createCreation(db, helper, { title: "New" })).slug], ["test-entry-one", "test-entry-one-2", "creation", "new-2"]);

  const [photo, other] = [await add(db, helper, { caption: "A caption of the test" }), await add(db, helper)];
  const doc = { ...complete, title: { en: "Test entry one, longer" }, pictures: [photo, other], completedOn: "2026-12-20" };
  const saved = await saveRecordDraft(db, helper, "creation", first.id, 1, doc, minute(1));
  assert.deepEqual(saved, { ok: true, version: 2 });
  // An unpublished one may lack the permission, so nothing of the website reads it, whether the site is private or not.
  assert.deepEqual([await loadCreationList(db), await loadCreation(db, first.slug), (await loadLiveSections(db)).creations], [[], undefined, false]);
  const [row] = (await listCreations(db, helper)).filter((item) => item.id === first.id);
  assert.deepEqual([row.title, row.status, row.hasDraft, row.draftBy, row.completedOn, row.cover?.id, row.slug, row.version], ["Test entry one, longer", "draft", true, "Helper", "2026-12-20", photo, "test-entry-one", 2], "the list shows what the draft says");

  assert.deepEqual(await publishRecord(db, helper, "creation", first.id, 2), { ok: false, reason: "forbidden" });
  assert.equal(await setRecordStatus(db, helper, "creation", [first.id], "published"), "forbidden");
  assert.deepEqual(await publishRecord(db, owner, "creation", first.id, 1), { ok: false, reason: "conflict", version: 2, by: "Helper", at: minute(1).toISOString() });
  assert.deepEqual(await publishRecord(db, owner, "creation", first.id, 2, minute(3)), { ok: true, version: 3, changed: ["First published"] });

  const file = (id: string) => ({ src: `/uploads/${id}/640.webp`, srcSet: `/uploads/${id}/640.webp 640w`, width: 640, height: 480, focalX: 50, focalY: 50 });
  const shown = (id: string, caption: string | null) => ({ id, picture: file(id), width: 640, height: 480, alt: { en: "A test picture" }, caption: caption ? { en: caption } : null, visualization: false });
  assert.deepEqual(await loadCreation(db, first.slug), {
    slug: "test-entry-one",
    title: { en: "Test entry one, longer" },
    story: { en: "Words of the test." },
    pictures: [shown(photo, "A caption of the test"), shown(other, null)],
    completedOn: "2026-12-20",
    publishedAt: minute(3).toISOString(),
  }, "and nothing of its source, its permission or its approval");
  const list = await loadCreationList(db);
  assert.deepEqual(list, [{ slug: "test-entry-one", title: { en: "Test entry one, longer" }, completedOn: "2026-12-20", featured: false, cover: shown(photo, "A caption of the test") }], "a list has one picture and no story");
  assert.deepEqual(summaryIn(list[0], "hi"), { slug: "test-entry-one", title: "Test entry one, longer", completedOn: "2026-12-20", featured: false, cover: { id: photo, picture: file(photo), width: 640, height: 480, alt: "A test picture", caption: "A caption of the test" } }, "English where there is no Hindi");
  assert.equal((await loadLiveSections(db)).creations, true);

  // A draft of something public stays out of sight, and can be thrown away.
  const again = await saveRecordDraft(db, helper, "creation", first.id, 3, { ...doc, title: { en: "Not public yet" }, pictures: [other] }, minute(4));
  assert.ok(again.ok);
  assert.deepEqual(await loadCreationList(db), list);
  const waiting = await getStudioRecord(db, helper, "creation", first.slug);
  assert.deepEqual([waiting?.draft?.doc.title.en, waiting?.published.pictures, Object.keys(waiting?.pictures ?? {}).sort()], ["Not public yet", [photo, other], [photo, other].sort()]);
  assert.equal((await listCreations(db, helper)).find((item) => item.id === first.id)?.title, "Test entry one, longer");
  const preview = await previewCreation(db, helper, waiting!);
  assert.deepEqual([preview.title.en, preview.pictures.map((picture) => picture.id)], ["Not public yet", [other]]);
  assert.ok((await discardRecordDraft(db, helper, "creation", first.id, again.version)).ok);

  // The history brings an earlier version back as a draft.
  assert.ok((await change(db, owner, first.id, { story: { en: "" }, pictures: [other, photo] }, minute(5))).ok);
  assert.deepEqual([(await loadCreation(db, first.slug))?.story, (await loadCreation(db, first.slug))?.pictures.map(({ id }) => id)], [undefined, [other, photo]], "the order of the pictures is the order of the document");
  const history = await listRecordRevisions(db, helper, "creation", first.id);
  assert.deepEqual(history.map((line) => line.changed), [["Story", "Pictures"], ["First published"]]);
  const record = await open(db, owner, first.id);
  assert.deepEqual(await restoreRecord(db, helper, "creation", first.id, history[1].id, record.version), { ok: true, version: record.version + 1, leftOut: 0 });
  assert.deepEqual((await open(db, owner, first.id)).draft?.doc, doc);
});

test("a creation that lacks something is not published, and every missing thing is named", async () => {
  const { db, owner } = await studio({ withProducts: true });
  const { id } = await createCreation(db, owner, { title: "Test entry one" });
  assert.deepEqual(problemsOf(await publishRecord(db, owner, "creation", id, 1, minute(1))), [
    "Add at least one photograph or film of the finished piece.",
    "Write the source: where this comes from, and who gave it.",
    "Write the permission: how and when the customer agreed to have this shown.",
    "Choose the approval date.",
  ]);
  const taken = await publish(db, owner, { title: { en: "Test entry two" }, pictures: [await add(db, owner)] });
  const gone = randomUUID();
  assert.deepEqual(problemsOf(await change(db, owner, id, { ...complete, slug: taken.slug, productId: "DP999", pictures: [gone], approvedOn: "2027-01-06" })), [
    "The approval date is in the future. Choose the day it was approved.",
    'Another creation already uses the address "test-entry-two". Choose a different address.',
    "Choose the design again: the one that is linked does not exist.",
    "Picture 1 is no longer in the library. Choose another one, or take it out.",
  ]);
  // In India it is the 6th already while it is still the 5th in Greenwich.
  assert.deepEqual(problemsOf(await change(db, owner, id, { slug: "test-entry-one", productId: null, pictures: [await add(db, owner)] }, new Date("2027-01-05T19:00:00Z"))), { ok: true, version: 4, changed: ["First published"] });
  assert.equal((await loadCreationList(db)).length, 2);
});

/* -------------------------------------------------------------------------- */
/* Only photographs and films of something real                                */
/* -------------------------------------------------------------------------- */

test("a design visualization cannot be published as a creation", async () => {
  const { db, owner, helper } = await studio();
  const [photo, drawing] = [await add(db, helper), await add(db, helper, { visualization: true })];
  const { id } = await createCreation(db, owner, { title: "Test entry one" });
  assert.deepEqual(problemsOf(await change(db, owner, id, { ...complete, pictures: [photo, drawing] })), ["Picture 2 is a design visualization. A creation shows photographs and films of finished pieces only, so take it out."]);
  assert.equal(await db.$count(creationImages), 0, "and nothing of it is written");
  assert.deepEqual(await loadCreationList(db), []);

  // The picture is called a visualization, or deleted, in the very moment of publishing.
  const details = { alt: { en: "A test picture" }, caption: null, focalX: 50, focalY: 50 };
  const now = async () => (await open(db, owner, id)).version;
  assert.ok((await saveRecordDraft(db, owner, "creation", id, await now(), { ...complete, pictures: [photo] })).ok);
  const version = await now();
  atTheLastMoment(() => updateMedia(db, owner, photo, { ...details, visualization: true }));
  assert.deepEqual(problemsOf(await publishRecord(db, owner, "creation", id, version)), ["A picture in it was deleted from the library, or marked there as a design visualization, just now. Publish again to see which one."]);
  assert.deepEqual([(await open(db, owner, id)).status, await now()], ["draft", version], "nothing was published and the draft is as it was");
  assert.deepEqual(await updateMedia(db, owner, photo, { ...details, visualization: false }), { ok: true });
  atTheLastMoment(() => db.delete(media).where(eq(media.id, photo)));
  assert.match(String(problemsOf(await publishRecord(db, owner, "creation", id, version))), /just now/);
  assert.deepEqual(problemsOf(await publishRecord(db, owner, "creation", id, version)), ["Picture 1 is no longer in the library. Choose another one, or take it out."]);
});

test("what visitors see as real cannot be called a visualization, and a hidden creation does not come back with one", async () => {
  const { db, owner } = await studio();
  const photo = await add(db, owner);
  const { id, slug } = await publish(db, owner, { pictures: [photo] });
  const details = { alt: { en: "Other words" }, caption: null, focalX: 50, focalY: 50 };
  const isDrawing = async () => (await getMedia(db, owner, photo))?.visualization;
  assert.deepEqual(await updateMedia(db, owner, photo, { ...details, visualization: true }), { ok: false, reason: "shownAsReal", places: [{ type: "creation", label: "Test entry one" }] });
  assert.equal(await isDrawing(), false);
  assert.deepEqual(await updateMedia(db, owner, photo, { ...details, visualization: false }), { ok: true }, "its words can be changed");

  // While it is being marked somebody publishes it: the mark waits for that, and is then refused.
  assert.ok((await setRecordStatus(db, owner, "creation", [id], "draft")) !== "forbidden");
  atTheLastMoment(async () => assert.ok((await publishRecord(db, owner, "creation", id, (await open(db, owner, id)).version)).ok));
  assert.equal((await updateMedia(db, owner, photo, { ...details, visualization: true })).ok, false);
  assert.equal(await isDrawing(), false);

  // Hidden, the picture may be marked. The creation then stays hidden until another one stands there.
  const other = await publish(db, owner, { title: { en: "Test entry two" }, pictures: [await add(db, owner)] });
  const hidden = await setRecordStatus(db, owner, "creation", [id, other.id], "hidden");
  assert.ok(hidden !== "forbidden" && hidden.changed.length === 2);
  assert.equal((await loadLiveSections(db)).creations, false, "hiding the last one takes the whole section away");
  assert.equal((await loadCreation(db, slug)), undefined);
  assert.deepEqual(await updateMedia(db, owner, photo, { ...details, visualization: true }), { ok: true });
  const again = await setRecordStatus(db, owner, "creation", [id, other.id], "shown");
  assert.deepEqual(again, {
    changed: [{ id: other.id, slug: other.slug, title: "Test entry two" }],
    refused: [{ id, slug, title: "Test entry one", problems: ["One of its pictures is called a design visualization in the library now. Take that picture out of it, then publish it."] }],
  });
  assert.equal((await open(db, owner, id)).status, "hidden");
  assert.deepEqual(await setRecordStatus(db, owner, "creation", [id], "published"), {
    changed: [],
    refused: [{ id, slug, title: "Test entry one", problems: ["Picture 1 is a design visualization. A creation shows photographs and films of finished pieces only, so take it out."] }],
  });
  // Should the database ever say otherwise, the website still leaves it out.
  await db.update(creations).set({ status: "published" }).where(eq(creations.id, id));
  assert.deepEqual([(await loadCreationList(db)).map((creation) => creation.slug), await loadCreation(db, slug)], [[other.slug], undefined]);
});

test("a film can be one of the pictures, and the first only with a still", async () => {
  const { db, owner, helper } = await studio();
  const [photo, film, bare] = [await add(db, helper), await add(db, helper, { kind: "video" }), await add(db, helper, { kind: "video", still: false })];
  const { id, slug } = await createCreation(db, owner, { title: "Test entry one" });
  assert.deepEqual(problemsOf(await change(db, owner, id, { ...complete, pictures: [bare, photo] })), ["The first picture is a film without a still, so lists would have nothing to show. Put a photograph first."]);
  assert.ok((await change(db, owner, id, { pictures: [film, bare, photo] })).ok);
  const pictures = (await loadCreation(db, slug))?.pictures ?? [];
  assert.deepEqual(pictures.map((item) => [item.picture?.src, item.film]), [
    [`/uploads/${film}/640.webp`, { src: `/uploads/${film}/video.mp4` }],
    [undefined, { src: `/uploads/${bare}/video.mp4` }],
    [`/uploads/${photo}/640.webp`, undefined],
  ]);
  assert.deepEqual((await loadCreationList(db))[0].cover.film, pictures[0].film);
  assert.equal(creationPicture({ id: "x", kind: "image", url: null, storageKey: "x", variants: null, contentType: "image/webp", width: 1, height: 1, focalX: 50, focalY: 50, alt: { en: "x" }, caption: null, visualization: false }), null, "a picture that cannot be shown is none");

  // The window that chooses them: films only where they are asked for, and what is real first.
  const drawing = await add(db, helper, { visualization: true });
  const found = async (options: Parameters<typeof searchMedia>[2]) => (await searchMedia(db, helper, options)).map((item) => item.id);
  assert.deepEqual(new Set(await found({})), new Set([drawing, photo]));
  assert.equal((await found({ realFirst: true })).at(-1), drawing);
  assert.equal((await found({ films: true, realFirst: true })).length, 4);
  assert.deepEqual((await searchMedia(db, helper, { films: true })).find((item) => item.id === bare)?.src, null);
});

/* -------------------------------------------------------------------------- */
/* The library                                                                 */
/* -------------------------------------------------------------------------- */

test("the library knows where a creation uses a picture, and whether visitors were ever shown it", async () => {
  const { db, owner, helper } = await studio();
  const photo = await add(db, helper);
  const { id } = await createCreation(db, helper, { title: "Test entry one" });
  const uses = async () => (await getMedia(db, helper, photo))?.usedIn.map(({ type, label, href, draftOnly }) => [type, label, href, draftOnly]);
  const here = (label: string, draftOnly: boolean) => [["creation", label, `/studio/creations/${id}`, draftOnly]];
  assert.deepEqual(await uses(), []);
  assert.ok((await saveRecordDraft(db, helper, "creation", id, 1, { ...complete, title: { en: "Test entry, renamed" }, pictures: [photo] })).ok);
  assert.deepEqual(await uses(), here("Test entry, renamed", true), "a saved draft counts");
  assert.deepEqual(await deleteMedia(db, owner, photo), { ok: false, reason: "used" });
  assert.deepEqual(await updateMedia(db, helper, photo, { alt: { en: "The helper's words" }, caption: null, focalX: 50, focalY: 50 }), { ok: true });
  assert.ok((await publishRecord(db, owner, "creation", id, 2)).ok);
  assert.deepEqual(await uses(), here("Test entry, renamed", false));
  assert.equal((await listMedia(db, helper, { use: "used" })).items[0].useCount, 1);

  // Hidden counts as published: one press shows it again, with whatever the library says by then.
  for (const status of ["hidden", "draft"] as const) {
    assert.ok((await setRecordStatus(db, owner, "creation", [id], status)) !== "forbidden");
    assert.deepEqual(await uses(), here("Test entry, renamed", false), status);
    assert.deepEqual(await updateMedia(db, helper, photo, { alt: { en: "Never seen by the owner" }, caption: null, focalX: 50, focalY: 50 }), { ok: false, reason: "onWebsite" });
  }
  const spare = await add(db, helper);
  assert.ok((await change(db, owner, id, { pictures: [spare] })).ok);
  assert.deepEqual([await uses(), (await getMedia(db, helper, photo))?.earlierIn], [[], [{ type: "creation", id, label: "Test entry, renamed" }]]);
});

/* -------------------------------------------------------------------------- */
/* Addresses, the design, the order                                            */
/* -------------------------------------------------------------------------- */

test("a changed address leads on to the new one, and one that is taken is refused by name", async () => {
  const { db, owner } = await studio();
  const photo = await add(db, owner);
  const { id } = await publish(db, owner, { slug: "test-a", pictures: [photo] });
  const moved = async () => Object.fromEntries(Object.entries(await loadMovedCreations(db)).map(([from, { to, permanent }]) => [from, permanent ? "for good" : to]));
  assert.deepEqual(await moved(), {}, "before it was published nobody knew an address");
  assert.ok((await change(db, owner, id, { slug: "test-b" })).ok);
  assert.ok((await change(db, owner, id, { slug: "test-c" })).ok);
  assert.deepEqual(await moved(), { "/creations/test-a": "/creations/test-c", "/creations/test-b": "/creations/test-c" });
  assert.equal((await getStudioRecord(db, owner, "creation", "test-a"))?.id, id, "an old link into Studio opens it too");
  const other = await createCreation(db, owner, { title: "Test a" });
  assert.equal(other.slug, "test-a-2", "a new one does not take an address that leads elsewhere");
  assert.deepEqual(problemsOf(await change(db, owner, other.id, { ...complete, slug: "test-a", pictures: [photo] })), ['Another creation had the address "test-a" before, and links to it still lead there. Choose a different address.']);
  assert.ok((await change(db, owner, id, { slug: "test-a" })).ok, "its own former address may be taken back");
  assert.deepEqual(await moved(), { "/creations/test-b": "/creations/test-a", "/creations/test-c": "/creations/test-a" });

  // Somebody else takes the address in the moment of publishing.
  const third = await createCreation(db, owner, { title: "Test entry three" });
  const saved = await saveRecordDraft(db, owner, "creation", third.id, 1, { ...complete, slug: "test-d", pictures: [photo] });
  assert.ok(saved.ok);
  atTheLastMoment(() => db.update(creations).set({ slug: "test-d" }).where(eq(creations.id, other.id)));
  assert.deepEqual(problemsOf(await publishRecord(db, owner, "creation", third.id, saved.version)), ['Another creation already uses the address "test-d". Choose a different address.']);
});

test("the design a creation was made from is linked only while the shop shows it", async () => {
  const { db, owner, helper } = await studio({ withProducts: true });
  const { slug } = await publish(db, owner, { productId: "DP001", pictures: [await add(db, owner)] });
  const madeFrom = async () => (await loadCreation(db, slug))?.madeFrom;
  const [product] = await db.select().from(products).where(eq(products.id, "DP001"));
  const link = { id: "DP001", slug: product.slug, name: product.name };
  assert.deepEqual(await madeFrom(), link);
  const designs = await listDesigns(db, helper);
  assert.deepEqual([designs.length, designs[0]], [120, { id: "DP001", name: product.name.en, onWebsite: true }]);

  await db.update(products).set({ status: "hidden" }).where(eq(products.id, "DP001"));
  assert.equal(await madeFrom(), undefined);
  assert.equal((await listDesigns(db, helper))[0].onWebsite, false);
  await db.update(products).set({ status: "published" }).where(eq(products.id, "DP001"));
  await db.update(categories).set({ visible: false }).where(eq(categories.id, product.categoryId));
  assert.equal(await madeFrom(), undefined, "a hidden category hides its products");
  await db.update(categories).set({ visible: true });
  assert.deepEqual(await madeFrom(), link);
});

test("the newest piece first, until the owner arranges them", async () => {
  const { db, owner, helper } = await studio();
  const photo = await add(db, owner);
  const make = async (name: string, completedOn: string | null, at: number, featured = false) => (await publish(db, owner, { title: { en: `Test entry ${name}` }, completedOn, featured, pictures: [photo] }, minute(at))).id;
  const one = await make("one", "2026-03-01", 3);
  const two = await make("two", null, 2);
  const three = await make("three", "2026-12-24", 1, true);
  const draft = await createCreation(db, helper, { title: "Test entry four" });
  const order = async () => (await loadCreationList(db)).map((creation) => creation.slug.replace("test-entry-", ""));
  assert.deepEqual(await order(), ["two", "three", "one"], "by the day it was finished, else the day it was published");
  assert.deepEqual(homeCreations(await loadCreationList(db), 2).map((creation) => creation.slug), ["test-entry-three", "test-entry-two"], "on the home page what is featured comes first");

  const before = (await open(db, owner, one)).version;
  assert.equal(await arrangeRecords(db, helper, "creation", [one, two, three]), "forbidden");
  assert.equal(await arrangeRecords(db, owner, "creation", [one, two]), "unknown");
  assert.equal(await arrangeRecords(db, owner, "creation", [one, two, three, draft.id]), "unknown", "one that is not published has no place yet");
  assert.equal(await arrangeRecords(db, owner, "creation", [one, one, three]), "unknown");
  assert.equal(await arrangeRecords(db, owner, "creation", [one, three, two]), "done");
  assert.deepEqual(await order(), ["one", "three", "two"]);
  assert.deepEqual((await listCreations(db, owner)).filter((row) => row.status === "published").map((row) => row.id), [one, three, two]);
  assert.equal((await open(db, owner, one)).version, before, "moving is no save, so an open editor meets no conflict");
  await make("five", "2020-01-01", 4);
  assert.deepEqual(await order(), ["five", "one", "three", "two"], "what is published later stands above what was arranged");
});

test("several are published, hidden and returned to draft from the list, and the others are named", async () => {
  const { db, owner } = await studio();
  const photo = await add(db, owner);
  const made = await Promise.all(["one", "two", "three"].map((name) => createCreation(db, owner, { title: `Test entry ${name}` })));
  const [one, two, three] = made;
  for (const { id, slug } of [one, two]) assert.ok((await saveRecordDraft(db, owner, "creation", id, 1, { ...complete, title: { en: `Draft of ${slug}` }, slug, pictures: [photo] })).ok);
  const ids = made.map(({ id }) => id);
  const seen = new Map([[one.id, 2], [two.id, 1], [three.id, 1]]);
  const result = await setRecordStatus(db, owner, "creation", ids, "published", { seen, now: minute(5) });
  assert.ok(result !== "forbidden");
  assert.deepEqual(result.changed, [{ id: one.id, slug: one.slug, title: "Draft of test-entry-one" }]);
  assert.deepEqual(result.refused.map(({ slug, problems }) => [slug, problems[0]]), [
    [two.slug, "It was changed after you opened this list. Open it and look at it before you publish it."],
    [three.slug, "Add at least one photograph or film of the finished piece."],
  ]);
  assert.deepEqual((await loadCreationList(db)).map((creation) => creation.slug), [one.slug]);

  assert.deepEqual(await setRecordStatus(db, owner, "creation", ids, "hidden"), { changed: made.map(({ id, slug }, index) => ({ id, slug, title: index === 0 ? "Draft of test-entry-one" : `Test entry ${["", "two", "three"][index]}` })), refused: [] });
  // Hidden and shown again it is the same one, and not a new one.
  const back = await setRecordStatus(db, owner, "creation", ids, "shown");
  assert.deepEqual(back !== "forbidden" && back.changed.map(({ slug }) => slug), [one.slug], "what was never published does not come along");
  assert.equal((await loadCreation(db, one.slug))?.publishedAt, minute(5).toISOString());
});

test("a creation is hidden from a list that was opened before its address changed", async () => {
  const { db, owner } = await studio();
  const { id, version } = await publish(db, owner, { slug: "test-a", pictures: [await add(db, owner)] });
  const seen = new Map([[id, version]]);
  assert.ok((await change(db, owner, id, { slug: "test-b" })).ok);
  const asked = await setRecordStatus(db, owner, "creation", [id], "published", { seen });
  assert.deepEqual(asked, { changed: [], refused: [] }, "it is published already");
  assert.deepEqual(await setRecordStatus(db, owner, "creation", [id], "hidden", { seen }), { changed: [{ id, slug: "test-b", title: "Test entry one" }], refused: [] });
  assert.deepEqual(await loadCreationList(db), []);
  assert.deepEqual(await setRecordStatus(db, owner, "creation", ["test-b"], "shown"), { changed: [], refused: [] }, "an address names none");
});

test("one draft that cannot be read does not close the list of the others", async () => {
  const { db, owner, helper } = await studio();
  await publish(db, owner, { pictures: [await add(db, owner)], featured: true });
  const { id } = await createCreation(db, helper, { title: "Test entry two" });
  const broken = { doc: { title: { en: "Test entry, broken" }, featured: "perhaps", completedOn: "one day", pictures: "none" }, savedBy: { id: helper.id, name: "Helper" }, savedAt: minute(1).toISOString() };
  await db.update(creations).set({ draft: broken }).where(eq(creations.id, id));
  const list = await listCreations(db, owner);
  assert.equal(list.length, 2);
  const line = list.find((row) => row.id === id);
  assert.deepEqual([line?.title, line?.featured, line?.completedOn, line?.cover, line?.hasDraft], ["Test entry, broken", false, null, undefined, true]);
  assert.equal(list.find((row) => row.id !== id)?.featured, true);
});

test("the list says so when the words of a picture changed after the draft was saved", async () => {
  const { db, owner, helper } = await studio();
  const [photo, other] = [await add(db, helper), await add(db, helper)];
  const { id } = await createCreation(db, helper, { title: "Test entry one" });
  assert.ok((await saveRecordDraft(db, helper, "creation", id, 1, { ...complete, pictures: [photo] }, minute(1))).ok);
  const changed = async () => (await listCreations(db, owner)).find((row) => row.id === id)?.updatedAt;
  const edited = (item: string, at: number) => db.insert(activityLog).values({ staffId: helper.id, staffName: helper.name, action: "media.edit", summary: "Changed the details of a library item: x", entityType: "media", entityId: item, createdAt: minute(at) });
  await edited(photo, 0);
  await edited(other, 9);
  assert.deepEqual(await changed(), minute(1), "before the draft, or another picture");
  await edited(photo, 5);
  assert.deepEqual(await changed(), minute(5));
  // Once it is published only the owner changes them, and every draft has a date of its own again.
  assert.ok((await publishRecord(db, owner, "creation", id, 2, minute(7))).ok);
  assert.deepEqual(await changed(), minute(7));
});

/* -------------------------------------------------------------------------- */
/* A permission taken back                                                     */
/* -------------------------------------------------------------------------- */

test("a creation that is deleted leaves no word of itself behind", async () => {
  const { db, owner, helper } = await studio();
  const [first, second, shared, earlier] = [await add(db, helper, { alt: "Only here" }), await add(db, helper), await add(db, helper), await add(db, helper, { alt: "In an earlier version" })];
  const secret = "Name Of Nobody";
  const { id } = await publish(db, owner, { title: { en: secret }, slug: "name-of-nobody", pictures: [first, earlier] }, minute(1));
  const kept = await publish(db, owner, { title: { en: "Test entry two" }, slug: "test-two", pictures: [shared] }, minute(1));
  assert.ok((await change(db, owner, kept.id, { slug: "test-two-moved" })).ok);
  assert.ok((await change(db, owner, id, { slug: "nobody-moved", story: { en: `${secret} in the story` }, pictures: [first, shared] })).ok);
  const saved = await saveRecordDraft(db, helper, "creation", id, (await open(db, owner, id)).version, { ...complete, title: { en: `${secret} "again"` }, pictures: [second, shared] });
  assert.ok(saved.ok);

  // The lines the actions write, for both records, and one that was written in another way.
  const log = (record: string, action: string, words: (name: string) => string, title = secret) => logConsentRecord(db, helper, "creation", record, `creation.${action}`, words(logName("creation", title)));
  await log(id, "create", (name) => `Started ${name}`);
  await log(id, "draft", (name) => `Saved a draft of ${name}`, `${secret} "again" and the creation "${secret}"`);
  await log(id, "publish", (name) => `Published ${name} (Story, Pictures)`);
  await log(id, "status", (name) => `Hidden from the website: ${name}`);
  await log(kept.id, "publish", (name) => `Published ${name}`, "Test entry two");
  await db.insert(activityLog).values({ staffId: helper.id, staffName: helper.name, action: "creation.other", summary: `${secret} was here`, entityType: "creation", entityId: id });

  assert.deepEqual(new Set((await onlyUsedBy(db, owner, "creation", id)).map((picture) => picture.id)), new Set([first, second, earlier]), "not the one that another creation shows");

  assert.deepEqual(await deleteForGood(db, helper, "creation", id), { ok: false, reason: "forbidden" });
  assert.deepEqual(await deleteForGood(db, owner, "creation", randomUUID()), { ok: false, reason: "unknown" });
  assert.deepEqual(await deleteForGood(db, owner, "creation", "x"), { ok: false, reason: "unknown" });
  assert.deepEqual(await deleteForGood(db, owner, "creation", id, minute(9)), { ok: true });

  const everything = async () => JSON.stringify([await db.select().from(creations), await db.select().from(creationImages), await db.select().from(revisions), await db.select().from(redirects), await db.select().from(activityLog)]);
  assert.doesNotMatch(await everything(), /nobody|Name Of/i);
  assert.equal(await recordById(db, owner, "creation", id), undefined);
  assert.deepEqual(await listRecordRevisions(db, owner, "creation", id), []);
  const lines = await db.select({ by: activityLog.staffName, action: activityLog.action, summary: activityLog.summary, entity: activityLog.entityId }).from(activityLog).orderBy(asc(activityLog.action), asc(activityLog.summary));
  assert.deepEqual(lines.filter((line) => line.entity === id).map(({ by, action, summary }) => [by, action, summary]), [
    ["Helper", "creation.create", "Started a creation (deleted since)"],
    ["Owner", "creation.delete", "Deleted a creation"],
    ["Helper", "creation.draft", "Saved a draft of a creation (deleted since)"],
    ["Helper", "creation.other", "Changed a creation (deleted since)"],
    ["Helper", "creation.publish", "Published a creation (deleted since)"],
    ["Helper", "creation.status", "Hidden from the website: a creation (deleted since)"],
  ]);

  // The other creation, its history, its old address and its log are as they were, and so is the library.
  assert.deepEqual(lines.filter((line) => line.entity === kept.id).map((line) => line.summary), ['Published the creation "Test entry two"']);
  assert.deepEqual(Object.keys(await loadMovedCreations(db)), ["/creations/test-two"]);
  assert.equal((await listRecordRevisions(db, owner, "creation", kept.id)).length, 2);
  assert.equal(await db.$count(media), 4);
  assert.deepEqual((await listMedia(db, owner, { use: "unused" })).items.map((item) => item.id).sort(), [first, second, earlier].sort());

  // A line of a save that was on its way comes a moment too late, and brings no name back. Nor does the save itself.
  await log(id, "draft", (name) => `Saved a draft of ${name}`);
  assert.deepEqual(await saveRecordDraft(db, helper, "creation", id, saved.version + 1, { ...complete, title: { en: secret } }), { ok: false, reason: "unknown" });
  assert.deepEqual(await publishRecord(db, owner, "creation", id, saved.version), { ok: false, reason: "unknown" });
  assert.doesNotMatch(await everything(), /nobody|Name Of/i);
  assert.deepEqual(await deleteForGood(db, owner, "creation", id), { ok: false, reason: "unknown" });
});

test("when a part of the deletion fails, nothing is deleted", async () => {
  const { db, owner } = await studio();
  const { id } = await publish(db, owner, { pictures: [await add(db, owner)] });
  await logConsentRecord(db, owner, "creation", id, "creation.publish", `Published ${logName("creation", "Test entry one")}`);
  const nobody: Staff = { ...owner, id: randomUUID() };
  await assert.rejects(deleteForGood(db, nobody, "creation", id), "the line that says who deleted it cannot be written");
  assert.equal((await loadCreationList(db)).length, 1);
  assert.equal((await listRecordRevisions(db, owner, "creation", id)).length, 1);
  assert.deepEqual((await db.select().from(activityLog)).map((line) => line.summary), ['Published the creation "Test entry one"']);
});

test("a publish that is overtaken by the deletion brings nothing back", async () => {
  const { db, owner } = await studio();
  const { id } = await createCreation(db, owner, { title: "Test entry one" });
  const saved = await saveRecordDraft(db, owner, "creation", id, 1, { ...complete, pictures: [await add(db, owner)] });
  assert.ok(saved.ok);
  atTheLastMoment(() => deleteForGood(db, owner, "creation", id));
  assert.deepEqual(await publishRecord(db, owner, "creation", id, saved.version), { ok: false, reason: "unknown" });
  assert.deepEqual([await db.$count(creations), await db.$count(revisions), await db.$count(creationImages)], [0, 0, 0]);
});
