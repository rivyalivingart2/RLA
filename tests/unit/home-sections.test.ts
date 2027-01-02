import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { eq, inArray } from "drizzle-orm";
import { neonExecutor } from "../../src/db/neon-executor";
import { blogPosts, creationImages, creations, homeSections, instagramPosts, media, products, staff as staffTable, testimonials } from "../../src/db/schema";
import { seedProductsIfEmpty } from "../../src/db/seed";
import { discardRecordDraft, getStudioRecord, listRecordRevisions, publishRecord, restoreRecord, saveRecordDraft } from "../../src/features/content/records";
import { loadHomeSections, loadNewArrivals } from "../../src/features/home/load";
import {
  arrangedSections,
  changedSectionParts,
  fullSectionDoc,
  homeSectionDefs,
  homeSectionKeys,
  homeSectionSchema,
  onlyChangedWords,
  ownText,
  savedSectionDoc,
  sectionProblems,
  wordsIn,
  type HomeSectionDoc,
  type HomeSectionKey,
} from "../../src/features/home/sections";
import { arrangeHome, isHomeSectionShown, listHomeSections, previewHomeSections, showHomeSection } from "../../src/features/home/studio";
import { deleteMedia, getMedia, updateMedia } from "../../src/features/media/studio";
import type { Staff } from "../../src/features/staff/store";
import { locales } from "../../src/i18n/config";
import { getDictionary } from "../../src/i18n/dictionaries";
import { createNeonTestDatabase, url } from "../helpers/neon-database";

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
const nothing: HomeSectionDoc = { texts: {}, pictures: {} };

async function open(db: Database, staff: Staff, key: HomeSectionKey) {
  const record = await getStudioRecord(db, staff, "home", key);
  assert.ok(record);
  return record;
}

/* -------------------------------------------------------------------------- */
/* The sections as they are defined                                            */
/* -------------------------------------------------------------------------- */

test("the site's own words fit the limits of their own fields", () => {
  for (const key of homeSectionKeys) {
    const doc = fullSectionDoc(key, nothing);
    assert.equal(homeSectionSchema(key).safeParse(doc).success, true, key);
    assert.deepEqual(sectionProblems(key, doc), [], key);
    assert.deepEqual(changedSectionParts(key, nothing, doc), [], "a section that reads like the site's own has not changed");
    assert.deepEqual(onlyChangedWords(key, doc).texts, {}, "and nothing of it is kept");
  }
  assert.deepEqual(homeSectionKeys.filter((key) => !homeSectionDefs[key].canMove || !homeSectionDefs[key].canHide), ["hero"]);
});

test("a saved text wins, and an old translation never stands beside new English", () => {
  const own = { en: "Our collections", hi: "हमारे संग्रह", gu: "અમારા સંગ્રહ" };
  assert.equal(wordsIn(undefined, own, "hi"), own.hi, "nothing saved: the site's own");
  assert.equal(wordsIn({ en: "Our collections" }, own, "hi"), own.hi, "the English is still the site's own, so its translation is right");
  assert.equal(wordsIn({ en: "Three collections" }, own, "hi"), "Three collections", "new English has no translation yet");
  assert.equal(wordsIn({ en: "Three collections", hi: "तीन संग्रह" }, own, "hi"), "तीन संग्रह");
  assert.equal(wordsIn({ en: "Three collections", hi: "तीन संग्रह" }, own, "gu"), "Three collections");
  assert.equal(wordsIn({ en: "Our collections", hi: "तीन संग्रह" }, own, "hi"), "तीन संग्रह", "the owner's own translation of the site's English");
  assert.equal(wordsIn({ en: "" }, own, "hi"), "", "a text that was emptied stays empty in every language");
  assert.equal(wordsIn({ en: "Three collections" }, own, "en"), "Three collections");
});

