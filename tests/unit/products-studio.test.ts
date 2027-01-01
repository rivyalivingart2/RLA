import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { neonConfig } from "@neondatabase/serverless";
import { asc, eq } from "drizzle-orm";
import { neonExecutor } from "../../src/db/neon-executor";
import { categories, collections, media, productFields, productImages, productVariants, products, redirects, revisions } from "../../src/db/schema";
import { seedProductsIfEmpty } from "../../src/db/seed";
import { searchMedia, updateMedia } from "../../src/features/media/studio";
import { getOrderReceipt, saveOrder } from "../../src/features/orders/save";
import { answerName, checkOrder, variantField } from "../../src/features/orders/schema";
import { getOrder } from "../../src/features/orders/studio";
import { findProduct, loadCatalogue, loadCollectionDescriptions, loadMovedAddresses } from "../../src/features/products/catalogue";
import { changedParts, describedTwice, draftDocSchema, fieldKeyFor, localizedSchema, publishProblems, taxonomyLimits, type ProductDoc } from "../../src/features/products/doc";
import { categoriesOf, collectionsOf } from "../../src/features/products/listing";
import { productFromDoc } from "../../src/features/products/preview";
import {
  createProduct,
  discardProductDraft,
  getStudioProduct,
  listRevisions,
  listStudioProducts,
  nextProductReference,
  publishProduct,
  restoreRevision,
  saveProductDraft,
  setProductStatus,
} from "../../src/features/products/studio";
import { addCategory, hiddenPlace, listTaxonomy, reorderCategories, reorderCollections, saveCategory, saveCollection, type CategoryEntry, type CollectionEntry } from "../../src/features/products/taxonomy";
import { createFirstOwner, createPasswordLink, logActivity, logIn, redeemPasswordLink, type Staff } from "../../src/features/staff/store";
import { createNeonTestDatabase } from "../helpers/neon-database";

const url = "postgres://test:test@localhost:4444/test";
type Database = Awaited<ReturnType<typeof createNeonTestDatabase>>["db"];

/** A fresh database with the starting catalogue, the owner and one staff account. */
async function studio() {
  const { db } = await createNeonTestDatabase();
  await seedProductsIfEmpty(neonExecutor(url), JSON.parse(readFileSync("db/seed/catalogue.json", "utf8")));
  await createFirstOwner(db, { login: "owner@example.com", name: "Owner", password: "a long owner password 1" });
  const owner = await logIn(db, "owner@example.com", "a long owner password 1", "v");
  assert.ok(owner.ok);
  const invite = await createPasswordLink(db, owner.staff, { kind: "account", login: "helper@example.com", name: "Helper" });
  assert.ok(invite && (await redeemPasswordLink(db, invite, "helper password 12345")));
  const helper = await logIn(db, "helper@example.com", "helper password 12345", "v");
  assert.ok(helper.ok);
  return { db, owner: owner.staff, helper: helper.staff };
}

/** A product as the editor loads it. */
async function open(db: Database, staff: Staff, id: string) {
  const product = await getStudioProduct(db, staff, id);
  assert.ok(product, `${id} can be opened`);
  return product;
}

/** A product as visitors get it, or nothing when it is not on the website. */
const onSite = async (db: Database, id: string) => (await loadCatalogue(db)).find((product) => product.id === id);

/** Saves a document as a draft and publishes it, the way the owner does in the editor. Returns the product afterwards. */
async function publish(db: Database, owner: Staff, id: string, doc: ProductDoc, now = new Date()) {
  const loaded = await open(db, owner, id);
  const saved = await saveProductDraft(db, owner, id, loaded.version, doc, now);
  assert.ok(saved.ok);
  const result = await publishProduct(db, owner, id, saved.version, now);
  assert.ok(result.ok, JSON.stringify(result));
  return open(db, owner, id);
}

/** The references of the products that were hidden or shown again. */
const changedIds = (changed: Awaited<ReturnType<typeof setProductStatus>>) => (changed === "forbidden" ? changed : changed.map((product) => product.id));

/** A document without what it remembers of the library: the text, the prices and the lists alone. */
const withoutLibrary = (doc: ProductDoc): ProductDoc => ({ ...doc, images: doc.images.map(({ mediaId, role, alt }) => ({ mediaId, role, alt })) });

/** Without the keys that are present but undefined, so two records can be compared by what they say. */
const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value));
/** A fixed moment, so "who saved, and when" can be checked exactly. */
const minute = (count: number) => new Date(Date.UTC(2027, 0, 5, 10, count));
const isUuid = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value);

/** A document with nothing missing. Its category and picture are not in any database. */
const complete: ProductDoc = {
  slug: "ocean-tray",
  categoryId: randomUUID(),
  name: { en: "Ocean tray" },
  subtitle: { en: "A serving tray" },
  story: { en: "Poured in two layers of blue resin." },
  material: { en: "Resin and walnut" },
  dimensions: { en: "40 x 25 cm" },
  priceInr: null,
  deliveryDays: null,
  featured: false,
  sortOrder: 10,
  variants: [],
  images: [{ mediaId: randomUUID(), role: "gallery", alt: { en: "A blue resin tray on a table" } }],
  fields: [],
};

/* -------------------------------------------------------------------------- */
/* The document: what may be saved, what may be published, what changed.       */
/* -------------------------------------------------------------------------- */

test("a draft is tidied when it is saved and kept within the limits", () => {
  const parsed = draftDocSchema.safeParse({
    ...complete,
    name: { en: "  Ocean tray  ", hi: "", gu: " ટ્રે " },
    fields: [
      // A text question that still carries what it had as another type.
      { key: "edge", type: "text", label: { en: " Edge " }, hint: { en: " " }, options: [{ value: "live", label: { en: "Live" } }], required: false, maxLength: 80, min: 1, max: 5, visibleWhen: { field: "", value: "" } },
      { key: "count", type: "number", label: { en: "How many?" }, options: [], required: true, maxLength: 80, min: 1, max: 5 },
    ],
  });
  assert.ok(parsed.success);
  assert.deepEqual(parsed.data.name, { en: "Ocean tray", gu: "ટ્રે" }, "text is trimmed and an empty translation is left out");
  assert.deepEqual(parsed.data.fields, [
    { key: "edge", type: "text", label: { en: "Edge" }, options: [], required: false, maxLength: 80 },
    { key: "count", type: "number", label: { en: "How many?" }, options: [], required: true, min: 1, max: 5 },
  ]);
  assert.ok(draftDocSchema.safeParse({ ...complete, name: { en: "" }, images: [], priceInr: 0 }).success, "unfinished work can be saved");

  // What the database cannot keep goes, wherever the text is: an invisible NUL character, and half of an emoji.
  const pasted = draftDocSchema.safeParse({
    ...complete,
    name: { en: "Ocean\0 tray \uD83D", hi: "\0" },
    variants: [{ id: "new\0-1", name: { en: "Small\0" }, priceInr: null, active: true }],
    fields: [{ key: "edge", type: "text", label: { en: "Edge 🌊" }, options: [], required: false, visibleWhen: { field: "wood\0", value: "teak\uDE00" } }],
  });
  assert.ok(pasted.success);
  assert.deepEqual(pasted.data.name, { en: "Ocean tray" });
  assert.deepEqual([pasted.data.variants[0].id, pasted.data.variants[0].name.en], ["new-1", "Small"]);
  assert.deepEqual([pasted.data.fields[0].label.en, pasted.data.fields[0].visibleWhen], ["Edge 🌊", { field: "wood", value: "teak" }], "a whole emoji stays");

  const refused = (change: Record<string, unknown>) => {
    const result = draftDocSchema.safeParse({ ...complete, ...change });
    assert.ok(!result.success, JSON.stringify(change).slice(0, 80));
    return result.error.issues[0].message;
  };
  assert.match(refused({ name: { en: "x".repeat(121) } }), /name may be up to 120/);
  assert.match(refused({ story: { en: "ok", hi: "x".repeat(1201) } }), /story may be up to 1,200/);
  assert.match(refused({ categoryId: "tables" }), /Choose a category/);
  assert.match(refused({ priceInr: 1.5 }), /whole number/);
  assert.match(refused({ priceInr: -1 }), /below 0/);
  assert.match(refused({ sortOrder: 100_001 }), /up to 1,00,000/);
  assert.match(refused({ variants: Array.from({ length: 31 }, (_, index) => ({ id: `new-${index}`, name: { en: "Size" }, priceInr: null, active: true })) }), /up to 30 variants/);
  assert.match(refused({ images: Array.from({ length: 25 }, () => complete.images[0]) }), /up to 24 pictures/);
  assert.match(refused({ images: [{ mediaId: "/media/a.webp", role: "gallery", alt: { en: "A" } }] }), /not from the library/);
  assert.match(refused({ fields: [{ key: "Bad key", type: "text", label: { en: "Q" }, options: [], required: false }] }), /short name/);
  refused({ fields: [{ key: "q", type: "date", label: { en: "Q" }, options: [], required: false }] });
});

