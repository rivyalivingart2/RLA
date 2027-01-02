import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { mock, test } from "node:test";
import { neonConfig } from "@neondatabase/serverless";
import { and, asc, eq, inArray } from "drizzle-orm";
import { neonExecutor } from "../../src/db/neon-executor";
import { activityLog, blogPosts, faqs, media, pages, redirects, revisions, staff as staffTable } from "../../src/db/schema";
import { seedContentIfMissing } from "../../src/db/seed";
import {
  changedFaqParts,
  changedPageParts,
  changedPostParts,
  faqDocSchema,
  faqProblems,
  pageDocSchema,
  pageProblems,
  postDocSchema,
  postProblems,
  websitePath,
  type FaqDoc,
  type PageDoc,
  type PostDoc,
} from "../../src/features/content/docs";
import { hasText, loadFaqs, loadMovedPosts, loadPages, loadPost, loadPostList } from "../../src/features/content/load";
import {
  createFaq,
  createPost,
  countRecords,
  deleteFaq,
  discardRecordDraft,
  getStudioRecord,
  listDeletedFaqs,
  listPolicies,
  listRecordRevisions,
  listRecords,
  listTopics,
  publishRecord,
  recordById,
  restoreRecord,
  saveRecordDraft,
  setRecordStatus,
  type ListedKind,
  type RecordDocs,
} from "../../src/features/content/records";
import { emptyDoc } from "../../src/features/content/rich-doc";
import { editorServer } from "../../src/components/studio/editor/draft-doc";
import type { RichDoc, RichNode } from "../../src/features/content/types";
import { loadHomeSections } from "../../src/features/home/load";
import { deleteMedia, getMedia, updateMedia } from "../../src/features/media/studio";
import type { Staff } from "../../src/features/staff/store";
import { createNeonTestDatabase, url } from "../helpers/neon-database";

type Database = Awaited<ReturnType<typeof createNeonTestDatabase>>["db"];

const seed = (name: string) => JSON.parse(readFileSync(`db/seed/content/${name}.json`, "utf8"));

/** A fresh database with an owner, a second owner and one staff account. With `withSeed`, also the 120 questions, 120 articles and 7 pages the site starts with. */
async function studio({ withSeed = false } = {}) {
  const { db, emulator } = await createNeonTestDatabase();
  if (withSeed) await seedContentIfMissing(neonExecutor(url), { faqs: seed("faqs"), journal: seed("journal"), pages: seed("pages"), settings: seed("settings") });
  const person = (name: string, role: "owner" | "staff") => ({ login: `${name}@example.com`.toLowerCase(), name, passwordHash: "x", role });
  const rows = await db
    .insert(staffTable)
    .values([person("Owner", "owner"), person("Partner", "owner"), person("Helper", "staff")])
    .returning({ id: staffTable.id, login: staffTable.login, name: staffTable.name, role: staffTable.role });
  const [owner, partner, helper] = rows as [Staff, Staff, Staff];
  return { db, emulator, owner, partner, helper };
}

const minute = (count: number) => new Date(Date.UTC(2027, 0, 5, 10, count));
const says = (text: string): RichNode => ({ type: "paragraph", content: [{ type: "text", text }] });
const text = (...nodes: RichNode[]): RichDoc => ({ type: "doc", content: nodes });
const shows = (mediaId: string): RichNode => ({ type: "picture", attrs: { mediaId, caption: "" } });

/** A picture in the library, as an upload leaves it. */
async function addPicture(db: Database, by: Staff, alt = "A poured tray") {
  const id = randomUUID();
  await neonExecutor(url).query(`INSERT INTO "stored_files" ("key", "content_type", "bytes", "data") VALUES ('media/${id}/640.webp', 'image/webp', 3, '\\x010203')`);
  await db.insert(media).values({ id, storageKey: `media/${id}/640.webp`, variants: [{ width: 640, storageKey: `media/${id}/640.webp` }], alt: { en: alt }, contentType: "image/webp", width: 640, height: 480, visualization: true, createdBy: by.id });
  return id;
}

async function open<K extends ListedKind>(db: Database, staff: Staff, kind: K, slug: string) {
  const record = await getStudioRecord(db, staff, kind, slug);
  assert.ok(record, `${kind} ${slug} can be opened`);
  return record;
}

/** The ids of every record of a kind, as the owner who ticks the whole list sends them. */
const every = async (db: Database, staff: Staff, kind: ListedKind) => (await listRecords(db, staff, kind)).map((row) => row.id);

/** Saves a document as a draft and publishes it, the way the owner does in the editor. */
async function publish<K extends ListedKind>(db: Database, owner: Staff, kind: K, slug: string, change: Partial<RecordDocs[K]>, now = new Date()) {
  const record = await open(db, owner, kind, slug);
  const saved = await saveRecordDraft(db, owner, kind, record.id, record.version, { ...(record.draft?.doc ?? record.published), ...change }, now);
  assert.ok(saved.ok);
  const result = await publishRecord(db, owner, kind, record.id, saved.version, now);
  assert.ok(result.ok, JSON.stringify(result));
  const after = await recordById(db, owner, kind, record.id);
  assert.ok(after);
  return after;
}

/** Runs `meanwhile` at the moment a publish begins to write, after it has checked everything. */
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

/** Counts the requests to the database while `work` runs. */
async function requests(work: () => Promise<unknown>): Promise<number> {
  const send = neonConfig.fetchFunction;
  let total = 0;
  neonConfig.fetchFunction = (address: unknown, init?: { body?: unknown }) => {
    total += 1;
    return send(address, init);
  };
  await work();
  neonConfig.fetchFunction = send;
  return total;
}

const post: PostDoc = { slug: "a-tray", title: { en: "A tray" }, excerpt: { en: "How it is made" }, topics: ["Care"], coverId: null, body: { en: text(says("Words.")) } };
const question: FaqDoc = { slug: "is-it-safe", question: { en: "Is it safe?" }, answer: { en: "Yes, once it has cured." }, topic: "Care", source: "The resin maker's guide", policySlug: null, sortOrder: 1 };
const page: PageDoc = { title: { en: "Our story" }, body: { en: text(says("Words.")) }, effectiveOn: null };

/* -------------------------------------------------------------------------- */
/* The documents                                                               */
/* -------------------------------------------------------------------------- */