test("what may be saved for a section, and what stops it from being published", () => {
  const schema = homeSectionSchema("hero");
  assert.deepEqual(schema.parse({ texts: { heading: { en: " Kept ", hi: "" }, unknown: { en: "x" } }, pictures: { wide: null, other: randomUUID() } }), { texts: { heading: { en: "Kept" } }, pictures: { wide: null, tall: null } });
  const message = (value: unknown) => schema.safeParse(value).error?.issues[0].message;
  assert.equal(message({ texts: { heading: { en: "x".repeat(81) } }, pictures: {} }), "Heading may be up to 80 characters.");
  assert.equal(message({ texts: {}, pictures: { wide: "/media/a.webp" } }), "A picture is not from the library. Choose it again.");

  assert.deepEqual(sectionProblems("hero", { texts: { heading: { en: "" }, accent: { en: "" }, body: { en: "", hi: "x" } }, pictures: {} }), [
    'Write the English text of "Heading".',
    '"Text" is translated but has no English text. Write it in English too, or empty it in every language.',
  ]);
  assert.deepEqual(sectionProblems("each", { texts: { body: { en: "All {count} of them", hi: "{total}" } }, pictures: {} }), ['"Text" has {total} in it. Only {count} becomes a number.']);
  assert.deepEqual(savedSectionDoc("hero", { texts: "broken" }), nothing);
});

test("the order: the opening first, sections without a row at their own place, unknown rows left out", () => {
  const keys = (rows: Parameters<typeof arrangedSections>[0]) => arrangedSections(rows).map(({ key }) => key);
  assert.deepEqual(keys([]), [...homeSectionKeys]);
  assert.ok(arrangedSections([]).every(({ visible }) => visible));
  const moved = keys([{ key: "journal", visible: true, sortOrder: 5 }, { key: "hero", visible: false, sortOrder: 900 }, { key: "no-such-section", visible: true, sortOrder: 0 }]);
  assert.deepEqual(moved.slice(0, 3), ["hero", "journal", "creations"]);
  assert.equal(moved.length, homeSectionKeys.length);
  assert.deepEqual(arrangedSections([{ key: "hero", visible: false, sortOrder: 0 }, { key: "steps", visible: false, sortOrder: 50 }]).filter(({ visible }) => !visible).map(({ key }) => key), ["steps"]);
});

/* -------------------------------------------------------------------------- */
/* On the website                                                              */
/* -------------------------------------------------------------------------- */

test("with nothing saved the home page reads exactly as the site's own texts, in every language", async () => {
  const { db, helper } = await studio();
  for (const locale of locales) {
    const t = getDictionary(locale);
    const sections = await loadHomeSections(db, locale);
    assert.deepEqual(sections.map(({ key }) => key), [...homeSectionKeys]);
    const texts = Object.fromEntries(sections.map(({ key, texts: words }) => [key, words]));
    assert.deepEqual(texts.hero, { eyebrow: t.site.slogan, heading: t.home.heroLead, accent: t.home.heroAccent, body: t.home.heroBody, shopButton: t.home.heroShop, talkButton: t.home.heroTalk });
    assert.deepEqual(texts.collections, { heading: t.home.collectionsTitle, button: t.home.seeCollection });
    assert.deepEqual(texts.each, { heading: t.home.eachLead, accent: t.home.eachAccent, body: t.home.eachBody, button: t.home.eachAll });
    assert.deepEqual(Object.values(texts.steps), [t.home.stepsLead, t.home.stepsAccent, t.home.stepsBody, t.home.step1Title, t.home.step1Text, t.home.step2Title, t.home.step2Text, t.home.step3Title, t.home.step3Text]);
    assert.deepEqual(texts.creations, { heading: t.home.creationsLead, accent: t.home.creationsAccent, body: t.home.creationsBody, button: t.home.creationsAction });
    assert.deepEqual(texts.testimonials, { heading: t.home.testimonialsLead, accent: t.home.testimonialsAccent, body: t.home.testimonialsBody, button: t.home.testimonialsAction });
    assert.deepEqual(texts.instagram, { heading: t.home.instagramLead, accent: t.home.instagramAccent, body: t.home.instagramBody, button: t.home.instagramAction });
    assert.deepEqual(texts.custom, { heading: t.home.customLead, accent: t.home.customAccent, body: t.home.customBody, button: t.home.customAction });
    assert.ok(sections.every(({ pictures }) => Object.values(pictures).every((picture) => picture === null)), "and the site picks the pictures itself");
  }
  assert.equal(await db.$count(homeSections), 0, "reading makes no rows");

  // Rows that hold nothing change nothing.
  await listHomeSections(db, helper);
  await db.insert(homeSections).values([{ key: "steps", sortOrder: 50 }, { key: "an-old-section", sortOrder: 1 }]);
  assert.deepEqual((await loadHomeSections(db, "en")).map(({ key }) => key), [...homeSectionKeys]);
});