test("publishProblems names everything that stops a publish", () => {
  assert.deepEqual(publishProblems(complete), []);
  /** The one problem a change causes. */
  const problem = (change: Partial<ProductDoc>) => {
    const problems = publishProblems({ ...complete, ...change });
    assert.equal(problems.length, 1, `${JSON.stringify(change).slice(0, 80)} gives ${JSON.stringify(problems)}`);
    return problems[0];
  };
  const text = (key: string, label: string, more: Partial<ProductDoc["fields"][number]> = {}): ProductDoc["fields"][number] => ({ key, type: "text", label: { en: label }, options: [], required: false, ...more });
  const choices = (...values: string[]) => values.map((value) => ({ value, label: { en: value } }));

  assert.match(problem({ name: { en: "A" } }), /English name, at least 2/);
  assert.match(problem({ subtitle: { en: "" } }), /subtitle/);
  assert.match(problem({ story: { en: " " } }), /story/);
  assert.match(problem({ material: { en: "" } }), /material/);
  assert.match(problem({ dimensions: { en: "", hi: "केवल हिंदी" } }), /size in English/);
  for (const slug of ["", "Ocean Tray", "ocean--tray", "-ocean", "ocean_tray"]) assert.match(problem({ slug }), /address may use only/);
  assert.match(problem({ slug: "collection" }), /^The address may not be "collection"/);
  for (const priceInr of [0, -5, 100_000_001, 99.5]) assert.match(problem({ priceInr }), /price must be ₹1 to ₹10,00,00,000/);
  for (const deliveryDays of [0, 366, 2.5]) assert.match(problem({ deliveryDays }), /Delivery days must be 1 to 365/);
  assert.deepEqual(publishProblems({ ...complete, priceInr: 100_000_000, deliveryDays: 365 }), []);

  assert.match(problem({ images: [] }), /at least one picture/);
  assert.match(problem({ images: [{ ...complete.images[0], alt: { en: "", gu: "વર્ણન" } }] }), /Picture 1 needs a description/);
  assert.match(problem({ images: [complete.images[0], { ...complete.images[0], mediaId: randomUUID(), role: "scene" }, { ...complete.images[0], mediaId: randomUUID(), role: "scene" }] }), /Only one picture can be the room scene/);
  assert.match(problem({ images: [complete.images[0], complete.images[0]] }), /same picture is in the list twice/);

  assert.match(problem({ variants: [{ id: "a", name: { en: "" }, priceInr: null, active: true }] }), /Variant 1 needs an English name/);
  assert.match(problem({ variants: [{ id: "a", name: { en: "Small" }, priceInr: 0, active: true }] }), /Variant 1: the price/);
  assert.match(problem({ variants: [{ id: "a", name: { en: "Small" }, priceInr: null, active: true }, { id: "a", name: { en: "Large" }, priceInr: null, active: true }] }), /Two variants are the same entry/);

  assert.match(problem({ fields: [text("colour", "Colour"), text("colour", "Colour again")] }), /share the short name "colour"/);
  assert.match(problem({ fields: [text("colour", "")] }), /Question 1 needs its wording/);
  assert.match(problem({ fields: [{ ...text("edge", "Edge"), type: "select", options: choices("live") }] }), /^Question 1 \("Edge"\) needs at least two choices/);
  assert.match(problem({ fields: [{ ...text("edge", "Edge"), type: "select", options: choices("live", "live") }] }), /same choice twice/);
  assert.match(problem({ fields: [{ ...text("edge", "Edge"), type: "select", options: [...choices("live"), { value: "straight", label: { en: "" } }] }] }), /a choice with no English text/);
  assert.match(problem({ fields: [{ ...text("count", "How many?"), type: "number", min: 9, max: 3 }] }), /smallest number is larger/);
  assert.match(problem({ fields: [{ ...text("quantity", "Quantity"), type: "number", min: 1, max: 1000 }] }), /1 to 500/);
  // A limit left empty still counts: it is 1 for the smallest and 500 for the largest.
  const limits = (min?: number, max?: number, key = "length") => problem({ fields: [{ ...text(key, "Length in millimetres"), type: "number", min, max }] });
  assert.match(limits(600), /smallest number is larger than the largest\. A limit left empty is 1 for the smallest and 500 for the largest/);
  assert.match(limits(undefined, 0), /smallest number is larger/);
  assert.doesNotMatch(limits(9, 3), /left empty/, "nothing is said about empty limits when both are set");
  assert.match(limits(501, undefined, "quantity"), /1 to 500/);
  assert.match(limits(undefined, 0, "quantity"), /1 to 500/);
  assert.match(limits(600, 1000, "quantity"), /1 to 500/);

  // Two questions with the same wording are told apart by their place, so each has lines of its own.
  const twice = publishProblems({ ...complete, fields: [{ ...text("colour", "Colour"), type: "select" }, text("room", "Room"), { ...text("colour_2", "Colour"), type: "select" }] });
  assert.deepEqual(twice, ['Question 1 ("Colour") needs at least two choices.', 'Question 3 ("Colour") needs at least two choices.']);

  // "Ask only when…" must point back at a question with choices, and at one of its choices.
  const edge = { ...text("edge", "Edge"), type: "select" as const, options: choices("live", "straight") };
  const notes = (visibleWhen: { field: string; value: string }) => text("edge_notes", "About the edge", { visibleWhen });
  assert.deepEqual(publishProblems({ ...complete, fields: [edge, notes({ field: "edge", value: "live" })] }), []);
  assert.match(problem({ fields: [notes({ field: "edge", value: "live" }), edge] }), /asked only after a certain answer/);
  assert.match(problem({ fields: [edge, notes({ field: "edge", value: "curved" })] }), /asked only after a certain answer/);
  assert.match(problem({ fields: [text("room", "Room"), notes({ field: "room", value: "live" })] }), /asked only after a certain answer/);

  const blank = publishProblems({ ...complete, slug: "", name: { en: "" }, subtitle: { en: "" }, story: { en: "" }, material: { en: "" }, dimensions: { en: "" }, images: [] });
  assert.equal(blank.length, 7, "everything that is missing is listed at once");
});

test("every number question that can be published can be answered", () => {
  const customer = { name: "Asha Patel", phone: "98765 43210", email: "", addressLine1: "12 Lake Road", addressLine2: "", city: "Surat", state: "Gujarat", pincode: "395007", notes: "", neededBy: "", consent: "yes" };
  const limits = [undefined, 0, 1, 2, 499, 500, 501, 600, 1_000_000];
  let accepted = 0;
  for (const key of ["length", "quantity"]) {
    for (const min of limits) {
      for (const max of limits) {
        const field: ProductDoc["fields"][number] = { key, type: "number", label: { en: "How many?" }, options: [], required: true, min, max };
        if (publishProblems({ ...complete, fields: [field] }).length > 0) continue;
        accepted += 1;
        const answers = limits.filter((answer) => answer !== undefined && checkOrder({ ...customer, [answerName(key)]: String(answer) }, [field], "2027-01-01").ok);
        assert.ok(answers.length > 0, `${key} from ${min} to ${max} has an answer that is taken`);
      }
    }
  }
  assert.ok(accepted > 40, "most of these limits are fine");
});

test("changedParts says which parts differ between two versions", () => {
  const edge: ProductDoc["fields"][number] = { key: "edge", type: "select", label: { en: "Edge" }, options: [{ value: "live", label: { en: "Live" } }], required: true };
  const base: ProductDoc = { ...complete, variants: [{ id: "a", name: { en: "Small" }, priceInr: null, active: true }], fields: [edge] };
  const changed = (change: Partial<ProductDoc>) => changedParts(base, { ...base, ...change });

  assert.deepEqual(changedParts(base, structuredClone(base)), []);
  assert.deepEqual(changed({ name: { en: "Sea tray" }, priceInr: 4500 }), ["Name", "Price"]);
  assert.deepEqual(changed({ subtitle: { en: "x" }, story: { en: "x" }, material: { en: "x" }, dimensions: { en: "x" } }), ["Subtitle", "Story", "Material", "Size"]);
  assert.deepEqual(changed({ categoryId: randomUUID(), slug: "sea-tray", deliveryDays: 10, featured: true, sortOrder: 11 }), ["Category", "Address", "Delivery days", "Featured", "Order in lists"]);
  assert.deepEqual(changed({ variants: [{ ...base.variants[0], active: false }] }), ["Variants"]);
  assert.deepEqual(changed({ images: [{ ...base.images[0], role: "scene" }] }), ["Pictures"]);
  assert.deepEqual(changed({ fields: [{ ...edge, required: false }] }), ["Order questions"]);
  assert.deepEqual(changed({ fields: [{ ...edge, hint: { en: "Pick one" } }] }), ["Order questions"]);

  // Hindi or Gujarati text alone is a change of translations, wherever it is.
  assert.deepEqual(changed({ name: { ...base.name, hi: "सागर ट्रे" } }), ["Translations"]);
  assert.deepEqual(changed({ images: [{ ...base.images[0], alt: { ...base.images[0].alt, gu: "વર્ણન" } }] }), ["Translations"]);
  assert.deepEqual(changed({ fields: [{ ...edge, options: [{ value: "live", label: { en: "Live", hi: "प्राकृतिक" } }] }] }), ["Translations"]);
  assert.deepEqual(changed({ story: { en: "New story", hi: "नई कहानी" } }), ["Story", "Translations"]);
});

test("a new question gets a short name of its own", () => {
  assert.equal(fieldKeyFor("Colour direction", []), "colour_direction");
  assert.equal(fieldKeyFor("Colour direction", ["colour_direction", "colour_direction_2"]), "colour_direction_3");
  assert.equal(fieldKeyFor("2 seats, or 4?", []), "seats_or_4");
  assert.equal(fieldKeyFor("रंग", []), "question");
  assert.equal(fieldKeyFor("City", []), "city_2", "the order form already asks for the city, so that name is never given out");
  assert.match(fieldKeyFor("A very long question that goes on and on about the finish of the piece", []), /^[a-z][a-z0-9_]{0,39}$/);
});

/* -------------------------------------------------------------------------- */
/* Drafts, publishing and the two-editors guard.                               */
/* -------------------------------------------------------------------------- */

test("a saved draft changes nothing that visitors see", async () => {
  const { db, owner, helper } = await studio();
  const before = await loadCatalogue(db);

  const loaded = await open(db, helper, "DP001");
  assert.deepEqual([loaded.status, loaded.version, loaded.draft], ["published", 1, undefined]);
  assert.equal(loaded.published.name.en, "River Channel");
  assert.equal(loaded.published.fields.length, 10);
  assert.deepEqual(loaded.published.images.map((image) => image.role), ["gallery", "scene", "gallery"]);
  assert.ok(loaded.published.images.every((image) => loaded.pictures[image.mediaId]?.src?.startsWith("/media/")), "every picture can be shown");
  assert.ok(draftDocSchema.safeParse(loaded.published).success, "what is published can be saved again as a draft");

  const doc: ProductDoc = {
    ...loaded.published,
    name: { en: "Renamed in a draft" },
    priceInr: 99_000,
    images: loaded.published.images.slice(0, 1),
    fields: [],
    variants: [
      { id: "new-1", name: { en: "Large" }, priceInr: null, active: true },
      { id: "new-2", name: { en: "No longer made" }, priceInr: null, active: false },
    ],
  };
  assert.deepEqual(await saveProductDraft(db, helper, "DP001", loaded.version, doc, minute(1)), { ok: true, version: 2 });
  assert.deepEqual(await loadCatalogue(db), before, "the website is as it was");
  const send = neonConfig.fetchFunction;
  const answers: string[] = [];
  neonConfig.fetchFunction = async (address: unknown, init?: { body?: unknown }) => {
    const answer: Response = await send(address, init);
    answers.push(await answer.clone().text());
    return answer;
  };
  await loadCatalogue(db);
  neonConfig.fetchFunction = send;
  assert.ok(answers.length > 0 && !answers.some((answer) => answer.includes("Renamed in a draft")), "nor does its text leave the database for them");

  const withDraft = await open(db, owner, "DP001");
  assert.deepEqual(withDraft.draft, { doc, savedBy: { id: helper.id, name: "Helper" }, savedAt: minute(1).toISOString() });
  assert.deepEqual(withDraft.published, loaded.published);
  const row = (await listStudioProducts(db, owner)).find((item) => item.id === "DP001");
  assert.ok(row);
  assert.deepEqual(
    [row.name, row.material, row.status, row.hasDraft, row.draftBy, row.priceInr, row.categoryName, row.collectionName, row.image?.src],
    ["River Channel", "Live-edge timber · pigmented resin · metal base", "published", true, "Helper", null, "Tables", "Furniture and spatial art", "/media/product-hero-001-4x5.webp"],
    "the list shows what is published, and that a draft is waiting",
  );

  // The preview is the draft, drawn as the public page would draw it.
  assert.ok(withDraft.draft);
  const preview = productFromDoc("DP001", withDraft.draft.doc, withDraft.pictures, await listTaxonomy(db, helper), "en");
  assert.deepEqual(
    [preview.name, preview.priceInr, preview.images.length, preview.fields.length, preview.category.slug, preview.collection.slug],
    ["Renamed in a draft", 99_000, 1, 0, "tables", "furniture-and-spatial-art"],
  );
  assert.deepEqual(preview.variants, [{ id: "new-1", name: "Large", priceInr: undefined }], "a variant that is switched off is not offered");
  assert.ok(preview.images[0].visualization, "a design visualization stays marked as one");

  assert.deepEqual(await discardProductDraft(db, helper, "DP001", 2, minute(2)), { ok: true, version: 3 });
  assert.equal((await open(db, owner, "DP001")).draft, undefined);
  assert.deepEqual(await loadCatalogue(db), before);
  assert.equal((await db.select().from(revisions)).length, 0, "nothing was published, so there is no history yet");
});