test("a draft is tidied when it is saved and kept within the limits", () => {
  const parsed = postDocSchema.parse({ ...post, title: { en: "  A tray \u0000 ", hi: "", gu: " ટ્રે " }, topics: ["Care", " ", "Care", "Light "], body: { en: emptyDoc, hi: text({ type: "paragraph" }), gu: null }, extra: 1 });
  assert.deepEqual(parsed, { ...post, title: { en: "A tray", gu: "ટ્રે" }, topics: ["Care", "Light"], body: { en: emptyDoc } }, "a language with nothing in it is left out, and the same topic counts once");

  const refusal = (schema: { safeParse: (value: unknown) => { success: boolean; error?: { issues: { message: string }[] } } }, value: unknown) => schema.safeParse(value).error?.issues[0].message;
  assert.equal(refusal(postDocSchema, { ...post, title: { en: "x".repeat(121) } }), "The title may be up to 120 characters.");
  assert.equal(refusal(postDocSchema, { ...post, excerpt: { en: "x", hi: "x".repeat(301) } }), "The short description may be up to 300 characters.");
  assert.equal(refusal(postDocSchema, { ...post, topics: ["a", "b", "c", "d", "e", "f"] }), "An article may have up to 5 topics.");
  assert.equal(refusal(pageDocSchema, { ...page, effectiveOn: "2027-02-30" }), "Choose the date from the calendar.");
  assert.equal(refusal(faqDocSchema, { ...question, sortOrder: -1 }), "The order cannot be below 0.");
  assert.equal(refusal(faqDocSchema, { ...question, policySlug: "../x" }), "Choose the policy from the list.");
  assert.ok(!postDocSchema.safeParse({ ...post, body: { en: { type: "doc", content: [{ type: "iframe" }] } } }).success, "what the website cannot show is refused, not stored");
});

test("what stops publishing is said in plain English", () => {
  assert.deepEqual(postProblems(post), []);
  assert.deepEqual(postProblems({ slug: "A Tray", title: { en: "" }, excerpt: { en: "" }, topics: [], coverId: null, body: { en: emptyDoc } }), [
    "Write the English title, at least 2 characters.",
    "Write the short description in English.",
    "The address may use only small letters, numbers and hyphens, such as caring-for-resin.",
    "Choose at least one topic.",
    "Write the text in English.",
  ]);
  assert.deepEqual(postProblems({ ...post, slug: "new" }), ['The address may not be "new": Studio uses that address itself. Choose a different address.']);
  const headings = (total: number) => text(...Array.from({ length: total }, (_, index): RichNode => ({ type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: `Part ${index}` }] })));
  assert.deepEqual(pageProblems({ ...page, body: { en: headings(20) } }), []);
  assert.match(pageProblems({ ...page, body: { en: headings(20), hi: headings(21) } })[0], /^The Hindi text has 21 large headings\./);

  const before = { published: question, everPublished: false };
  assert.deepEqual(faqProblems(question, before), []);
  assert.deepEqual(faqProblems({ ...question, source: "", policySlug: "returns" }, before), [], "a policy will do instead");
  assert.deepEqual(faqProblems({ ...question, source: "" }, before), ["Write where the answer comes from, or choose the policy it rests on."]);
  assert.deepEqual(faqProblems({ ...question, source: "" }, { ...before, published: { ...question, source: "" } }), [], "one of the questions that came without a source may be published as it is");
  assert.deepEqual(faqProblems({ ...question, slug: "another" }, before), []);
  assert.deepEqual(faqProblems({ ...question, slug: "another" }, { ...before, everPublished: true }), ["The address of a question that was published cannot change."]);
});

test("the history names the parts that changed", () => {
  assert.deepEqual(changedPostParts(post, { ...post }), []);
  assert.deepEqual(changedPostParts(post, { ...post, title: { en: "B", hi: "ब" }, topics: ["Light"], coverId: randomUUID(), slug: "b", body: { en: text(says("Other.")), gu: text(says("શબ્દો")) } }), [
    "Title", "Topics", "Cover picture", "Address", "Text", "Text in Gujarati", "Translations",
  ]);
  // The database keeps the parts of a text in another order than the browser sends them.
  assert.deepEqual(changedPageParts(page, { ...page, body: { en: { content: [{ content: [{ text: "Words.", type: "text" }], type: "paragraph" }], type: "doc" } } }), []);
  assert.deepEqual(changedPageParts(page, { ...page, effectiveOn: "2027-01-01" }), ["Date it applies from"]);
  assert.deepEqual(changedFaqParts(question, { ...question, answer: { en: "No." }, policySlug: "returns", sortOrder: 2 }), ["Answer", "Linked policy", "Order in lists"]);
  assert.deepEqual([websitePath("page", "about", "info"), websitePath("page", "privacy", "policy"), websitePath("post", "a"), websitePath("faq", "b")], ["/about", "/policies/privacy", "/journal/a", "/faq/b"]);
});

/* -------------------------------------------------------------------------- */
/* One engine for every kind                                                   */
/* -------------------------------------------------------------------------- */

test("everything that came with the site can be opened, and published as it is", async () => {
  const { db, owner, helper } = await studio({ withSeed: true });
  for (const kind of ["page", "post", "faq"] as const) {
    const rows = await listRecords(db, helper, kind);
    assert.equal(rows.length, kind === "page" ? 7 : 120);
    assert.ok(rows.every((row) => row.status === "draft" && !row.hasDraft && row.publishedAt === null && row.title));
  }
  assert.equal(await countRecords(db, helper, "page"), 7);
  assert.equal((await listTopics(db, helper, "post")).length, 12);
  assert.deepEqual((await listPolicies(db, helper)).map((policy) => policy.slug), ["delivery", "privacy", "returns", "terms"]);

  // 120 at once, over HTTP, in a handful of requests.
  const everyFaq = await every(db, owner, "faq");
  let result: unknown;
  const sent = await requests(async () => (result = await setRecordStatus(db, owner, "faq", everyFaq, "published", { now: minute(1) })));
  assert.ok(sent <= 4, `${sent} requests`);
  assert.ok(result && typeof result === "object" && "changed" in result && Array.isArray(result.changed) && result.changed.length === 120);
  assert.ok((await loadFaqs(db)).every((faq) => faq.status === "published"));
  const posts = await setRecordStatus(db, owner, "post", await every(db, owner, "post"), "published", { now: minute(1) });
  assert.ok(posts !== "forbidden" && posts.changed.length === 120 && posts.refused.length === 0);
  const information = await setRecordStatus(db, owner, "page", await every(db, owner, "page"), "published", { now: new Date("2027-01-14T20:00:00Z") });
  assert.ok(information !== "forbidden" && information.changed.length === 7);
  // A policy without a date applies from the day it is published, which in India is the 15th by then.
  assert.deepEqual((await loadPages(db)).map((item) => [item.slug, item.effectiveOn]), [
    ["about", undefined], ["delivery", "2027-01-15"], ["materials-care", undefined], ["privacy", "2027-01-15"], ["process", undefined], ["returns", "2027-01-15"], ["terms", "2027-01-15"],
  ]);
  assert.deepEqual(await setRecordStatus(db, owner, "faq", everyFaq, "published"), { changed: [], refused: [] }, "what is published already is left alone");
});