test("words and pictures wait as a draft; the owner publishes them", async () => {
  const { db, owner, helper } = await studio();
  const id = randomUUID();
  await neonExecutor(url).query(`INSERT INTO "stored_files" ("key", "content_type", "bytes", "data") VALUES ('media/${id}/640.webp', 'image/webp', 3, '\\x010203')`);
  await db.insert(media).values({ id, storageKey: `media/${id}/640.webp`, variants: [{ width: 640, storageKey: `media/${id}/640.webp` }], alt: { en: "A garland in resin", hi: "रेज़िन में माला" }, contentType: "image/webp", width: 640, height: 480, visualization: true });
  const inHero = async () => (await loadHomeSections(db, "hi")).find(({ key }) => key === "hero")!;
  const t = getDictionary("hi");

  // Nobody has changed the section, so it has no row yet. The first save makes one, and a second editor is still told.
  const hero = await open(db, helper, "hero");
  assert.deepEqual([hero.id, hero.version, hero.status, hero.updatedAt], ["hero", 1, "published", null]);
  assert.deepEqual(hero.published.texts.heading, { en: t.home.heroLead }, "the editor opens with the site's own English");
  const doc: HomeSectionDoc = { texts: { ...hero.published.texts, heading: { en: "Your flowers," }, accent: { en: "" } }, pictures: { wide: id, tall: null } };
  assert.deepEqual(await saveRecordDraft(db, helper, "home", "hero", 1, doc, minute(1)), { ok: true, version: 2 });
  assert.deepEqual(await saveRecordDraft(db, owner, "home", "hero", 1, doc, minute(2)), { ok: false, reason: "conflict", version: 2, by: "Helper", at: minute(1).toISOString() });
  assert.equal((await inHero()).texts.heading, t.home.heroLead, "visitors see nothing of it");
  assert.deepEqual((await getMedia(db, helper, id))?.usedIn, [{ type: "home", id: "hero", label: "Opening", href: "/studio/pages/home/hero", draftOnly: true }]);
  assert.deepEqual(await publishRecord(db, helper, "home", "hero", 2), { ok: false, reason: "forbidden" });

  const waiting = await open(db, owner, "hero");
  assert.deepEqual(waiting.draft?.doc, doc);
  assert.deepEqual(Object.keys(waiting.pictures), [id]);
  const preview = await previewHomeSections(db, helper, "hi");
  assert.deepEqual(preview.map(({ key }) => key), [...homeSectionKeys]);
  assert.deepEqual([preview[0].texts.heading, preview[0].texts.accent, preview[0].pictures.wide?.alt, preview[0].hasDraft, preview[1].hasDraft], ["Your flowers,", "", "रेज़िन में माला", true, false]);

  assert.deepEqual(await publishRecord(db, owner, "home", "hero", 2, minute(3)), { ok: true, version: 3, changed: ["Heading", "Golden words", "Wide picture"] });
  const shown = await inHero();
  assert.deepEqual([shown.texts.heading, shown.texts.accent, shown.texts.body], ["Your flowers,", "", t.home.heroBody], "what was not changed still follows the site's own words");
  assert.deepEqual(shown.pictures, { wide: { src: `/uploads/${id}/640.webp`, srcSet: `/uploads/${id}/640.webp 640w`, width: 640, height: 480, focalX: 50, focalY: 50, visualization: true, alt: "रेज़िन में माला" }, tall: null });
  const [row] = await db.select().from(homeSections).where(eq(homeSections.key, "hero"));
  assert.deepEqual(row.content, { texts: { heading: { en: "Your flowers," }, accent: { en: "" } }, pictures: { wide: id, tall: null } }, "only what differs is kept");
  assert.equal((await getMedia(db, helper, id))?.usedIn[0].draftOnly, false);
  assert.deepEqual(await updateMedia(db, helper, id, { alt: { en: "x" }, caption: null, focalX: 50, focalY: 50 }), { ok: false, reason: "onWebsite" });
  assert.deepEqual(await deleteMedia(db, owner, id), { ok: false, reason: "used" });

  // A hidden section comes back at one press, with whatever the library says by then: staff may not change that meanwhile.
  const [{ id: other }] = await db.insert(media).values({ url: "/media/another.webp", alt: { en: "A tray" }, contentType: "image/webp", width: 640, height: 480, visualization: true }).returning({ id: media.id });
  const inCustom = await saveRecordDraft(db, owner, "home", "custom", 1, { texts: {}, pictures: { picture: other } });
  assert.ok(inCustom.ok && (await publishRecord(db, owner, "home", "custom", inCustom.version)).ok);
  assert.equal(await showHomeSection(db, owner, "custom", false), "done");
  assert.equal((await getMedia(db, helper, other))?.usedIn[0].draftOnly, false);
  assert.deepEqual(await updateMedia(db, helper, other, { alt: { en: "Words the owner never saw" }, caption: null, focalX: 50, focalY: 50 }), { ok: false, reason: "onWebsite" });

  // The site's own words are in the history, and can be brought back.
  const history = await listRecordRevisions(db, owner, "home", "hero");
  assert.deepEqual(history.map((line) => [line.staffName, line.changed]), [["Owner", ["Heading", "Golden words", "Wide picture"]], ["", ["Original"]]]);
  assert.deepEqual(await restoreRecord(db, helper, "home", "hero", history[1].id, 3), { ok: true, version: 4, leftOut: 0 });
  assert.ok((await publishRecord(db, owner, "home", "hero", 4)).ok);
  assert.deepEqual([(await inHero()).texts.heading, (await inHero()).pictures.wide], [t.home.heroLead, null]);
  assert.deepEqual(await publishRecord(db, owner, "home", "hero", 5), { ok: true, version: 5, changed: [] });

  const empty = await saveRecordDraft(db, owner, "home", "hero", 5, { ...doc, texts: { ...doc.texts, heading: { en: "" } } });
  assert.ok(empty.ok);
  assert.deepEqual(await publishRecord(db, owner, "home", "hero", empty.version), { ok: false, reason: "invalid", problems: ['Write the English text of "Heading".'] });
  assert.ok((await discardRecordDraft(db, owner, "home", "hero", empty.version)).ok);
  assert.deepEqual(await saveRecordDraft(db, owner, "home", "no-such-section", 1, doc), { ok: false, reason: "unknown" });
  assert.equal(await getStudioRecord(db, owner, "home", "no-such-section"), undefined);
});