test("publishing applies every part of the document", async () => {
  const { db, owner } = await studio();
  const loaded = await open(db, owner, "DP001");
  const consoles = (await listTaxonomy(db, owner)).flatMap((collection) => collection.categories).find((category) => category.slug === "consoles");
  assert.ok(consoles);
  const [hero, scene, detail] = loaded.published.images;
  const doc: ProductDoc = {
    slug: "river-channel",
    categoryId: consoles.id,
    name: { en: "River Channel Table", hi: "नदी मेज़" },
    subtitle: { en: "A long table with a resin river" },
    story: { en: "Poured in three layers over a week." },
    material: { en: "Walnut and resin" },
    dimensions: { en: "180 x 90 cm", gu: "૧૮૦ x ૯૦ સેમી" },
    priceInr: 145_000,
    deliveryDays: 35,
    featured: true,
    sortOrder: 7,
    variants: [
      { id: "new-1", name: { en: "Six seats" }, priceInr: 145_000, active: true },
      { id: "new-2", name: { en: "Eight seats", gu: "આઠ બેઠક" }, priceInr: null, active: true },
      { id: "new-3", name: { en: "Ten seats" }, priceInr: 210_000, active: false },
    ],
    // The detail picture leads with a new description, the room scene follows, the old main picture is gone.
    images: [{ ...detail, alt: { en: "The resin river seen from above", hi: "ऊपर से नदी" } }, scene],
    fields: [
      { key: "room", type: "text", label: { en: "Which room is it for?" }, hint: { en: "Dining room, office, hall" }, options: [], required: true, maxLength: 120 },
      { key: "edge", type: "select", label: { en: "Edge", hi: "किनारा" }, options: [{ value: "live", label: { en: "Live edge" } }, { value: "straight", label: { en: "Straight edge" } }], required: true },
      { key: "edge_notes", type: "text", label: { en: "Tell us about the edge" }, options: [], required: false, visibleWhen: { field: "edge", value: "live" } },
      { key: "quantity", type: "number", label: { en: "How many?" }, options: [], required: true, min: 1, max: 20 },
    ],
  };
  const saved = await saveProductDraft(db, owner, "DP001", 1, doc, minute(1));
  assert.ok(saved.ok);
  const result = await publishProduct(db, owner, "DP001", saved.version, minute(2));
  assert.deepEqual(result, {
    ok: true,
    version: 3,
    changed: ["Name", "Subtitle", "Story", "Material", "Size", "Category", "Price", "Delivery days", "Featured", "Order in lists", "Variants", "Pictures", "Order questions", "Translations"],
    // For the activity line of the picture, which other places may show too.
    described: [{ mediaId: detail.mediaId, alt: { en: "The resin river seen from above", hi: "ऊपर से नदी" } }],
  });

  // In Studio: no draft is left, and what is published is the document, with lasting ids for the new variants.
  const after = await open(db, owner, "DP001");
  assert.deepEqual([after.status, after.version, after.draft, after.updatedAt.getTime()], ["published", 3, undefined, minute(2).getTime()]);
  assert.deepEqual(after.publishedAt, loaded.publishedAt, "the day it first went public is kept");
  assert.ok(after.published.variants.every((variant) => isUuid(variant.id)), "whatever id the browser sent, a new variant gets one from the server");
  assert.deepEqual(withoutLibrary({ ...after.published, variants: after.published.variants.map((variant, index) => ({ ...variant, id: doc.variants[index].id })) }), withoutLibrary(doc));

  // On the website.
  const catalogue = await loadCatalogue(db);
  const shown = catalogue.find((product) => product.id === "DP001");
  assert.ok(shown);
  assert.equal(catalogue.indexOf(shown), 6, "it moved to its new place in the order");
  assert.deepEqual(
    plain({ ...shown, images: shown.images.map((image) => ({ src: image.src, alt: image.alt, role: image.role })), variants: shown.variants.map((variant) => ({ name: variant.name, priceInr: variant.priceInr })) }),
    {
      id: "DP001",
      slug: "river-channel",
      name: doc.name,
      subtitle: doc.subtitle,
      story: doc.story,
      material: doc.material,
      dimensions: doc.dimensions,
      category: { slug: "consoles", name: { en: "Consoles" }, sortOrder: 1 },
      collection: { slug: "furniture-and-spatial-art", name: { en: "Furniture and spatial art" }, sortOrder: 0 },
      images: [
        { src: "/media/generated/dp001-matching-detail-4x5.webp", alt: { en: "The resin river seen from above", hi: "ऊपर से नदी" }, role: "gallery" },
        { src: "/media/product-scene-001-16x9.webp", alt: scene.alt, role: "scene" },
      ],
      fields: doc.fields,
      variants: [{ name: { en: "Six seats" }, priceInr: 145_000 }, { name: { en: "Eight seats", gu: "આઠ બેઠક" } }],
      priceInr: 145_000,
      deliveryDays: 35,
      featured: true,
    },
  );

  // A picture's description is kept with the picture in the library; a picture taken off the product stays in the library.
  const [described] = await db.select({ alt: media.alt }).from(media).where(eq(media.id, detail.mediaId));
  assert.deepEqual(described.alt, { en: "The resin river seen from above", hi: "ऊपर से नदी" });
  assert.equal((await db.select().from(media).where(eq(media.id, hero.mediaId))).length, 1);

  // Publishing again with nothing new is not a change.
  assert.deepEqual(await publishProduct(db, owner, "DP001", 3, minute(3)), { ok: true, version: 3, changed: [] });
  assert.equal((await listRevisions(db, owner, "DP001")).length, 2);
});

test("only the owner publishes, hides and shows again", async () => {
  const { db, owner, helper } = await studio();
  const loaded = await open(db, helper, "DP001");
  const saved = await saveProductDraft(db, helper, "DP001", 1, { ...loaded.published, name: { en: "The helper's wording" } });
  assert.ok(saved.ok, "staff may save drafts");
  assert.deepEqual(await publishProduct(db, helper, "DP001", saved.version), { ok: false, reason: "forbidden" });
  assert.equal(await setProductStatus(db, helper, ["DP001"], "hidden"), "forbidden");
  assert.equal((await onSite(db, "DP001"))?.name.en, "River Channel");
  assert.equal((await open(db, owner, "DP001")).version, saved.version, "a refused publish leaves the product alone");

  const { categoryId } = loaded.published;
  assert.deepEqual(
    await setProductStatus(db, owner, ["DP002", "DP001", "NOPE"], "hidden", minute(1)),
    [{ id: "DP001", name: "River Channel", categoryId }, { id: "DP002", name: "Stillwater", categoryId }],
    "the products that changed are named, for the activity log",
  );
  const catalogue = await loadCatalogue(db);
  assert.equal(catalogue.length, 118);
  assert.ok(!catalogue.some((product) => product.id === "DP001" || product.id === "DP002"));
  assert.deepEqual(await setProductStatus(db, owner, ["DP001"], "hidden"), [], "it is hidden already");
  assert.deepEqual(await setProductStatus(db, owner, [], "hidden"), []);
  const hidden = await open(db, owner, "DP001");
  assert.deepEqual([hidden.status, hidden.version], ["hidden", saved.version + 1], "a change of status counts as a save");
  assert.equal(hidden.draft?.doc.name.en, "The helper's wording", "hiding leaves the draft alone");

  assert.deepEqual(changedIds(await setProductStatus(db, owner, ["DP001", "DP002"], "published")), ["DP001", "DP002"]);
  assert.equal((await onSite(db, "DP001"))?.name.en, "River Channel", "showing again never applies a draft");
  assert.equal((await open(db, owner, "DP001")).draft?.doc.name.en, "The helper's wording");
  assert.equal((await loadCatalogue(db)).length, 120);

  // A product that was never published is not put on the website this way.
  assert.deepEqual(await createProduct(db, helper, { id: "DP900", name: "Not ready", categoryId: loaded.published.categoryId }), { ok: true, id: "DP900" });
  assert.deepEqual(await setProductStatus(db, owner, ["DP900"], "published"), []);
  assert.deepEqual(await setProductStatus(db, owner, ["DP900"], "hidden"), []);
  assert.equal((await open(db, owner, "DP900")).status, "draft");
  assert.equal(await onSite(db, "DP900"), undefined);
});