test("a draft waits for the owner, for a page, an article and a question alike", async () => {
  const { db, owner, helper } = await studio({ withSeed: true });
  const cases = [
    { kind: "page", slug: "privacy", change: { title: { en: "Privacy, rewritten" } }, onSite: async () => (await loadPages(db)).find((item) => item.slug === "privacy")?.title.en },
    { kind: "post", slug: (await listRecords(db, owner, "post"))[0].slug, change: { title: { en: "An article, rewritten" } }, onSite: async (slug: string) => (await loadPost(db, slug))?.title.en },
    { kind: "faq", slug: (await listRecords(db, owner, "faq"))[0].slug, change: { question: { en: "A question, rewritten?" } }, onSite: async (slug: string) => (await loadFaqs(db)).find((item) => item.slug === slug)?.question.en },
  ] as const;
  for (const { kind, slug, change, onSite } of cases) {
    const words = Object.values(change)[0].en;
    const { id } = await open(db, owner, kind, slug);
    assert.ok((await setRecordStatus(db, owner, kind, [id], "published", { now: minute(0) })) !== "forbidden");
    const record = await open(db, helper, kind, slug);
    const before = await onSite(slug);

    // Staff may write, and it stays a draft also when the record is public already.
    const doc = { ...record.published, ...change } as RecordDocs[typeof kind];
    const saved = await saveRecordDraft(db, helper, kind, record.id, record.version, doc, minute(1));
    assert.deepEqual(saved, { ok: true, version: record.version + 1 });
    assert.equal(await onSite(slug), before, "visitors still see what was published");
    const waiting = await open(db, owner, kind, slug);
    assert.deepEqual([waiting.status, waiting.draft?.savedBy.name, waiting.draft?.savedAt], ["published", "Helper", minute(1).toISOString()]);
    assert.deepEqual(waiting.published, record.published);
    const row = (await listRecords(db, owner, kind)).find((item) => item.slug === slug);
    assert.deepEqual([row?.hasDraft, row?.draftBy, row?.title], [true, "Helper", before], "the list names what is published");

    // Only the owner publishes, hides and returns to draft.
    assert.deepEqual(await publishRecord(db, helper, kind, record.id, waiting.version), { ok: false, reason: "forbidden" });
    assert.equal(await setRecordStatus(db, helper, kind, [id], "hidden"), "forbidden");

    // The second of two editors is told who was first and when, and nothing is overwritten.
    const conflict = { ok: false, reason: "conflict", version: waiting.version, by: "Helper", at: minute(1).toISOString() };
    assert.deepEqual(await saveRecordDraft(db, owner, kind, record.id, record.version, doc, minute(2)), conflict);
    assert.deepEqual(await discardRecordDraft(db, owner, kind, record.id, record.version), conflict);
    assert.deepEqual(await publishRecord(db, owner, kind, record.id, record.version), conflict);

    const published = await publishRecord(db, owner, kind, record.id, waiting.version, minute(3));
    assert.deepEqual(published, { ok: true, version: waiting.version + 1, changed: [kind === "faq" ? "Question" : "Title"] });
    assert.equal(await onSite(slug), words);
    const after = await open(db, owner, kind, slug);
    assert.deepEqual([after.draft, after.publishedAt, after.updatedAt], [undefined, minute(0), minute(3)], "the first day of publishing stays");
    assert.deepEqual(await publishRecord(db, owner, kind, record.id, after.version), { ok: true, version: after.version, changed: [] }, "there is nothing new to publish");
    assert.deepEqual(await publishRecord(db, owner, kind, record.id, waiting.version), { ok: false, reason: "conflict", version: after.version, by: "Owner", at: minute(3).toISOString() });

    // The history has the text from before Studio kept any, and brings it back as a draft.
    const history = await listRecordRevisions(db, helper, kind, record.id);
    assert.deepEqual(history.map((line) => [line.staffName, line.changed]), [["Owner", [kind === "faq" ? "Question" : "Title"]], ["", ["Original"]]]);
    const restored = await restoreRecord(db, helper, kind, record.id, history[1].id, after.version);
    assert.deepEqual(restored, { ok: true, version: after.version + 1, leftOut: 0 });
    assert.equal(await onSite(slug), words, "nothing is published by that");
    assert.deepEqual((await open(db, owner, kind, slug)).draft?.doc, record.published);
    assert.ok((await discardRecordDraft(db, helper, kind, record.id, after.version + 1)).ok);
    assert.equal((await open(db, owner, kind, slug)).draft, undefined);

    assert.deepEqual(await saveRecordDraft(db, owner, kind, randomUUID(), 1, doc), { ok: false, reason: "unknown" });
    assert.deepEqual(await publishRecord(db, owner, kind, "no-such-id", 1), { ok: false, reason: "unknown" });
    assert.deepEqual(await restoreRecord(db, owner, kind, record.id, randomUUID(), 1), { ok: false, reason: "unknown" });
  }
});

test("two owners publish at the same moment: one of them is told, and nothing is written twice", async () => {
  const { db, owner, partner } = await studio();
  const { id, slug } = await createPost(db, owner, { title: "A tray" });
  const saved = await saveRecordDraft(db, owner, "post", id, 1, { ...post, slug }, minute(1));
  assert.ok(saved.ok);
  const results = await Promise.all([publishRecord(db, owner, "post", id, saved.version, minute(2)), publishRecord(db, partner, "post", id, saved.version, minute(2))]);
  const [done, told] = results[0].ok ? results : [results[1], results[0]];
  assert.ok(done.ok);
  assert.deepEqual([told.ok, "reason" in told && told.reason, "version" in told && told.version], [false, "conflict", saved.version + 1]);
  assert.equal((await listRecordRevisions(db, owner, "post", id)).length, 1);
  assert.equal((await open(db, owner, "post", slug)).version, saved.version + 1);
});