test("the owner moves and hides sections, and visitors see it at once", async () => {
  const { db, owner, helper } = await studio();
  const onSite = async () => (await loadHomeSections(db, "en")).map(({ key }) => key);
  const order: HomeSectionKey[] = ["journal", "collections", "testimonials", "custom", "arrivals", "instagram", "each", "steps", "creations"];
  assert.equal(await arrangeHome(db, helper, order), "forbidden");
  assert.equal(await arrangeHome(db, owner, order.slice(1)), "unknown", "a section is missing");
  assert.equal(await arrangeHome(db, owner, [...order, "an-old-section"]), "unknown");
  assert.equal(await arrangeHome(db, owner, ["journal", "journal", ...order.slice(2)]), "unknown");
  assert.deepEqual(await onSite(), [...homeSectionKeys]);

  const draft = await saveRecordDraft(db, helper, "home", "steps", 1, { texts: { heading: { en: "New words" } }, pictures: {} });
  assert.ok(draft.ok);
  assert.equal(await arrangeHome(db, owner, ["hero", ...order]), "done");
  assert.deepEqual(await onSite(), ["hero", ...order]);
  assert.deepEqual(arrangedSections(await db.select().from(homeSections)).map(({ key }) => key), ["hero", ...order]);
  assert.equal((await open(db, helper, "steps")).version, draft.version, "moving is no save: the helper's open editor meets no conflict");

  assert.equal(await showHomeSection(db, helper, "each", false), "forbidden");
  assert.equal(await showHomeSection(db, owner, "hero", false), "fixed");
  assert.equal(await isHomeSectionShown(db, helper, "each"), true);
  assert.equal(await showHomeSection(db, owner, "each", false), "done");
  assert.equal(await showHomeSection(db, owner, "each", false), "same");
  assert.deepEqual([await isHomeSectionShown(db, helper, "each"), await isHomeSectionShown(db, helper, "instagram"), await isHomeSectionShown(db, helper, "hero")], [false, true, true]);
  assert.deepEqual(await onSite(), ["hero", ...order.filter((key) => key !== "each")]);
  const each = await open(db, owner, "each");
  assert.deepEqual([each.status, each.version], ["hidden", 2], "hiding counts as one save, as for every record");

  // New words for a hidden section do not show it.
  const words = await saveRecordDraft(db, owner, "home", "each", 2, { ...each.published, texts: { ...each.published.texts, heading: { en: "Hidden words" } } });
  assert.ok(words.ok);
  assert.deepEqual(await publishRecord(db, owner, "home", "each", words.version), { ok: true, version: 4, changed: ["Heading"], hidden: true });
  assert.ok(!(await onSite()).includes("each"));
  assert.equal(await showHomeSection(db, owner, "each", true), "done");
  assert.equal((await loadHomeSections(db, "en")).find(({ key }) => key === "each")?.texts.heading, "Hidden words");

  const list = await listHomeSections(db, helper);
  assert.deepEqual(list.map(({ key }) => key), ["hero", ...order]);
  const line = (key: HomeSectionKey) => list.find((section) => section.key === key)!;
  assert.deepEqual([line("steps").hasDraft, line("steps").draftBy, line("each").hasDraft, line("custom").updatedAt], [true, "Helper", false, null]);
  assert.equal(line("arrivals").waitsFor, "Visitors see it once 2 products were published in the last 120 days. Now there are none.");
  assert.equal(line("journal").waitsFor, "Visitors see it once an article is published.");
  assert.equal(line("creations").waitsFor, "Visitors see it once a creation is published.");
  assert.equal(line("testimonials").waitsFor, "Visitors see it once a testimonial is published.");
  assert.equal(line("instagram").waitsFor, "Visitors see it once a post is shown under Instagram.");
  await db.insert(blogPosts).values({ slug: "a", title: { en: "A" }, status: "published", publishedAt: minute(1) });
  const waits = async (key: HomeSectionKey) => (await listHomeSections(db, helper)).find((section) => section.key === key)?.waitsFor;
  assert.equal(await waits("journal"), undefined);

  // Each waits until there is one that visitors may see: a draft, or a post that is hidden, is none.
  const [photo] = await db.insert(media).values({ url: "/media/test.webp", alt: { en: "A test picture" }, contentType: "image/webp", visualization: false }).returning({ id: media.id });
  const [creation] = await db.insert(creations).values({ slug: "test-entry-one", title: { en: "Test entry one" } }).returning({ id: creations.id });
  await db.insert(creationImages).values({ creationId: creation.id, mediaId: photo.id });
  await db.insert(testimonials).values({ quote: { en: "Words of test entry one." }, authorName: "Test person one", source: "", permission: "", status: "hidden" });
  await db.insert(instagramPosts).values({ url: "https://www.instagram.com/p/TESTcode1/", visible: false });
  for (const key of ["creations", "testimonials", "instagram"] as const) assert.ok(await waits(key), key);
  await db.batch([db.update(creations).set({ status: "published" }), db.update(testimonials).set({ status: "published" }), db.update(instagramPosts).set({ visible: true })]);
  for (const key of ["creations", "testimonials", "instagram"] as const) assert.equal(await waits(key), undefined, key);
});