test("the second of two editors is told who saved first, and when", async () => {
  const { db, owner, helper } = await studio();
  const loaded = await open(db, owner, "DP013"); // Both open the product at version 1.
  const mine: ProductDoc = { ...loaded.published, name: { en: "The owner's name" } };
  const theirs: ProductDoc = { ...loaded.published, name: { en: "The helper's name" } };
  const draftName = async () => (await open(db, owner, "DP013")).draft?.doc.name.en;

  assert.deepEqual(await saveProductDraft(db, helper, "DP013", 1, theirs, minute(1)), { ok: true, version: 2 });
  const refused = { ok: false, reason: "conflict", version: 2, by: "Helper", at: minute(1).toISOString() };
  assert.deepEqual(await saveProductDraft(db, owner, "DP013", 1, mine, minute(2)), refused);
  assert.deepEqual(await discardProductDraft(db, owner, "DP013", 1, minute(2)), refused);
  assert.deepEqual(await publishProduct(db, owner, "DP013", 1, minute(2)), refused, "publishing never overwrites someone else's save");
  assert.equal(await draftName(), "The helper's name", "a refused save writes nothing");
  assert.equal((await onSite(db, "DP013"))?.name.en, "Shallow Basin");

  // "Save mine anyway" sends the version the warning named, so it replaces that save.
  assert.deepEqual(await saveProductDraft(db, owner, "DP013", 2, mine, minute(3)), { ok: true, version: 3 });
  assert.equal(await draftName(), "The owner's name");
  assert.deepEqual(await saveProductDraft(db, helper, "DP013", 2, theirs, minute(4)), { ok: false, reason: "conflict", version: 3, by: "Owner", at: minute(3).toISOString() });

  // After a publish there is no draft: the name comes from the history.
  assert.deepEqual(await publishProduct(db, owner, "DP013", 3, minute(5)), { ok: true, version: 4, changed: ["Name"] });
  assert.deepEqual(await saveProductDraft(db, helper, "DP013", 3, theirs, minute(6)), { ok: false, reason: "conflict", version: 4, by: "Owner", at: minute(5).toISOString() });

  // A change that leaves no name behind is reported as it is, never under the name of an earlier save.
  assert.deepEqual(changedIds(await setProductStatus(db, owner, ["DP013"], "hidden", minute(7))), ["DP013"]);
  assert.deepEqual(await saveProductDraft(db, helper, "DP013", 4, theirs, minute(8)), { ok: false, reason: "conflict", version: 5, by: "someone", at: minute(7).toISOString() });
  assert.deepEqual(await saveProductDraft(db, helper, "DP013", 5, theirs, minute(9)), { ok: true, version: 6 }, "with the current version the save goes through");

  // Told of version 7, the owner presses "Save mine anyway", but the helper has saved once more: that newer work is not lost, and the warning comes again.
  assert.deepEqual(await saveProductDraft(db, helper, "DP013", 6, { ...theirs, name: { en: "The helper's first go" } }, minute(10)), { ok: true, version: 7 });
  assert.deepEqual(await saveProductDraft(db, owner, "DP013", 6, mine, minute(11)), { ok: false, reason: "conflict", version: 7, by: "Helper", at: minute(10).toISOString() });
  assert.deepEqual(await saveProductDraft(db, helper, "DP013", 7, { ...theirs, name: { en: "The helper's second go" } }, minute(12)), { ok: true, version: 8 });
  assert.deepEqual(await saveProductDraft(db, owner, "DP013", 7, mine, minute(13)), { ok: false, reason: "conflict", version: 8, by: "Helper", at: minute(12).toISOString() });
  assert.equal(await draftName(), "The helper's second go");

  const unknown = { ok: false, reason: "unknown" };
  assert.deepEqual(await saveProductDraft(db, owner, "NOPE", 1, mine), unknown);
  assert.deepEqual(await discardProductDraft(db, owner, "NOPE", 1), unknown);
  assert.deepEqual(await publishProduct(db, owner, "NOPE", 1), unknown);
  assert.equal(await getStudioProduct(db, owner, "NOPE"), undefined);
});

/** Everything a publish may write for a product, apart from the three columns every save changes. */
async function recordsOf(db: Database, id: string) {
  const [row] = await db.select().from(products).where(eq(products.id, id));
  return plain({
    product: { ...row, draft: null, version: 0, updatedAt: null },
    variants: await db.select().from(productVariants).orderBy(asc(productVariants.productId), asc(productVariants.sortOrder)),
    images: await db.select().from(productImages).where(eq(productImages.productId, id)).orderBy(asc(productImages.sortOrder)),
    fields: await db.select().from(productFields).where(eq(productFields.productId, id)).orderBy(asc(productFields.sortOrder)),
    library: await db.select({ id: media.id, alt: media.alt }).from(media).orderBy(asc(media.id)),
    history: await db.select().from(revisions).orderBy(asc(revisions.createdAt), asc(revisions.id)),
    redirects: await db.select().from(redirects).orderBy(asc(redirects.fromPath)),
  });
}

test("a publish that loses the race to another save changes nothing at all", async () => {
  const { db, owner, helper } = await studio();
  // A product that already has a variant and a history, so there is something of every kind to lose.
  const start = await open(db, owner, "DP035");
  const first = await publish(db, owner, "DP035", { ...start.published, variants: [{ id: "new-1", name: { en: "Narrow" }, priceInr: 60_000, active: true }] }, minute(1));

  // The owner's draft changes every part: text, address, price, variants, pictures and questions.
  const draft: ProductDoc = {
    ...first.published,
    slug: "narrow-span-console",
    name: { en: "Changed by the owner" },
    priceInr: 75_000,
    variants: [{ id: "new-2", name: { en: "Wide" }, priceInr: null, active: true }],
    images: [...first.published.images].reverse().map((image) => ({ ...image, alt: { en: "A new description" } })),
    fields: [],
  };
  const saved = await saveProductDraft(db, owner, "DP035", first.version, draft, minute(2));
  assert.ok(saved.ok);
  const before = await recordsOf(db, "DP035");

  // The helper's save arrives after the owner's publish has read the product, just before it writes.
  let sneaked: unknown;
  const send = neonConfig.fetchFunction;
  neonConfig.fetchFunction = async (address: unknown, init?: { body?: unknown }) => {
    if (String(init?.body).includes("for update")) {
      neonConfig.fetchFunction = send;
      sneaked = await saveProductDraft(db, helper, "DP035", saved.version, { ...draft, name: { en: "The helper got there first" } }, minute(3));
    }
    return send(address, init);
  };
  const result = await publishProduct(db, owner, "DP035", saved.version, minute(4));
  assert.equal(neonConfig.fetchFunction, send, "the publish reached the point where it writes");
  assert.deepEqual(sneaked, { ok: true, version: saved.version + 1 });
  assert.deepEqual(result, { ok: false, reason: "conflict", version: saved.version + 1, by: "Helper", at: minute(3).toISOString() });

  assert.deepEqual(await recordsOf(db, "DP035"), before, "the product, its variants, pictures, questions, history and redirects are untouched");
  const after = await open(db, owner, "DP035");
  assert.equal(after.draft?.doc.name.en, "The helper got there first", "the helper's draft is the one that is kept");
  assert.equal((await onSite(db, "DP035"))?.slug, "narrow-span");

  // With the current version the same publish goes through.
  const again = await publishProduct(db, owner, "DP035", after.version, minute(5));
  assert.ok(again.ok);
  assert.equal((await onSite(db, "DP035"))?.slug, "narrow-span-console");
});

test("the database also has its say before a publish", async () => {
  const { db, owner } = await studio();
  const loaded = await open(db, owner, "DP001");
  const before = await recordsOf(db, "DP001");
  /** What stops a publish of the product with this change made to it. */
  const stops = async (change: Partial<ProductDoc>) => {
    const { version } = await open(db, owner, "DP001");
    const saved = await saveProductDraft(db, owner, "DP001", version, { ...loaded.published, ...change });
    assert.ok(saved.ok);
    const result = await publishProduct(db, owner, "DP001", saved.version);
    assert.ok(!result.ok && result.reason === "invalid", JSON.stringify(result));
    return result.problems;
  };

  assert.deepEqual(await stops({ slug: "shallow-basin" }), ['Another product already uses the address "shallow-basin". Choose a different address.']);
  assert.deepEqual(await stops({ categoryId: randomUUID() }), ["Choose a category."]);
  const missing = { mediaId: randomUUID(), role: "gallery" as const, alt: { en: "Not in the library" } };
  assert.deepEqual(await stops({ images: [...loaded.published.images, missing] }), ["Picture 4 is no longer in the library. Remove it from the product."]);
  assert.equal((await stops({ name: { en: "" }, slug: "shallow-basin", images: [missing] })).length, 3, "what the document lacks and what the database knows are listed together");

  assert.deepEqual(await recordsOf(db, "DP001"), before, "a refused publish writes nothing");
  assert.equal((await open(db, owner, "DP001")).status, "published");
});

test("a publish copes with a hidden product, an address taken at the last moment and a draft it cannot read", async () => {
  const { db, owner, helper } = await studio();

  // A hidden product with no draft is published as it is: it is shown again, and the history has nothing to add.
  assert.deepEqual(changedIds(await setProductStatus(db, owner, ["DP002"], "hidden", minute(1))), ["DP002"]);
  assert.equal(await onSite(db, "DP002"), undefined);
  assert.deepEqual(await publishProduct(db, owner, "DP002", 2, minute(2)), { ok: true, version: 3, changed: [] });
  assert.ok(await onSite(db, "DP002"));
  assert.deepEqual(await listRevisions(db, owner, "DP002"), []);

  // Another product takes the address after the checks, just before the write: the publish is refused whole.
  const table = await open(db, owner, "DP001");
  const saved = await saveProductDraft(db, owner, "DP001", table.version, { ...table.published, slug: "river-table", name: { en: "River table" } });
  assert.ok(saved.ok);
  const before = await recordsOf(db, "DP001");
  const send = neonConfig.fetchFunction;
  neonConfig.fetchFunction = async (address: unknown, init?: { body?: unknown }) => {
    if (String(init?.body).includes("for update")) {
      neonConfig.fetchFunction = send;
      await db.update(products).set({ slug: "river-table" }).where(eq(products.id, "DP013"));
    }
    return send(address, init);
  };
  assert.deepEqual(await publishProduct(db, owner, "DP001", saved.version), { ok: false, reason: "invalid", problems: ['Another product already uses the address "river-table". Choose a different address.'] });
  assert.equal(neonConfig.fetchFunction, send);
  assert.deepEqual(await recordsOf(db, "DP001"), before);
  assert.equal((await open(db, owner, "DP001")).draft?.doc.slug, "river-table", "the draft is still there to be corrected");

  // A draft that does not fit the document (written by hand, or by older code) is never published.
  await db.update(products).set({ draft: { doc: { name: "Just a name" }, savedBy: { id: helper.id, name: "Helper" }, savedAt: minute(3).toISOString() } }).where(eq(products.id, "DP035"));
  const broken = await open(db, owner, "DP035");
  assert.equal(broken.draft, undefined);
  const row = (await listStudioProducts(db, owner)).find((item) => item.id === "DP035");
  assert.deepEqual([row?.hasDraft, row?.draftBy], [true, undefined]);
  const refused = await publishProduct(db, owner, "DP035", broken.version);
  assert.ok(!refused.ok && refused.reason === "invalid" && /cannot be read/.test(refused.problems[0]));
  assert.equal((await onSite(db, "DP035"))?.name.en, "Narrow Span");
  // Saving again puts a good draft in its place.
  assert.ok((await saveProductDraft(db, owner, "DP035", broken.version, { ...broken.published, name: { en: "Narrow Span console" } })).ok);
  assert.equal((await open(db, owner, "DP035")).draft?.doc.name.en, "Narrow Span console");
});