test("a save in the moment of publishing stops it, and the newer draft stays", async () => {
  const { db, owner, helper } = await studio({ withSeed: true });
  const about = await open(db, owner, "page", "about");
  const mine = await saveRecordDraft(db, owner, "page", about.id, about.version, { ...about.published, title: { en: "The owner's title" } }, minute(1));
  assert.ok(mine.ok);
  atTheLastMoment(() => saveRecordDraft(db, helper, "page", about.id, mine.version, { ...about.published, title: { en: "The helper was first" } }, minute(2)));
  assert.deepEqual(await publishRecord(db, owner, "page", about.id, mine.version, minute(3)), { ok: false, reason: "conflict", version: mine.version + 1, by: "Helper", at: minute(2).toISOString() });
  const after = await open(db, owner, "page", "about");
  assert.deepEqual([after.status, after.draft?.doc.title.en, after.published.title.en], ["draft", "The helper was first", about.published.title.en]);
  assert.deepEqual(await listRecordRevisions(db, owner, "page", about.id), [], "no line of a publish that did not happen");
});

/* -------------------------------------------------------------------------- */
/* Articles                                                                    */
/* -------------------------------------------------------------------------- */

test("a new article starts empty, is no one's business until it is published, and gets an address of its own", async () => {
  const { db, owner, helper } = await studio();
  const first = await createPost(db, helper, { title: "Caring for resin" });
  const second = await createPost(db, helper, { title: "Caring for resin!" });
  const hindi = await createPost(db, helper, { title: "रेज़िन की देखभाल" });
  assert.deepEqual([first.slug, second.slug, hindi.slug], ["caring-for-resin", "caring-for-resin-2", "article"]);
  assert.equal((await createPost(db, helper, { title: "New" })).slug, "new-2");
  const both = await Promise.all([createPost(db, helper, { title: "Twice" }), createPost(db, owner, { title: "Twice" })]);
  assert.deepEqual(both.map((created) => created.slug).sort(), ["twice", "twice-2"], "two people with one title at once");

  assert.deepEqual(await loadPostList(db), [], "there is nothing to read yet, so the lists leave it out");
  const started = await loadPost(db, "caring-for-resin");
  assert.ok(started?.status === "draft" && !hasText(started));
  const record = await open(db, owner, "post", "caring-for-resin");
  const empty = await publishRecord(db, owner, "post", record.id, record.version);
  assert.ok(!empty.ok && empty.reason === "invalid" && empty.problems.includes("Write the text in English."));

  const cover = await addPicture(db, helper);
  const doc: PostDoc = { ...post, slug: "caring-for-resin", title: { en: "Looking after resin" }, topics: ["Care", "Light"], coverId: cover, body: { en: text(says("Keep it out of the sun."), shows(cover)), hi: text(says("धूप से दूर रखें।")) } };
  const saved = await saveRecordDraft(db, helper, "post", record.id, record.version, doc);
  assert.ok(saved.ok);
  const row = (await listRecords(db, helper, "post")).find((item) => item.id === record.id);
  assert.deepEqual([row?.title, row?.topics], ["Looking after resin", ["Care", "Light"]], "what was never published is called what its draft calls it");
  const result = await publishRecord(db, owner, "post", record.id, saved.version, minute(5));
  assert.deepEqual(result, { ok: true, version: saved.version + 1, changed: ["First published"] });

  const onSite = await loadPost(db, "caring-for-resin");
  assert.ok(onSite);
  assert.deepEqual([onSite.slug, onSite.status, onSite.publishedAt], ["caring-for-resin", "published", minute(5).toISOString()]);
  assert.deepEqual([onSite.cover?.src, onSite.cover?.visualization, Object.keys(onSite.pictures ?? {})], [`/uploads/${cover}/640.webp`, true, [cover]]);
  assert.deepEqual([onSite.body, onSite.bodyIn], [doc.body.en, { hi: doc.body.hi }]);
  const { slug, title, excerpt, topics, status, publishedAt } = onSite;
  assert.deepEqual(await loadPostList(db), [{ slug, title, excerpt, topics, status, publishedAt, cover: onSite.cover }], "a list has the cover and no text");
});

test("a changed address keeps leading to the article, however often it changes", async () => {
  const { db, owner } = await studio();
  const { id } = await createPost(db, owner, { title: "a" });
  const moved = async () => Object.fromEntries(Object.entries(await loadMovedPosts(db)).map(([from, { to }]) => [from, to]));

  // Before it is published nobody knows the address, so nothing is left behind.
  await publish(db, owner, "post", "a", { ...post, slug: "b" }, minute(1));
  assert.deepEqual(await moved(), {});
  await publish(db, owner, "post", "b", { slug: "c" }, minute(2));
  assert.deepEqual(await moved(), { "/journal/b": "/journal/c" });
  await publish(db, owner, "post", "c", { slug: "d" }, minute(3));
  assert.deepEqual(await moved(), { "/journal/b": "/journal/d", "/journal/c": "/journal/d" }, "never through two steps");
  assert.equal((await getStudioRecord(db, owner, "post", "b"))?.id, id, "an old link into Studio opens it too");

  // Back to an address it had before: that one is its own again, and the others follow.
  await publish(db, owner, "post", "d", { slug: "b" }, minute(4));
  assert.deepEqual(await moved(), { "/journal/c": "/journal/b", "/journal/d": "/journal/b" });
  assert.ok(Object.values(await loadMovedPosts(db)).every((address) => !address.permanent), "a browser keeps a permanent redirect, and would go round in a circle now");

  // Another article may neither take an address in use nor one that leads somewhere.
  const other = await createPost(db, owner, { title: "c" });
  assert.equal(other.slug, "c-2");
  const tried = async (slug: string) => {
    const record = await recordById(db, owner, "post", other.id);
    const saved = await saveRecordDraft(db, owner, "post", other.id, record!.version, { ...post, slug });
    assert.ok(saved.ok);
    return publishRecord(db, owner, "post", other.id, saved.version);
  };
  assert.deepEqual(await tried("b"), { ok: false, reason: "invalid", problems: ['Another article already uses the address "b". Choose a different address.'] });
  assert.deepEqual(await tried("d"), { ok: false, reason: "invalid", problems: ['Another article had the address "d" before, and links to it still lead there. Choose a different address.'] });
  assert.ok((await tried("e")).ok);

  // Taken in the very moment of publishing.
  const last = await open(db, owner, "post", "b");
  const saved = await saveRecordDraft(db, owner, "post", id, last.version, { ...last.published, slug: "f" });
  assert.ok(saved.ok);
  atTheLastMoment(() => db.update(blogPosts).set({ slug: "f" }).where(eq(blogPosts.id, other.id)));
  assert.deepEqual(await publishRecord(db, owner, "post", id, saved.version), { ok: false, reason: "invalid", problems: ['Another article already uses the address "f". Choose a different address.'] });
  assert.deepEqual(await moved(), { "/journal/c": "/journal/b", "/journal/d": "/journal/b" }, "nothing of it was written");
  assert.equal(await db.$count(redirects), 2);
});