test("new arrivals are what was published in Studio lately, never the products that came with the site", async () => {
  const { db } = await studio();
  await seedProductsIfEmpty(neonExecutor(url), JSON.parse(readFileSync("db/seed/catalogue.json", "utf8")));
  const now = new Date();
  const ago = (days: number) => new Date(now.getTime() - days * 86_400_000);
  assert.deepEqual(await loadNewArrivals(db, now), [], "on a new database, where all were loaded at once");

  // The live database was filled in five statements, a moment apart.
  const loaded = (await db.select({ id: products.id }).from(products).orderBy(products.id)).map((product) => product.id);
  for (let part = 0; part < 5; part += 1) {
    await db.update(products).set({ publishedAt: new Date(ago(100).getTime() + part * 4_000) }).where(inArray(products.id, loaded.slice(part * 25, part * 25 + 25)));
  }
  assert.deepEqual(await loadNewArrivals(db, now), []);

  const make = async (id: string, publishedAt: Date | null, status: "published" | "hidden" | "draft" = "published") => {
    const [like] = await db.select().from(products).where(eq(products.id, "DP001"));
    await db.insert(products).values({ ...like, id, slug: id.toLowerCase(), publishedAt, status });
  };
  await make("DP121", ago(3));
  await make("DP122", ago(1));
  await make("DP123", ago(2), "hidden");
  await make("DP124", null, "draft");
  assert.deepEqual(await loadNewArrivals(db, now), ["DP122", "DP121"], "the one published last comes first");
  assert.deepEqual(await loadNewArrivals(db, new Date(now.getTime() + 118 * 86_400_000)), ["DP122"], "after 120 days it is not new any more");
  for (let number = 130; number < 140; number += 1) await make(`DP${number}`, ago(1));
  assert.equal((await loadNewArrivals(db, now)).length, 8);
  assert.deepEqual(ownText(homeSectionDefs.arrivals.texts[0]).en, "New");
});