test("a variant keeps its id, and another product's variant is never taken over", async () => {
  const { db, owner } = await studio();
  const table = await open(db, owner, "DP001");
  const first = await publish(db, owner, "DP001", {
    ...table.published,
    variants: [
      { id: "new-1", name: { en: "Six seats" }, priceInr: 120_000, active: true },
      { id: "new-2", name: { en: "Eight seats" }, priceInr: null, active: true },
    ],
  });
  const [six, eight] = first.published.variants;
  assert.ok(isUuid(six.id) && isUuid(eight.id) && six.id !== eight.id);

  const basin = await open(db, owner, "DP013");
  const other = await publish(db, owner, "DP013", { ...basin.published, variants: [{ id: "new-1", name: { en: "Round" }, priceInr: 80_000, active: true }] });
  const [round] = other.published.variants;

  // Reordered, renamed, one switched off, and an entry that names the other product's variant.
  const second = await publish(db, owner, "DP001", {
    ...first.published,
    variants: [{ ...eight, name: { en: "Eight seats, extended" } }, { ...six, active: false }, { id: round.id, name: { en: "Claimed" }, priceInr: 5_000, active: true }],
  });
  const [, , claimed] = second.published.variants;
  assert.deepEqual(second.published.variants.slice(0, 2), [{ ...eight, name: { en: "Eight seats, extended" } }, { ...six, active: false }], "the same variants, with the same ids");
  assert.ok(isUuid(claimed.id) && claimed.id !== round.id, "an id that belongs to another product is not used");
  assert.deepEqual((await open(db, owner, "DP013")).published.variants, [round], "and the other product's variant is untouched");
  assert.deepEqual((await onSite(db, "DP001"))?.variants.map((variant) => [variant.id, variant.name.en]), [[eight.id, "Eight seats, extended"], [claimed.id, "Claimed"]]);

  // A variant taken out of the document is removed; the rest stay as they are.
  const third = await publish(db, owner, "DP001", { ...second.published, variants: [second.published.variants[0]] });
  assert.deepEqual(third.published.variants, [{ ...eight, name: { en: "Eight seats, extended" } }]);
  assert.deepEqual((await db.select({ id: productVariants.id }).from(productVariants).orderBy(asc(productVariants.productId))).map((row) => row.id), [eight.id, round.id]);
});

test("a changed address leaves the old one leading to the new", async () => {
  // Never as a permanent redirect: a browser keeps those, and putting an old address back would then send its visitor round in a circle.
  const { db, owner } = await studio();
  const leads = async () => Object.fromEntries((await db.select().from(redirects)).map((row) => [row.fromPath, [row.toPath, row.permanent]]));
  const table = (await open(db, owner, "DP001")).published;

  await publish(db, owner, "DP001", { ...table, slug: "river-table" });
  assert.deepEqual(await leads(), { "/shop/river-channel": ["/shop/river-table", false] });
  assert.equal((await onSite(db, "DP001"))?.slug, "river-table");

  // A second change: every earlier address leads straight to the newest one.
  await publish(db, owner, "DP001", { ...table, slug: "river-dining-table" });
  assert.deepEqual(await leads(), { "/shop/river-channel": ["/shop/river-dining-table", false], "/shop/river-table": ["/shop/river-dining-table", false] });

  // Back to the first address: nothing may lead away from the address a product is published at.
  await publish(db, owner, "DP001", { ...table, slug: "river-channel" });
  assert.deepEqual(await leads(), { "/shop/river-table": ["/shop/river-channel", false], "/shop/river-dining-table": ["/shop/river-channel", false] });

  // Another product takes one of the old addresses: the redirect from it goes, its own old address is kept.
  const basin = (await open(db, owner, "DP013")).published;
  await publish(db, owner, "DP013", { ...basin, slug: "river-table" });
  assert.deepEqual(await leads(), { "/shop/river-dining-table": ["/shop/river-channel", false], "/shop/shallow-basin": ["/shop/river-table", false] });
  assert.deepEqual(
    await loadMovedAddresses(db),
    { "/shop/river-dining-table": { to: "/shop/river-channel", permanent: false }, "/shop/shallow-basin": { to: "/shop/river-table", permanent: false } },
    "the website is told where each old address leads",
  );

  // An order form that was open since before the change still finds its product, and never another one.
  const [catalogue, moved] = [await loadCatalogue(db), await loadMovedAddresses(db)];
  const found = (slug: string) => findProduct(catalogue, moved, slug)?.id;
  assert.deepEqual([found("river-channel"), found("river-dining-table"), found("river-table"), found("shallow-basin")], ["DP001", "DP001", "DP013", "DP013"]);
  assert.equal(found("never-an-address"), undefined);

  // A product that was never public has no old address to keep.
  assert.deepEqual(await createProduct(db, owner, { id: "DP900", name: "Tide bowl", categoryId: table.categoryId }), { ok: true, id: "DP900" });
  const bowl = await open(db, owner, "DP900");
  assert.equal(bowl.published.slug, "tide-bowl");
  await publish(db, owner, "DP900", { ...complete, categoryId: table.categoryId, slug: "tide-bowl-large", name: { en: "Tide bowl" }, images: table.images.slice(0, 1) });
  assert.equal((await onSite(db, "DP900"))?.slug, "tide-bowl-large");
  assert.equal(Object.keys(await leads()).length, 2);
});

test("the history keeps the starting version, shows the latest 20 and can bring one back", async () => {
  const { db, owner, helper } = await studio();
  const original = await onSite(db, "DP001");
  const loaded = await open(db, owner, "DP001");
  assert.deepEqual(await listRevisions(db, owner, "DP001"), []);

  await publish(db, owner, "DP001", { ...loaded.published, name: { en: "Version 1" }, priceInr: 50_000 }, minute(1));
  const history = await listRevisions(db, helper, "DP001");
  assert.deepEqual(history.map((line) => [line.staffName, line.changed]), [["Owner", ["Name", "Price"]], ["", ["Original"]]], "the first change also keeps what was there before");
  assert.equal(history[0].createdAt.getTime(), minute(1).getTime());
  assert.ok(history[1].createdAt < history[0].createdAt);

  // The helper brings the starting version back as a draft. Nothing is published until the owner does it.
  const { version } = await open(db, helper, "DP001");
  assert.deepEqual(await restoreRevision(db, helper, "DP001", history[1].id, version, minute(2)), { ok: true, version: version + 1 });
  assert.equal((await onSite(db, "DP001"))?.name.en, "Version 1");
  const { draft } = await open(db, owner, "DP001");
  assert.deepEqual(draft, { doc: loaded.published, savedBy: { id: helper.id, name: "Helper" }, savedAt: minute(2).toISOString() });
  assert.deepEqual(await publishProduct(db, owner, "DP001", version + 1, minute(3)), { ok: true, version: version + 2, changed: ["Name", "Price"] });
  assert.deepEqual(await onSite(db, "DP001"), original, "the product is exactly as it started");

  const unknown = { ok: false, reason: "unknown" };
  assert.deepEqual(await restoreRevision(db, owner, "DP001", randomUUID(), version + 2), unknown);
  assert.deepEqual(await restoreRevision(db, owner, "DP001", "not-an-id", version + 2), unknown);
  assert.deepEqual(await restoreRevision(db, owner, "DP013", history[1].id, 1), unknown, "a version of another product is not offered");
  const stale = await restoreRevision(db, owner, "DP001", history[1].id, version);
  assert.ok(!stale.ok && stale.reason === "conflict" && stale.by === "Owner");

  // Twenty more publishes: the list shows the latest 20, and nothing older is deleted.
  for (let count = 2; count <= 21; count += 1) await publish(db, owner, "DP001", { ...loaded.published, name: { en: `Version ${count}` } }, minute(10 + count));
  const latest = await listRevisions(db, owner, "DP001");
  assert.equal(latest.length, 20);
  assert.deepEqual(latest.map((line) => line.createdAt.getTime()), Array.from({ length: 20 }, (_, index) => minute(31 - index).getTime()), "newest first");
  assert.ok(latest.every((line) => line.staffName === "Owner" && line.changed.join() === "Name"));
  assert.equal((await db.select({ id: revisions.id }).from(revisions).where(eq(revisions.entityId, "DP001"))).length, 23);
  assert.deepEqual(await listRevisions(db, owner, "DP013"), [], "each product has its own history");
});