test("hiding for a while does not make an article new, and a waiting draft is not published by showing it again", async () => {
  const { db, owner, helper } = await studio();
  for (const [index, title] of ["one", "two"].entries()) {
    await createPost(db, owner, { title });
    await publish(db, owner, "post", title, { ...post, slug: title, title: { en: title } }, minute(index));
  }
  const order = async () => (await loadPostList(db)).filter((item) => item.status === "published").map((item) => item.title.en);
  assert.deepEqual(await order(), ["two", "one"]);
  const one = await open(db, owner, "post", "one");
  assert.ok((await saveRecordDraft(db, helper, "post", one.id, one.version, { ...one.published, title: { en: "one, rewritten" } }, minute(5))).ok);
  assert.deepEqual(await setRecordStatus(db, owner, "post", [one.id], "hidden", { now: minute(6) }), { changed: [{ id: one.id, slug: "one", title: "one" }], refused: [] });
  assert.deepEqual(await order(), ["two"]);
  assert.deepEqual(await setRecordStatus(db, owner, "post", await every(db, owner, "post"), "shown", { now: minute(7) }), { changed: [{ id: one.id, slug: "one", title: "one" }], refused: [] });
  assert.deepEqual(await order(), ["two", "one"], "it is back at its old place, as it was");
  const shown = await open(db, owner, "post", "one");
  assert.deepEqual([shown.draft?.doc.title.en, shown.publishedAt, shown.version], ["one, rewritten", minute(0), one.version + 3]);

  // Returned to draft and published from the list: then the saved draft is what is published.
  assert.ok((await setRecordStatus(db, owner, "post", [one.id], "draft", { now: minute(8) })) !== "forbidden");
  assert.deepEqual(await order(), ["two"]);
  const back = await setRecordStatus(db, owner, "post", [one.id], "published", { now: minute(9) });
  assert.deepEqual(back, { changed: [{ id: one.id, slug: "one", title: "one, rewritten" }], refused: [] });
  assert.deepEqual(await order(), ["two", "one, rewritten"]);
  assert.deepEqual(await setRecordStatus(db, owner, "post", [], "published"), { changed: [], refused: [] });
});

test("publishing many at once publishes what is ready and says what is not, and why", async () => {
  const { db, owner, helper } = await studio();
  const make = async (title: string, change: Partial<PostDoc>, ready = true) => {
    const { id, slug } = await createPost(db, helper, { title });
    if (ready) await db.update(blogPosts).set({ excerpt: { en: "x" }, topics: ["Care"], body: post.body }).where(eq(blogPosts.id, id));
    if (Object.keys(change).length > 0) assert.ok((await saveRecordDraft(db, helper, "post", id, 1, { ...post, slug, title: { en: title }, ...change })).ok);
    return { id, slug, title };
  };
  const plain = await make("Plain", {});
  const drafted = await make("Drafted", { title: { en: "Drafted well" } });
  const empty = await make("Empty", {}, false);
  const unfinished = await make("Unfinished", { topics: [] });
  const result = await setRecordStatus(db, owner, "post", await every(db, owner, "post"), "published");
  assert.deepEqual(result, {
    changed: [plain, { ...drafted, title: "Drafted well" }],
    refused: [
      { ...empty, problems: ["Write the short description in English.", "Choose at least one topic.", "Write the text in English."] },
      { ...unfinished, problems: ["Choose at least one topic."] },
    ],
  });
  assert.deepEqual((await loadPostList(db)).filter((item) => item.status === "published").map((item) => item.title.en).sort(), ["Drafted well", "Plain"]);
});

test("what was saved after the list was opened is not published from it", async () => {
  const { db, owner, helper } = await studio({ withSeed: true });
  const [first, second, third, fourth] = await every(db, owner, "faq");
  const draft = async (id: string, words: string) => {
    const record = await recordById(db, helper, "faq", id);
    assert.ok(record);
    const saved = await saveRecordDraft(db, helper, "faq", record.id, record.version, { ...record.published, question: { en: words } });
    assert.ok(saved.ok);
  };
  await setRecordStatus(db, owner, "faq", [first], "published");
  await draft(third, "Seen by the owner?");
  // The owner opens the list. Then the helper saves drafts of two of its questions.
  const list = await listRecords(db, owner, "faq");
  const seen = new Map(list.map((row) => [row.id, row.version]));
  await draft(first, "Never shown to the owner?");
  await draft(second, "Nor this one?");

  const result = await setRecordStatus(db, owner, "faq", [first, second, third, fourth], "published", { seen });
  assert.ok(result !== "forbidden");
  assert.deepEqual(result.changed.map((row) => row.id).sort(), [third, fourth].sort());
  const why = ["It was changed after you opened this list. Open it and look at it before you publish it."];
  assert.deepEqual(result.refused.map((row) => [row.id, row.problems]), [[first, why], [second, why]]);
  const onSite = (await loadFaqs(db)).filter((faq) => faq.status === "published").map((faq) => faq.question.en);
  assert.ok(onSite.includes("Seen by the owner?") && !onSite.includes("Never shown to the owner?") && !onSite.includes("Nor this one?"));

  // The list read anew shows both drafts, and then they are published.
  const again = new Map((await listRecords(db, owner, "faq")).map((row) => [row.id, row.version]));
  const later = await setRecordStatus(db, owner, "faq", [first, second, third], "published", { seen: again });
  assert.ok(later !== "forbidden" && later.changed.length === 2 && later.refused.length === 0);
});

test("one article that cannot be published does not stop the others, nor the answer", async () => {
  const { db, owner, helper } = await studio();
  const ids: string[] = [];
  for (const title of ["one", "two", "three"]) {
    const { id, slug } = await createPost(db, helper, { title });
    ids.push(id);
    assert.ok((await saveRecordDraft(db, helper, "post", id, 1, { ...post, slug, title: { en: title } })).ok);
  }
  const send = neonConfig.fetchFunction;
  let writes = 0;
  neonConfig.fetchFunction = (address: unknown, init?: { body?: unknown }) => {
    if (String(init?.body).includes("for update") && ++writes === 2) return Promise.reject(new Error("The connection was lost"));
    return send(address, init);
  };
  const log = mock.method(console, "error", () => {});
  const result = await setRecordStatus(db, owner, "post", ids, "published");
  log.mock.restore();
  neonConfig.fetchFunction = send;
  assert.ok(result !== "forbidden");
  assert.deepEqual(result.changed.map((row) => row.slug), ["one", "three"]);
  assert.deepEqual(result.refused, [{ id: ids[1], slug: "two", title: "two", problems: ["It could not be published just now. Please try again."] }]);
  assert.equal((await loadPostList(db)).filter((item) => item.status === "published").length, 2);
});