test("a draft that has waited does not bring an old picture description back", async () => {
  const { db, owner, helper } = await studio();
  const alt = async (mediaId: string) => (await db.select({ alt: media.alt }).from(media).where(eq(media.id, mediaId)))[0].alt.en;
  const table = (await open(db, owner, "DP001")).published;
  const [shared] = table.images;

  // The helper's draft of DP001 changes only the price. Then the owner publishes DP013 with the same picture and a better description.
  assert.ok((await saveProductDraft(db, helper, "DP001", 1, { ...table, priceInr: 99_000 }, minute(1))).ok);
  const basin = (await open(db, owner, "DP013")).published;
  await publish(db, owner, "DP013", { ...basin, images: [...basin.images, { ...shared, alt: { en: "A better description" } }] }, minute(2));
  assert.equal(await alt(shared.mediaId), "A better description");

  // The waiting draft is opened, and saved again by a page that was open since before, and published: the newer description stays.
  const waiting = await open(db, owner, "DP001");
  assert.equal(waiting.draft?.doc.images[0].alt.en, "A better description", "the editor shows what the library says now");
  assert.ok((await saveProductDraft(db, helper, "DP001", waiting.version, { ...table, priceInr: 98_000 }, minute(3))).ok);
  const result = await publishProduct(db, owner, "DP001", waiting.version + 1, minute(4));
  assert.deepEqual(result, { ok: true, version: waiting.version + 2, changed: ["Price"] }, "and the history does not call it a change of the pictures");
  assert.equal(await alt(shared.mediaId), "A better description");
  assert.equal((await onSite(db, "DP001"))?.images[0].alt.en, "A better description");

  // A picture that had no description when the draft took it can be published once the library has one.
  await db.update(media).set({ alt: { en: "" } }).where(eq(media.id, shared.mediaId));
  const bare = await open(db, owner, "DP001");
  const undescribed = await saveProductDraft(db, helper, "DP001", bare.version, { ...bare.published, priceInr: 97_000 }, minute(4));
  assert.ok(undescribed.ok);
  const refused = await publishProduct(db, owner, "DP001", undescribed.version, minute(4));
  assert.ok(!refused.ok && refused.reason === "invalid" && /Picture 1 needs a description/.test(refused.problems.join()));
  await db.update(media).set({ alt: { en: "Described in the library" } }).where(eq(media.id, shared.mediaId));
  assert.ok((await publishProduct(db, owner, "DP001", undescribed.version, minute(4))).ok);
  assert.equal((await onSite(db, "DP001"))?.images[0].alt.en, "Described in the library");

  // A description written in the draft is published, whatever the library says by then.
  const now = (await open(db, owner, "DP001")).published;
  const written = { ...now, images: now.images.map((image, index) => (index === 0 ? { ...image, alt: { en: "Written for this product" } } : image)) };
  await publish(db, owner, "DP001", written, minute(5));
  assert.equal(await alt(shared.mediaId), "Written for this product");

  // Bringing an earlier version back is a wish for its descriptions too.
  const original = (await listRevisions(db, owner, "DP001")).at(-1);
  const { version } = await open(db, owner, "DP001");
  assert.ok(original && (await restoreRevision(db, owner, "DP001", original.id, version, minute(6))).ok);
  assert.ok((await publishProduct(db, owner, "DP001", version + 1, minute(7))).ok);
  assert.equal(await alt(shared.mediaId), "A better description", "as it was before the owner wrote another");
});

test("a description changed in the draft and in the library meanwhile waits until the owner has chosen one", async () => {
  const { db, owner, helper } = await studio();
  const loaded = await open(db, helper, "DP001");
  const [hero] = loaded.published.images;
  const library = async () => (await db.select({ alt: media.alt }).from(media).where(eq(media.id, hero.mediaId)))[0].alt;
  const inLibrary = (alt: { en: string; hi?: string }) => updateMedia(db, owner, hero.mediaId, { alt, caption: null, focalX: 50, focalY: 50 });
  const withHero = (change: Partial<ProductDoc["images"][number]>): ProductDoc => ({ ...loaded.published, images: loaded.published.images.map((image, index) => (index === 0 ? { ...image, ...change } : image)) });

  // Monday: the helper suggests other words in a draft. Tuesday: the owner puts the picture right in the library. Wednesday: the owner publishes.
  const suggested = { en: "The helper's words" };
  const right = { en: "The owner's words", hi: "मालिक के शब्द" };
  const draft = await saveProductDraft(db, helper, "DP001", loaded.version, withHero({ alt: suggested }));
  assert.ok(draft.ok && (await inLibrary(right)).ok);
  const refused = await publishProduct(db, owner, "DP001", draft.version);
  assert.ok(!refused.ok && refused.reason === "invalid");
  assert.match(refused.problems.join(), /^Picture 1: its description was changed in the library .* now says "The owner's words"/);
  assert.deepEqual([await library(), (await open(db, owner, "DP001")).version], [right, draft.version], "nothing was written");

  // The editor is given both, and knows that somebody has to choose.
  const opened = await open(db, owner, "DP001");
  const waiting = opened.draft?.doc.images[0];
  assert.ok(waiting);
  assert.deepEqual([waiting.alt, opened.pictures[hero.mediaId].alt], [suggested, right]);
  assert.ok(describedTwice(waiting, right));
  assert.ok(!describedTwice({ alt: suggested, libraryAlt: hero.alt }, hero.alt), "the library has not changed");
  assert.ok(!describedTwice({ alt: hero.alt, libraryAlt: hero.alt }, right), "the draft has not: it follows the library");
  assert.ok(!describedTwice({ alt: right, libraryAlt: hero.alt }, right), "both say the same by now");

  // Choosing either one is enough.
  const kept = await saveProductDraft(db, owner, "DP001", draft.version, withHero({ alt: right, libraryAlt: right }));
  assert.ok(kept.ok);
  const published = await publishProduct(db, owner, "DP001", kept.version);
  assert.ok(published.ok && !published.described);
  assert.deepEqual(await library(), right);
  const mine = await saveProductDraft(db, owner, "DP001", published.version, withHero({ alt: suggested, libraryAlt: right }));
  assert.ok(mine.ok);
  const over = await publishProduct(db, owner, "DP001", mine.version);
  assert.ok(over.ok);
  assert.deepEqual([over.described, await library()], [[{ mediaId: hero.mediaId, alt: suggested }], suggested]);

  // An earlier version that is brought back counts as written at that moment, so a later change in the library is not lost either.
  const [, earlier] = await listRevisions(db, owner, "DP001");
  const restored = await restoreRevision(db, owner, "DP001", earlier.id, over.version);
  assert.ok(restored.ok && (await inLibrary({ en: "Words of today" })).ok);
  const late = await publishProduct(db, owner, "DP001", restored.version);
  assert.ok(!late.ok && late.reason === "invalid" && /now says "Words of today"/.test(late.problems.join()));

  // And a change in the very moment of publishing stops it, with nothing written.
  const last = await saveProductDraft(db, owner, "DP001", restored.version, withHero({ alt: { en: "Written last" }, libraryAlt: { en: "Words of today" } }));
  assert.ok(last.ok);
  const send = neonConfig.fetchFunction;
  neonConfig.fetchFunction = async (address: unknown, init?: { body?: unknown }) => {
    if (String(init?.body).includes("for update")) {
      neonConfig.fetchFunction = send;
      await inLibrary({ en: "Words of this moment" });
    }
    return send(address, init);
  };
  const beaten = await publishProduct(db, owner, "DP001", last.version);
  assert.equal(neonConfig.fetchFunction, send, "the publish reached the point where it writes");
  assert.ok(!beaten.ok && beaten.reason === "invalid" && /changed in the library just now/.test(beaten.problems.join()));
  assert.deepEqual([await library(), (await open(db, owner, "DP001")).version], [{ en: "Words of this moment" }, last.version]);
});

test("text with characters the database refuses is saved without them, and a failed activity line does not undo a change", async () => {
  const { db, owner } = await studio();
  const table = (await open(db, owner, "DP001")).published;
  const parsed = draftDocSchema.parse({ ...table, name: { en: "River\0 Channel \uD83D" }, story: { en: "Poured 🌊\0" } });
  assert.ok((await saveProductDraft(db, owner, "DP001", 1, parsed)).ok);
  assert.deepEqual([(await open(db, owner, "DP001")).draft?.doc.name.en, (await open(db, owner, "DP001")).draft?.doc.story.en], ["River Channel", "Poured 🌊"]);

  const written = console.error;
  const errors: unknown[][] = [];
  console.error = (...said: unknown[]) => void errors.push(said);
  try {
    await db.execute("alter table activity_log rename to activity_log_away");
    await logActivity(db, owner, "product.publish", "Published River Channel");
  } finally {
    console.error = written;
  }
  assert.match(String(errors[0]?.[0]), /product\.publish could not be written/, "the server's own log says so");
});

/* -------------------------------------------------------------------------- */
/* New products, collections and categories, the picture library.              */
/* -------------------------------------------------------------------------- */

test("a new product starts as a draft that only Studio sees", async () => {
  const { db, owner, helper } = await studio();
  const tables = (await open(db, owner, "DP001")).published.categoryId;
  assert.equal(await nextProductReference(db), "DP121");

  assert.deepEqual(await createProduct(db, helper, { id: "DP121", name: "  Ocean tray ", categoryId: tables }), { ok: true, id: "DP121" });
  const created = await open(db, helper, "DP121");
  assert.deepEqual([created.status, created.version, created.publishedAt, created.draft], ["draft", 1, null, undefined]);
  assert.deepEqual(created.published, { ...complete, slug: "ocean-tray", categoryId: tables, subtitle: { en: "" }, story: { en: "" }, material: { en: "" }, dimensions: { en: "" }, sortOrder: 120, images: [] });
  assert.equal((await loadCatalogue(db)).length, 120, "visitors see nothing of it");
  assert.equal(await nextProductReference(db), "DP122");

  assert.deepEqual(await createProduct(db, owner, { id: "DP121", name: "Another", categoryId: tables }), { ok: false, reason: "idTaken" });
  assert.deepEqual(await createProduct(db, owner, { id: "DP001", name: "Another", categoryId: tables }), { ok: false, reason: "idTaken" });
  assert.deepEqual(await createProduct(db, owner, { id: "DP122", name: "Another", categoryId: randomUUID() }), { ok: false, reason: "category" });
  assert.deepEqual(await createProduct(db, owner, { id: "DP122", name: "Another", categoryId: "tables" }), { ok: false, reason: "category" });
  for (const id of ["dp122", "DP 122", "D", "-DP122", "DP122/../x", "X".repeat(21)]) assert.deepEqual(await createProduct(db, owner, { id, name: "Another", categoryId: tables }), { ok: false, reason: "reference" });

  // An address that is taken gets the reference added; a name with no letters uses the reference alone.
  assert.deepEqual(await createProduct(db, owner, { id: "DP122", name: "River Channel", categoryId: tables }), { ok: true, id: "DP122" });
  assert.equal((await open(db, owner, "DP122")).published.slug, "river-channel-dp122");
  assert.deepEqual(await createProduct(db, owner, { id: "GIFT-7", name: "नदी", categoryId: tables }), { ok: true, id: "GIFT-7" });
  assert.equal((await open(db, owner, "GIFT-7")).published.slug, "gift-7");
  assert.equal(await nextProductReference(db), "DP123", "other series do not count");
  // /shop/collection/... are pages of the site, so a product never gets that address.
  assert.deepEqual(await createProduct(db, owner, { id: "GIFT-8", name: "Collection", categoryId: tables }), { ok: true, id: "GIFT-8" });
  assert.equal((await open(db, owner, "GIFT-8")).published.slug, "collection-gift-8");

  // It cannot be published until it is complete, and the list shows it as its draft reads.
  const empty = await publishProduct(db, owner, "DP121", 1);
  assert.ok(!empty.ok && empty.reason === "invalid" && empty.problems.length === 5, JSON.stringify(empty));
  const picture = (await open(db, owner, "DP001")).published.images[0];
  const doc: ProductDoc = { ...complete, categoryId: tables, name: { en: "Ocean serving tray" }, priceInr: 4_500, featured: true, images: [{ ...picture, alt: { en: "A blue tray" } }] };
  const saved = await saveProductDraft(db, helper, "DP121", 1, doc);
  assert.ok(saved.ok);
  const row = (await listStudioProducts(db, helper)).find((item) => item.id === "DP121");
  assert.ok(row);
  assert.deepEqual(
    [row.name, row.material, row.status, row.hasDraft, row.priceInr, row.featured, row.categoryName, row.image],
    ["Ocean serving tray", "Resin and walnut", "draft", true, 4_500, true, "Tables", { src: "/media/product-hero-001-4x5.webp", alt: "A blue tray", visualization: true }],
  );
  assert.equal((await listStudioProducts(db, helper)).length, 124);

  assert.deepEqual(await publishProduct(db, owner, "DP121", saved.version, minute(1)), { ok: true, version: saved.version + 1, changed: ["First published"], described: [{ mediaId: picture.mediaId, alt: { en: "A blue tray" } }] });
  const shown = await onSite(db, "DP121");
  assert.deepEqual([shown?.name.en, shown?.priceInr, shown?.images.length], ["Ocean serving tray", 4_500, 1]);
  const published = await open(db, owner, "DP121");
  assert.deepEqual([published.status, published.publishedAt?.getTime()], ["published", minute(1).getTime()]);
  assert.deepEqual((await listRevisions(db, owner, "DP121")).map((line) => line.changed), [["First published"]], "a new product has no earlier version to keep");
});