test("a draft saved while many are published is not published unseen", async () => {
  const { db, owner, helper } = await studio({ withSeed: true });
  const [first, second] = await listRecords(db, owner, "faq");
  const record = await open(db, helper, "faq", first.slug);
  const send = neonConfig.fetchFunction;
  neonConfig.fetchFunction = async (address: unknown, init?: { body?: unknown }) => {
    if (String(init?.body).includes('update \\"faqs\\"')) {
      neonConfig.fetchFunction = send;
      assert.ok((await saveRecordDraft(db, helper, "faq", record.id, record.version, { ...record.published, question: { en: "Written just now?" } })).ok);
    }
    return send(address, init);
  };
  const result = await setRecordStatus(db, owner, "faq", [first.id, second.id], "published");
  assert.ok(result !== "forbidden");
  assert.deepEqual(result.changed.map((item) => item.slug), [second.slug]);
  assert.deepEqual(result.refused.map((item) => [item.slug, item.problems]), [[first.slug, ["Somebody saved it just now. Open it and look at it again."]]]);
  assert.equal((await open(db, owner, "faq", first.slug)).status, "draft");
});

/* -------------------------------------------------------------------------- */
/* Pictures in a text                                                          */
/* -------------------------------------------------------------------------- */

test("a picture counts as used wherever a text shows it, and says whether visitors see it there", async () => {
  const { db, owner, helper } = await studio({ withSeed: true });
  const picture = await addPicture(db, helper);
  const { id, slug } = await createPost(db, helper, { title: "With a picture" });
  const inPost = { type: "post", id, label: "With a picture", href: `/studio/pages/journal/${id}` };
  const uses = async () => (await getMedia(db, helper, picture))?.usedIn;

  // In a draft only: staff may still change what the library says of it, and nobody can delete it.
  const record = await open(db, helper, "post", slug);
  assert.ok((await saveRecordDraft(db, helper, "post", record.id, 1, { ...post, slug, title: { en: "With a picture" }, body: { en: text(says("x"), shows(picture)) } })).ok);
  assert.deepEqual(await uses(), [{ ...inPost, draftOnly: true }]);
  const details = { alt: { en: "A better description" }, caption: null, focalX: 50, focalY: 50 };
  assert.deepEqual(await updateMedia(db, helper, picture, details), { ok: true });
  assert.deepEqual(await deleteMedia(db, owner, picture), { ok: false, reason: "used" });

  await publish(db, owner, "post", slug, { coverId: picture });
  assert.deepEqual(await uses(), [{ ...inPost, draftOnly: false }], "one line for the cover and the text");
  assert.deepEqual(await updateMedia(db, helper, picture, details), { ok: false, reason: "onWebsite" });
  // Hidden or a draft again, it is one press away from the website, so nothing changes for staff.
  for (const status of ["hidden", "draft"] as const) {
    await setRecordStatus(db, owner, "post", [id], status);
    assert.deepEqual(await uses(), [{ ...inPost, draftOnly: false }], status);
    assert.deepEqual(await updateMedia(db, helper, picture, { ...details, caption: { en: "Words the owner never saw" } }), { ok: false, reason: "onWebsite" });
  }
  await setRecordStatus(db, owner, "post", [id], "hidden");
  await setRecordStatus(db, owner, "post", [id], "shown");
  assert.deepEqual((await loadPost(db, slug))?.cover?.caption, null, "and it comes back as it was published");

  // A page: in its draft, in one language, then published.
  const terms = await open(db, helper, "page", "terms");
  const saved = await saveRecordDraft(db, helper, "page", terms.id, terms.version, { ...terms.published, body: { ...terms.published.body, gu: text(says("x"), shows(picture)) } });
  assert.ok(saved.ok);
  const inPage = { type: "page", id: "terms", label: terms.published.title.en, href: "/studio/pages/page/terms" };
  assert.deepEqual((await uses())?.filter((use) => use.type === "page"), [{ ...inPage, draftOnly: true }]);
  assert.ok((await publishRecord(db, owner, "page", terms.id, saved.version)).ok);
  assert.deepEqual((await uses())?.filter((use) => use.type === "page"), [{ ...inPage, draftOnly: false }]);
});

test("a picture that has left the library stops publishing, and an earlier version comes back without it", async () => {
  const { db, owner, helper } = await studio();
  const [cover, inside] = [await addPicture(db, helper, "The cover"), await addPicture(db, helper, "Inside")];
  const { id, slug } = await createPost(db, owner, { title: "Pictures" });
  const first = await publish(db, owner, "post", slug, { ...post, slug, coverId: cover, body: { en: text(says("One."), shows(inside), says("Two.")) } });
  await publish(db, owner, "post", slug, { coverId: null, body: { en: text(says("Without any.")) } });
  for (const gone of [cover, inside]) assert.deepEqual((await getMedia(db, helper, gone))?.earlierIn, [{ type: "post", id, label: first.published.title.en }], "the question before deleting names the article");
  assert.deepEqual(await deleteMedia(db, owner, cover), { ok: true, alt: "The cover" });
  assert.deepEqual(await deleteMedia(db, owner, inside), { ok: true, alt: "Inside" });

  const now = await open(db, owner, "post", slug);
  const old = (await listRecordRevisions(db, owner, "post", id)).at(-1)!;
  const restored = await restoreRecord(db, owner, "post", id, old.id, now.version);
  assert.deepEqual(restored, { ok: true, version: now.version + 1, leftOut: 2 });
  const draft = (await open(db, owner, "post", slug)).draft?.doc;
  assert.deepEqual([draft?.coverId, draft?.body], [null, { en: text(says("One."), says("Two.")) }]);

  // A draft can still name them: written in a window that was open since before they were deleted.
  const late = await saveRecordDraft(db, helper, "post", id, now.version + 1, first.published);
  assert.ok(late.ok);
  const problems = ["The cover picture is no longer in the library. Choose another one, or take it out.", "Picture 1 of the English text is no longer in the library. Choose another one, or take it out."];
  assert.deepEqual(await publishRecord(db, owner, "post", id, late.version), { ok: false, reason: "invalid", problems });
  assert.deepEqual((await open(db, owner, "post", slug)).pictures, {});
  assert.equal((await loadPost(db, slug))?.cover, undefined, "visitors still get the article as it was published");

  // And one that goes in the very moment of publishing, from the text or from the cover.
  let version = late.version;
  for (const where of [(last: string) => ({ coverId: null, body: { en: text(shows(last)) } }), (last: string) => ({ coverId: last, body: { en: text(says("x")) } })]) {
    const last = await addPicture(db, helper, "The last");
    const saved = await saveRecordDraft(db, owner, "post", id, version, { ...first.published, ...where(last) });
    assert.ok(saved.ok);
    version = saved.version;
    atTheLastMoment(() => db.delete(media).where(eq(media.id, last)));
    assert.deepEqual(await publishRecord(db, owner, "post", id, version), { ok: false, reason: "invalid", problems: ["A picture in it was deleted from the library just now. Publish again to see which one."] });
  }
});