/** A category and a collection as the owner's page shows them, which a save sends back with what was typed. */
async function shownCategory(db: Database, id: string): Promise<CategoryEntry> {
  const [{ name, collectionId, visible }] = await db.select().from(categories).where(eq(categories.id, id));
  return { name, collectionId, visible };
}
async function shownCollection(db: Database, id: string): Promise<CollectionEntry> {
  const [{ name, description, visible }] = await db.select().from(collections).where(eq(collections.id, id));
  return { name, description, visible };
}

test("hiding a category or a collection hides its products, and only the owner changes them", async () => {
  const { db, owner, helper } = await studio();
  const tree = await listTaxonomy(db, helper);
  assert.deepEqual(tree.map((collection) => [collection.slug, collection.visible, collection.categories.length]), [["furniture-and-spatial-art", true, 4], ["memory-art", true, 6], ["personal-art-and-gifts", true, 5]]);
  assert.equal(tree.flatMap((collection) => collection.categories).reduce((sum, category) => sum + category.productCount, 0), 120);
  const [furniture, memory] = tree;
  const tables = furniture.categories.find((category) => category.slug === "tables");
  assert.ok(tables && tables.productCount === 40);

  // Staff may look, not change.
  assert.equal(await saveCollection(db, helper, memory.id, await shownCollection(db, memory.id), { name: memory.name, description: null, visible: false }), "forbidden");
  assert.equal(await saveCategory(db, helper, tables.id, await shownCategory(db, tables.id), { name: tables.name, collectionId: furniture.id, visible: false }), "forbidden");
  assert.deepEqual(await addCategory(db, helper, { name: { en: "Wall clocks" }, collectionId: furniture.id }), { ok: false, reason: "forbidden" });
  assert.equal(await reorderCategories(db, helper, furniture.id, furniture.categories.map((category) => category.id).reverse()), "forbidden");
  assert.equal(await reorderCollections(db, helper, tree.map((collection) => collection.id).reverse()), "forbidden");
  assert.deepEqual(await listTaxonomy(db, owner), tree);

  // Hiding a category takes its products off the website; showing it brings them back.
  assert.equal(await saveCategory(db, owner, tables.id, await shownCategory(db, tables.id), { name: { en: "Dining tables", hi: "मेज़" }, collectionId: furniture.id, visible: false }), "done");
  assert.equal((await loadCatalogue(db)).length, 80);
  assert.equal(await onSite(db, "DP001"), undefined);
  assert.equal((await open(db, owner, "DP001")).status, "published", "the products themselves are not changed");
  assert.equal(await saveCategory(db, owner, tables.id, await shownCategory(db, tables.id), { name: { en: "Dining tables", hi: "मेज़" }, collectionId: furniture.id, visible: true }), "done");
  assert.deepEqual((await onSite(db, "DP001"))?.category, { slug: "tables", name: { en: "Dining tables", hi: "मेज़" }, sortOrder: 0 }, "renamed, with the address it always had");

  // The same for a collection.
  assert.equal(await saveCollection(db, owner, memory.id, await shownCollection(db, memory.id), { name: { en: "Memory art" }, description: { en: "Flowers and keepsakes, preserved." }, visible: false }), "done");
  const withoutMemory = await loadCatalogue(db);
  assert.equal(withoutMemory.length, 96);
  assert.ok(withoutMemory.every((product) => product.collection.slug !== "memory-art"));
  assert.equal(await saveCollection(db, owner, memory.id, await shownCollection(db, memory.id), { name: { en: "Memory art" }, description: { en: "Flowers and keepsakes, preserved." }, visible: true }), "done");
  assert.equal((await loadCatalogue(db)).length, 120);
  assert.deepEqual((await listTaxonomy(db, owner))[1].description, { en: "Flowers and keepsakes, preserved." });
  assert.deepEqual(await loadCollectionDescriptions(db), { "memory-art": { en: "Flowers and keepsakes, preserved." } }, "the website is given the description, and none for a collection that has none");

  // A new category goes to the end of its collection; its address comes from the English name, once.
  const added = await addCategory(db, owner, { name: { en: "Wall clocks", gu: "ઘડિયાળ" }, collectionId: furniture.id });
  assert.ok(added.ok);
  assert.deepEqual(await addCategory(db, owner, { name: { en: "Wall  Clocks!" }, collectionId: memory.id }), { ok: false, reason: "taken" });
  assert.deepEqual(await addCategory(db, owner, { name: { en: "Trays" }, collectionId: randomUUID() }), { ok: false, reason: "unknown" });
  assert.deepEqual(await addCategory(db, owner, { name: { en: "घड़ी" }, collectionId: furniture.id }), { ok: false, reason: "unknown" });
  const clocks = (await listTaxonomy(db, owner))[0].categories.at(-1);
  assert.deepEqual([clocks?.id, clocks?.slug, clocks?.name, clocks?.visible, clocks?.productCount], [added.id, "wall-clocks", { en: "Wall clocks", gu: "ઘડિયાળ" }, true, 0]);
  assert.equal(await saveCategory(db, owner, added.id, await shownCategory(db, added.id), { name: { en: "Clocks" }, collectionId: furniture.id, visible: true }), "done");
  assert.equal((await listTaxonomy(db, owner))[0].categories.at(-1)?.slug, "wall-clocks", "a rename never changes the address");

  // A category moved to another collection goes to its end, and its products follow.
  assert.equal(await saveCategory(db, owner, tables.id, await shownCategory(db, tables.id), { name: tables.name, collectionId: memory.id, visible: true }), "done");
  const moved = await listTaxonomy(db, owner);
  assert.equal(moved[1].categories.at(-1)?.id, tables.id);
  assert.equal(moved[0].categories.some((category) => category.id === tables.id), false);
  assert.equal((await onSite(db, "DP001"))?.collection.slug, "memory-art");
  assert.equal(await saveCategory(db, owner, tables.id, await shownCategory(db, tables.id), { name: tables.name, collectionId: randomUUID(), visible: true }), "unknown");
  assert.equal(await saveCategory(db, owner, randomUUID(), await shownCategory(db, tables.id), { name: tables.name, collectionId: memory.id, visible: true }), "unknown");
  assert.equal(await saveCollection(db, owner, randomUUID(), await shownCollection(db, memory.id), { name: { en: "Nothing" }, description: null, visible: true }), "unknown");

  // Reordering needs the whole list, exactly.
  const order = moved[0].categories.map((category) => category.id);
  assert.equal(await reorderCategories(db, owner, furniture.id, [...order].reverse()), "done");
  assert.deepEqual((await listTaxonomy(db, owner))[0].categories.map((category) => category.id), [...order].reverse());
  assert.equal(await reorderCategories(db, owner, furniture.id, order.slice(1)), "unknown", "a list with one missing");
  assert.equal(await reorderCategories(db, owner, furniture.id, [...order.slice(1), tables.id]), "unknown", "a category of another collection");
  assert.equal(await reorderCategories(db, owner, furniture.id, [...order.slice(1), order[1]]), "unknown", "one named twice");
  assert.equal(await reorderCategories(db, owner, randomUUID(), []), "done", "nothing to order");
  assert.equal(await reorderCollections(db, owner, [moved[2].id, moved[0].id, moved[1].id]), "done");
  assert.deepEqual((await listTaxonomy(db, owner)).map((collection) => collection.slug), ["personal-art-and-gifts", "furniture-and-spatial-art", "memory-art"]);
  assert.equal(await reorderCollections(db, owner, [moved[2].id, moved[0].id]), "unknown");
});