/* -------------------------------------------------------------------------- */
/* Policies and questions                                                      */
/* -------------------------------------------------------------------------- */

test("a policy takes the day it is first published, unless it has a date", async () => {
  const { db, owner } = await studio({ withSeed: true });
  const privacy = await open(db, owner, "page", "privacy");
  assert.deepEqual([privacy.pageKind, privacy.published.effectiveOn], ["policy", null]);
  assert.ok((await publishRecord(db, owner, "page", privacy.id, privacy.version, new Date("2027-01-14T20:00:00Z"))).ok);
  assert.equal((await open(db, owner, "page", "privacy")).published.effectiveOn, "2027-01-15", "the day in India");
  const later = await publish(db, owner, "page", "privacy", { effectiveOn: "2027-02-01" });
  assert.equal(later.published.effectiveOn, "2027-02-01");
  await setRecordStatus(db, owner, "page", [privacy.id], "hidden");
  await setRecordStatus(db, owner, "page", [privacy.id], "published");
  assert.equal((await loadPages(db)).find((item) => item.slug === "privacy")?.effectiveOn, "2027-02-01", "it keeps its date");
  // An information page has no such date, whatever is sent.
  const about = await publish(db, owner, "page", "about", { effectiveOn: "2027-02-01" });
  assert.equal(about.published.effectiveOn, null);
  assert.equal((await loadPages(db)).find((item) => item.slug === "about")?.effectiveOn, undefined);
});

test("a question made in Studio says where its answer comes from, and keeps its address once it is published", async () => {
  const { db, owner, helper } = await studio({ withSeed: true });
  assert.deepEqual(await createFaq(db, helper, { question: "Is it heavy?" }), { ok: false, reason: "source" });
  assert.deepEqual(await createFaq(db, helper, { question: "Is it heavy?", policySlug: "no-such-policy" }), { ok: false, reason: "policy" });
  assert.deepEqual(await createFaq(db, helper, { question: "Is it heavy?", policySlug: "about" }), { ok: false, reason: "policy" }, "an information page is no policy");
  const made = await createFaq(db, helper, { question: "Is it heavy?", policySlug: "delivery", topic: "Care" });
  assert.ok(made.ok);
  assert.equal(made.slug, "is-it-heavy");
  const record = await open(db, helper, "faq", "is-it-heavy");
  assert.deepEqual([record.status, record.published.sortOrder, record.published.policySlug], ["draft", 120, "delivery"], "a draft at the end of the list");

  const draft = { ...record.published, slug: "how-heavy-is-it", answer: { en: "A table weighs about 60 kg." } };
  const saved = await saveRecordDraft(db, helper, "faq", record.id, record.version, { ...draft, policySlug: null });
  assert.ok(saved.ok);
  assert.deepEqual(await publishRecord(db, owner, "faq", record.id, saved.version), { ok: false, reason: "invalid", problems: ["Write where the answer comes from, or choose the policy it rests on."] });
  const taken = (await listRecords(db, owner, "faq"))[0].slug;
  const again = await saveRecordDraft(db, helper, "faq", record.id, saved.version, { ...draft, slug: taken, policySlug: "gone" });
  assert.ok(again.ok);
  assert.deepEqual(await publishRecord(db, owner, "faq", record.id, again.version), {
    ok: false,
    reason: "invalid",
    problems: [`Another question already uses the address "${taken}". Choose a different address.`, "Choose the policy again: the one that is linked does not exist."],
  });
  const published = await publish(db, owner, "faq", "is-it-heavy", draft);
  assert.deepEqual([published.slug, (await loadFaqs(db)).at(-1)?.slug], ["how-heavy-is-it", "how-heavy-is-it"]);
  const moved = await saveRecordDraft(db, owner, "faq", record.id, published.version, { ...published.published, slug: "yet-another" });
  assert.ok(moved.ok);
  assert.deepEqual(await publishRecord(db, owner, "faq", record.id, moved.version), { ok: false, reason: "invalid", problems: ["The address of a question that was published cannot change."] });
});

test("the owner deletes a question; its last text and who deleted it are kept", async () => {
  const { db, owner, helper } = await studio({ withSeed: true });
  const { slug, id } = (await listRecords(db, owner, "faq"))[0];
  const record = await open(db, owner, "faq", slug);
  assert.deepEqual(await deleteFaq(db, helper, id), { ok: false, reason: "forbidden" });
  assert.deepEqual(await deleteFaq(db, owner, randomUUID()), { ok: false, reason: "unknown" });
  assert.deepEqual(await deleteFaq(db, owner, "x"), { ok: false, reason: "unknown" });

  // The helper saves while the owner deletes: what is kept is the last text there was.
  const words = { ...record.published, answer: { en: "Saved at the last moment." } };
  atTheLastMoment(() => saveRecordDraft(db, helper, "faq", id, record.version, words, minute(1)));
  assert.deepEqual(await deleteFaq(db, owner, id, minute(2)), { ok: true, question: record.published.question.en, slug });
  assert.equal((await loadFaqs(db)).length, 119);
  assert.equal(await getStudioRecord(db, owner, "faq", slug), undefined);
  const kept = await db.select({ snapshot: revisions.snapshot, by: revisions.staffId }).from(revisions).where(and(eq(revisions.entityType, "faq"), eq(revisions.entityId, id)));
  assert.equal(kept.length, 2);
  const texts = kept.map(({ snapshot }) => snapshot as { doc: FaqDoc; changed: string[] });
  assert.deepEqual(texts.find(({ changed }) => changed.length === 1), { doc: record.published, changed: ["Deleted"] });
  assert.deepEqual(texts.find(({ changed }) => changed.length === 2), { doc: words, changed: ["Deleted", "Draft that was not published"] });
  // The owner can read both again, on the page of the questions.
  assert.deepEqual(await listDeletedFaqs(db, helper), []);
  assert.deepEqual(await listDeletedFaqs(db, owner), [{ id, deletedAt: minute(2), deletedBy: "Owner", doc: record.published, draft: words }]);
  const other = (await listRecords(db, owner, "faq"))[0];
  assert.ok((await deleteFaq(db, owner, other.id, minute(3))).ok);
  assert.deepEqual((await listDeletedFaqs(db, owner)).map((question) => [question.id, question.draft]), [[other.id, undefined], [id, words]], "the last one deleted comes first");
  const [line] = await db.select().from(activityLog).where(eq(activityLog.action, "faq.delete"));
  assert.deepEqual([line.staffName, line.entityId, line.summary.includes(record.published.question.en)], ["Owner", id, true]);
});

test("a question stays when the line that says who deleted it cannot be written", async () => {
  const { db, owner } = await studio({ withSeed: true });
  const { slug, id } = (await listRecords(db, owner, "faq"))[0];
  await neonExecutor(url).query(`ALTER TABLE "activity_log" ADD CONSTRAINT "closed" CHECK ("action" <> 'faq.delete') NOT VALID`);
  await assert.rejects(deleteFaq(db, owner, id));
  assert.ok(await getStudioRecord(db, owner, "faq", slug));
  assert.equal(await db.$count(revisions), 0);
});

test("a draft that cannot be read any more is never published, and can be thrown away", async () => {
  const { db, owner, helper } = await studio({ withSeed: true });
  const { slug, id } = (await listRecords(db, owner, "post"))[0];
  await db.update(blogPosts).set({ draft: { doc: { title: "Just a title" }, savedBy: { id: helper.id, name: "Helper" }, savedAt: minute(1).toISOString() } }).where(eq(blogPosts.id, id));
  const record = await open(db, owner, "post", slug);
  assert.deepEqual([record.draft, record.unreadableDraft, editorServer(record).unreadableDraft], [undefined, true, true], "the editor is told, so it can say so and offer to discard it");
  const refused = await publishRecord(db, owner, "post", id, record.version);
  assert.ok(!refused.ok && refused.reason === "invalid" && /cannot be read/.test(refused.problems[0]));
  const many = await setRecordStatus(db, owner, "post", [id], "published");
  assert.ok(many !== "forbidden" && many.changed.length === 0 && /cannot be read/.test(many.refused[0].problems[0]));
  assert.ok((await discardRecordDraft(db, owner, "post", id, record.version)).ok);
  assert.equal((await open(db, owner, "post", slug)).unreadableDraft, undefined);
  assert.ok((await publishRecord(db, owner, "post", id, record.version + 1)).ok);
});

test("a text spoilt by hand in the database stops neither the journal, nor the pages, nor its own editor", async () => {
  const { db, owner } = await studio({ withSeed: true });
  const [first, second] = (await loadPostList(db)).map((item) => item.slug);
  const spoil = (table: "blog_posts" | "pages", slug: string, body: unknown) => neonExecutor(url).query(`UPDATE "${table}" SET "body" = '${JSON.stringify(body)}'::jsonb WHERE "slug" = '${slug}'`);
  await spoil("blog_posts", first, { en: { type: "doc" } });
  await spoil("blog_posts", second, { en: { type: "doc", content: [{ type: "picture" }, { type: "bulletList", content: [{ type: "listItem" }] }, says("Still here.")] }, hi: { type: "doc" } });
  await spoil("pages", "about", { en: { type: "doc", content: [{ type: "heading" }, says("Still here.")] } });
  await spoil("pages", "process", null);

  const list = (await loadPostList(db)).map((item) => item.slug);
  assert.deepEqual([list.length, list.includes(first), list.includes(second)], [119, false, true], "one with nothing to read is left out");
  const [empty, rest] = [await loadPost(db, first), await loadPost(db, second)];
  assert.ok(empty && !hasText(empty) && rest && hasText(rest));
  assert.deepEqual([rest.body, rest.bodyIn], [text(says("Still here.")), undefined]);
  assert.equal((await loadPages(db)).length, 7);
  for (const slug of [first, second]) assert.ok((await open(db, owner, "post", slug)).published.body.en, "it can be opened to put it right");
  await publish(db, owner, "post", first, { body: { en: text(says("Put right.")) } });
  await publish(db, owner, "page", "about", { body: { en: text(says("Put right.")) } });
});

test("the website reads no draft from the database", async () => {
  const { db, owner } = await studio({ withSeed: true });
  const marker = "only-in-the-draft";
  for (const [kind, slug] of [["page", "about"], ["post", (await loadPostList(db))[0].slug], ["faq", (await loadFaqs(db))[0].slug]] as const) {
    const record = await open(db, owner, kind, slug);
    const words = kind === "faq" ? { answer: { en: marker } } : { body: { en: text(says(marker)) } };
    assert.ok((await saveRecordDraft(db, owner, kind, record.id, record.version, { ...record.published, ...words } as RecordDocs[typeof kind])).ok);
  }
  const hero = await recordById(db, owner, "home", "hero");
  assert.ok(hero && (await saveRecordDraft(db, owner, "home", "hero", hero.version, { ...hero.published, texts: { ...hero.published.texts, body: { en: marker } } })).ok);

  const send = neonConfig.fetchFunction;
  const answers: string[] = [];
  neonConfig.fetchFunction = async (address: unknown, init?: { body?: unknown }) => {
    const answer: Response = await send(address, init);
    answers.push(await answer.clone().text());
    return answer;
  };
  const posts = await loadPostList(db);
  const listSize = answers.join("").length;
  await Promise.all([loadPages(db), loadFaqs(db), loadHomeSections(db, "en"), loadPost(db, posts[0].slug)]);
  neonConfig.fetchFunction = send;
  assert.ok(answers.length >= 5);
  assert.ok(!answers.join("").includes(marker));
  assert.ok(listSize < 120_000, `the list of 120 articles is ${listSize} characters without their texts`);
});

test("nothing else is touched by any of this", async () => {
  const { db, owner } = await studio({ withSeed: true });
  const others = async (slug: string) => JSON.stringify([await db.select().from(pages).orderBy(asc(pages.slug)), (await db.select().from(blogPosts).orderBy(asc(blogPosts.slug))).filter((row) => row.slug !== slug), await db.select().from(faqs).orderBy(asc(faqs.slug))]);
  const { slug } = (await listRecords(db, owner, "post"))[4];
  const before = await others(slug);
  await publish(db, owner, "post", slug, { title: { en: "Only this one" } });
  assert.equal(await others(slug), before);
  assert.equal(await db.$count(blogPosts, inArray(blogPosts.status, ["published"])), 1);
});