test("the website lists collections and categories in the order Studio shows them", async () => {
  const { db, owner } = await studio();
  const onWebsite = async () => {
    const catalogue = await loadCatalogue(db);
    return { collections: collectionsOf(catalogue).map((collection) => collection.slug), categories: categoriesOf(catalogue).map((category) => category.slug) };
  };
  /** The same two lists as the Studio screen has them, from top to bottom, without categories that hold no product. */
  const inStudio = async () => {
    const tree = await listTaxonomy(db, owner);
    return { collections: tree.map((collection) => collection.slug), categories: tree.flatMap((collection) => collection.categories.filter((category) => category.productCount > 0).map((category) => category.slug)) };
  };
  const ids = (places: { id: string }[]) => places.map((place) => place.id);

  // Until the owner changes the order, the website keeps the one it always had: by the first product of each.
  const before = await onWebsite();
  const catalogue = await loadCatalogue(db);
  assert.deepEqual(before.collections, [...new Set(catalogue.map((product) => product.collection.slug))]);
  assert.deepEqual(before.categories, [...new Set(catalogue.map((product) => product.category.slug))]);

  // A new category, and one moved to another collection, leave the order of the others alone.
  const [furniture, memory, personal] = await listTaxonomy(db, owner);
  const added = await addCategory(db, owner, { name: { en: "Wall clocks" }, collectionId: furniture.id });
  const second = await addCategory(db, owner, { name: { en: "Room dividers" }, collectionId: furniture.id });
  assert.ok(added.ok && second.ok);
  assert.deepEqual(await onWebsite(), before);
  const clock = (await open(db, owner, "DP001")).published;
  await publish(db, owner, "DP001", { ...clock, categoryId: added.id });
  await publish(db, owner, "DP002", { ...(await open(db, owner, "DP002")).published, categoryId: second.id });
  const at = before.categories.indexOf("spatial-art") + 1;
  const withNew = [...before.categories.slice(0, at), "wall-clocks", "room-dividers", ...before.categories.slice(at)];
  assert.deepEqual((await onWebsite()).categories, withNew, "both stand after the last category of their collection");
  const festive = personal.categories.find((category) => category.slug === "festive");
  assert.ok(festive);
  assert.equal(await saveCategory(db, owner, festive.id, await shownCategory(db, festive.id), { name: festive.name, collectionId: memory.id, visible: true }), "done");
  const moved = withNew.filter((slug) => slug !== "festive");
  moved.splice(moved.indexOf("nameplates") + 1, 0, "festive");
  assert.deepEqual((await onWebsite()).categories, moved);

  // From the first change of order on, the two read the same from top to bottom.
  const tree = await listTaxonomy(db, owner);
  assert.equal(await reorderCategories(db, owner, memory.id, ids(tree[1].categories).reverse()), "done");
  assert.deepEqual(await onWebsite(), await inStudio());
  assert.equal((await onWebsite()).categories.indexOf("festive"), 6, "the furniture, then the memory art with its last category first");
  assert.equal(await reorderCollections(db, owner, [personal.id, furniture.id, memory.id]), "done");
  assert.deepEqual(await onWebsite(), await inStudio());
  assert.deepEqual((await onWebsite()).collections, ["personal-art-and-gifts", "furniture-and-spatial-art", "memory-art"]);
  assert.equal((await onWebsite()).categories[0], "home-objects");
});

test("a page that was open too long does not undo someone else's change to a category or a collection", async () => {
  const { db, owner } = await studio();
  const [furniture, memory] = await listTaxonomy(db, owner);
  const tables = furniture.categories[0];
  const loaded = await shownCategory(db, tables.id); // Two pages open the same list.

  assert.equal(await saveCategory(db, owner, tables.id, loaded, { ...loaded, name: { en: "Dining tables", hi: "मेज़" } }), "done");
  assert.equal(await saveCategory(db, owner, tables.id, loaded, { ...loaded, visible: false }), "changed");
  assert.equal(await saveCategory(db, owner, tables.id, loaded, { ...loaded, collectionId: memory.id }), "changed");
  assert.deepEqual(await shownCategory(db, tables.id), { ...loaded, name: { en: "Dining tables", hi: "मेज़" } }, "nothing of the refused saves is kept");
  const reloaded = await shownCategory(db, tables.id);
  assert.equal(await saveCategory(db, owner, tables.id, reloaded, { ...reloaded, collectionId: memory.id }), "done");
  assert.equal(await saveCategory(db, owner, tables.id, reloaded, { ...reloaded, name: { en: "Tables" } }), "changed", "nor does it move the category back");
  // A reorder changes nothing that these forms hold, so it stands in nobody's way.
  const [, memoryNow] = await listTaxonomy(db, owner);
  const inMemory = await shownCategory(db, tables.id);
  assert.equal(await reorderCategories(db, owner, memory.id, memoryNow.categories.map((category) => category.id).reverse()), "done");
  assert.equal(await saveCategory(db, owner, tables.id, inMemory, { ...inMemory, visible: false }), "done");

  const described = await shownCollection(db, memory.id);
  assert.equal(described.description, null);
  assert.equal(await saveCollection(db, owner, memory.id, described, { ...described, description: { en: "Flowers, kept." } }), "done");
  assert.equal(await saveCollection(db, owner, memory.id, described, { ...described, visible: false }), "changed");
  const again = await shownCollection(db, memory.id);
  assert.deepEqual(again, { ...described, description: { en: "Flowers, kept." } });
  assert.equal(await saveCollection(db, owner, memory.id, again, { ...again, description: null }), "done");
});

test("a product of a hidden category or collection is known to be off the website", async () => {
  const { db, owner } = await studio();
  const [furniture, memory] = await listTaxonomy(db, owner);
  const [tables, consoles] = furniture.categories;
  assert.equal(hiddenPlace([furniture, memory], tables.id), undefined);
  const now = await shownCategory(db, tables.id);
  assert.equal(await saveCategory(db, owner, tables.id, now, { ...now, visible: false }), "done");
  const memoryNow = await shownCollection(db, memory.id);
  assert.equal(await saveCollection(db, owner, memory.id, memoryNow, { ...memoryNow, visible: false }), "done");
  const tree = await listTaxonomy(db, owner);
  assert.deepEqual([tables.id, consoles.id, memory.categories[0].id, randomUUID()].map((id) => hiddenPlace(tree, id)), ["category", undefined, "collection", undefined]);

  // Publishing there goes through, and still puts nothing on the website.
  const table = await open(db, owner, "DP001");
  await publish(db, owner, "DP001", { ...table.published, priceInr: 50_000 });
  assert.equal(await onSite(db, "DP001"), undefined);
  assert.ok(!collectionsOf(await loadCatalogue(db)).some((collection) => collection.slug === "memory-art"), "a hidden collection is not in the list the sitemap is made from");
});

test("a collection's description is at most 300 characters, as the plan says", () => {
  const description = localizedSchema(taxonomyLimits.description, "A description");
  assert.ok(description.safeParse({ en: "x".repeat(300) }).success);
  assert.ok(!description.safeParse({ en: "x".repeat(301) }).success);
});

test("the picture picker finds library pictures by their description or file name", async () => {
  const { db, owner, helper } = await studio();
  const all = await searchMedia(db, helper, {});
  assert.equal(all.length, 60, "at most 60 at a time");
  assert.ok(all.every((picture) => picture.src?.startsWith("/media/") && picture.alt.en && picture.visualization));
  assert.equal((await searchMedia(db, helper, { limit: 5 })).length, 5);
  assert.equal((await searchMedia(db, helper, { limit: 500 })).length, 60);
  assert.equal((await searchMedia(db, helper, { limit: 0 })).length, 1);
  assert.equal((await searchMedia(db, helper, { limit: Number.NaN })).length, 60, "a limit that is not a number is not used");

  const byFile = await searchMedia(db, helper, { search: "  DP001 detail " });
  assert.deepEqual(byFile.map((picture) => picture.src), ["/media/generated/dp001-matching-detail-4x5.webp"]);
  const byWords = await searchMedia(db, helper, { search: "interior river channel" });
  assert.deepEqual(byWords.map((picture) => picture.alt.en), ["River Channel — imagined interior"], "every word must be there, in any order, whatever the capitals");
  assert.deepEqual(await searchMedia(db, helper, { search: "dp001_matching" }), [], "typed signs are looked for as they are, not as wildcards");
  assert.deepEqual(await searchMedia(db, helper, { search: "100%" }), []);

  // A description in another language is searched too.
  const table = await open(db, owner, "DP001");
  await publish(db, owner, "DP001", { ...table.published, images: table.published.images.map((image, index) => (index === 0 ? { ...image, alt: { ...image.alt, hi: "नदी की मेज़" } } : image)) });
  assert.deepEqual((await searchMedia(db, helper, { search: "मेज़" })).map((picture) => picture.id), [table.published.images[0].mediaId]);
});

/* -------------------------------------------------------------------------- */
/* Orders for a product that has sizes or options.                             */
/* -------------------------------------------------------------------------- */

test("an order for a size or option keeps its name and price", async () => {
  const { db, owner } = await studio();
  const table = await open(db, owner, "DP001");
  await publish(db, owner, "DP001", {
    ...table.published,
    priceInr: 90_000,
    fields: [],
    variants: [
      { id: "new-1", name: { en: "Six seats", hi: "छह सीटें" }, priceInr: 120_000, active: true },
      { id: "new-2", name: { en: "Made to your size" }, priceInr: null, active: true },
      { id: "new-3", name: { en: "No longer made" }, priceInr: 50_000, active: false },
    ],
  });
  const product = await onSite(db, "DP001");
  assert.ok(product);
  const [six, custom] = product.variants;
  const retired = (await open(db, owner, "DP001")).published.variants[2];
  assert.deepEqual(product.variants.map((variant) => variant.name.en), ["Six seats", "Made to your size"]);

  const form = { name: "Asha Patel", phone: "98765 43210", email: "", addressLine1: "12 Lake Road", addressLine2: "", city: "Surat", state: "Gujarat", pincode: "395007", notes: "", neededBy: "", consent: "yes" };
  /** What the order action does with a posted form: check it, then save it with the chosen variant's name and price. */
  const order = async (chosen: string) => {
    const checked = checkOrder({ ...form, [variantField]: chosen }, product.fields, "2027-01-01", product.variants);
    if (!checked.ok) return checked.problems;
    const variant = product.variants.find((item) => item.id === checked.order.variantId);
    return saveOrder(db, { ...checked.order, productId: product.id, productName: product.name.en, variantName: variant?.name.en, priceInr: variant?.priceInr ?? product.priceInr ?? null, locale: "hi", photos: [] });
  };

  assert.deepEqual(await order(""), { [variantField]: "required" }, "a product with variants is ordered as one of them");
  assert.deepEqual(await order(randomUUID()), { [variantField]: "choice" });
  assert.deepEqual(await order(retired.id), { [variantField]: "choice" }, "a variant that is switched off cannot be ordered");

  const priced = await order(six.id);
  const unpriced = await order(custom.id);
  assert.ok(typeof priced === "string" && typeof unpriced === "string");
  const receipt = await getOrderReceipt(db, priced);
  assert.deepEqual([receipt?.productName, receipt?.variantName, receipt?.priceInr], ["River Channel", "Six seats", 120_000], "the name is kept in English, with the variant's own price");
  assert.deepEqual([(await getOrderReceipt(db, unpriced))?.variantName, (await getOrderReceipt(db, unpriced))?.priceInr], ["Made to your size", 90_000], "a variant without a price is ordered at the product's");
  assert.equal((await getOrder(db, owner, priced))?.variantName, "Six seats", "Studio shows it too");

  // The variant is later taken off the product: the order still says what was ordered.
  const current = await open(db, owner, "DP001");
  await publish(db, owner, "DP001", { ...current.published, variants: current.published.variants.slice(1) });
  const kept = await getOrder(db, owner, priced);
  assert.deepEqual([kept?.variantName, kept?.priceInr], ["Six seats", 120_000]);
});
