import assert from "node:assert/strict";
import { test } from "node:test";
import snapshot from "../../db/seed/catalogue.json" with { type: "json" };
import { applyMigrations } from "../../src/db/migrate";
import { neonExecutor } from "../../src/db/neon-executor";
import { seedProductsIfEmpty } from "../../src/db/seed";
import { loadFaqs, loadPages, loadPost, loadPostList } from "../../src/features/content/load";
import { loadCreationList } from "../../src/features/creations/load";
import { loadCatalogue } from "../../src/features/products/catalogue";
import { catalogueFromSeed, parseSeedProducts } from "../../src/features/products/types";
import type { Staff } from "../../src/features/staff/store";
import { loadTestimonials } from "../../src/features/testimonials/load";
import { readFile, readFileRange, storedBytes } from "../../src/lib/storage";
import { getOrderReceipt } from "../../src/features/orders/save";
import { getOrder } from "../../src/features/orders/studio";
import { createTestDatabase } from "../helpers/database";
import { createNeonTestDatabase, url } from "../helpers/neon-database";

const migrationsFolder = "db/migrations";

/** Fills the products table the way the live database was filled before migration 0001. */
async function insertProductsInTheOldShape(executor: ReturnType<typeof createTestDatabase>["executor"]) {
  const seeds = parseSeedProducts(snapshot);
  await executor.transaction(
    seeds.map((seed, index) => {
      // The old loader dropped a question's min and max, so the live rows do not have them.
      const fields = seed.fields.map((field) => ({ ...field, min: undefined, max: undefined }));
      return {
        text: `INSERT INTO "products" ("id", "slug", "name", "subtitle", "category", "tier", "story", "material", "dimensions", "image", "scene", "gallery", "fields", "price_inr", "sort_order")
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
        params: [
          seed.id,
          seed.slug,
          seed.name,
          seed.subtitle,
          seed.category,
          seed.tier,
          seed.story,
          seed.material,
          seed.dimensions,
          seed.image,
          seed.scene ?? null,
          JSON.stringify(seed.gallery),
          JSON.stringify(fields),
          seed.priceInr ?? null,
          index,
        ],
      };
    }),
  );
  return seeds.length;
}

test("a new database: migrations apply, the catalogue loads once, and reads back unchanged", async () => {
  const { executor, db } = createTestDatabase();
  assert.equal(await applyMigrations(executor, { migrationsFolder }), 11);
  assert.equal(await applyMigrations(executor, { migrationsFolder }), 0, "a second run applies nothing");

  assert.equal(await seedProductsIfEmpty(executor, snapshot), snapshot.length);
  assert.equal(await seedProductsIfEmpty(executor, snapshot), 0, "a second run changes nothing");

  const read = await loadCatalogue(db);
  assert.equal(read.length, snapshot.length);
  assert.equal(read[0].slug, "river-channel");
  assert.deepEqual(read, catalogueFromSeed(snapshot));
});

test("the live database: migrations 0001 and 0002 keep every product, picture and question", async () => {
  const { executor, db } = createTestDatabase();
  await applyMigrations(executor, { migrationsFolder, limit: 1 });
  const total = await insertProductsInTheOldShape(executor);
  assert.equal(total, 120);

  assert.equal(await applyMigrations(executor, { migrationsFolder }), 10);
  assert.equal(await seedProductsIfEmpty(executor, snapshot), 0, "existing products are never reloaded");

  const read = await loadCatalogue(db);
  assert.deepEqual(read, catalogueFromSeed(snapshot), "the migrated database equals a freshly loaded one");

  const [counts] = await executor.query(`
    SELECT (SELECT count(*)::int FROM "products") AS products,
           (SELECT count(*)::int FROM "collections") AS collections,
           (SELECT count(*)::int FROM "categories") AS categories,
           (SELECT count(*)::int FROM "media") AS media,
           (SELECT count(*)::int FROM "product_images") AS images,
           (SELECT count(*)::int FROM "product_fields") AS fields`);
  const seeds = parseSeedProducts(snapshot);
  assert.deepEqual(counts, {
    products: 120,
    collections: 3,
    categories: new Set(seeds.map((seed) => seed.category)).size,
    media: new Set(seeds.flatMap((seed) => seed.gallery.map((picture) => picture.src))).size,
    images: seeds.reduce((sum, seed) => sum + seed.gallery.length, 0),
    fields: seeds.reduce((sum, seed) => sum + seed.fields.length, 0),
  });
});

test("a hidden product stays hidden, and old order statuses are renamed", async () => {
  const { executor, db } = createTestDatabase();
  await applyMigrations(executor, { migrationsFolder, limit: 1 });
  await insertProductsInTheOldShape(executor);
  await executor.query(`UPDATE "products" SET "visible" = false WHERE "id" = 'DP001'`);
  await executor.query(`
    INSERT INTO "orders" ("order_code", "status", "product_name", "customer_name", "phone", "address_line1", "city", "state", "pincode")
    VALUES ('A1', 'in_production', 'x', 'x', '919999999999', 'x', 'x', 'x', '395007'),
           ('A2', 'contacted', 'x', 'x', '919999999999', 'x', 'x', 'x', '395007'),
           ('A3', 'completed', 'x', 'x', '919999999999', 'x', 'x', 'x', '395007')`);

  await applyMigrations(executor, { migrationsFolder });

  const read = await loadCatalogue(db);
  assert.equal(read.length, 119);
  assert.ok(!read.some((product) => product.id === "DP001"));
  const [hidden] = await executor.query(`SELECT "status" FROM "products" WHERE "id" = 'DP001'`);
  assert.equal(hidden.status, "hidden");
  const statuses = await executor.query(`SELECT "status" FROM "orders" ORDER BY "order_code"`);
  assert.deepEqual(statuses.map((row) => row.status), ["making", "new", "delivered"]);
});

test("a migration that fails leaves the database exactly as it was", async () => {
  const { executor } = createTestDatabase();
  await applyMigrations(executor, { migrationsFolder, limit: 1 });
  await insertProductsInTheOldShape(executor);
  // Two categories that would get the same address make migration 0001 fail near its end.
  await executor.query(`UPDATE "products" SET "category" = 'tables' WHERE "id" = 'DP001'`);

  await assert.rejects(applyMigrations(executor, { migrationsFolder }));

  const [state] = await executor.query(`
    SELECT (SELECT count(*)::int FROM "products") AS products,
           (SELECT count(*)::int FROM information_schema.tables WHERE table_schema = 'public') AS tables,
           (SELECT data_type FROM information_schema.columns WHERE table_name = 'products' AND column_name = 'name') AS name_type,
           (SELECT count(*)::int FROM "drizzle"."__drizzle_migrations") AS recorded`);
  assert.deepEqual(state, { products: 120, tables: 6, name_type: "text", recorded: 1 });
});

test("draft content loads once, keeps its order, and never overwrites what is already saved", async () => {
  const { readFileSync } = await import("node:fs");
  const { seedContentIfMissing } = await import("../../src/db/seed");
  const { faqsFromSeed, pagesFromSeed, postsFromSeed } = await import("../../src/features/content/types");
  const read = (name: string) => JSON.parse(readFileSync(`db/seed/content/${name}.json`, "utf8"));
  const seed = { faqs: read("faqs"), journal: read("journal"), pages: read("pages"), settings: read("settings") };

  const { executor, db } = createTestDatabase();
  await applyMigrations(executor, { migrationsFolder });
  // A detail saved earlier (as by Studio) and a page the owner already wrote.
  await executor.query(`INSERT INTO "site_settings" ("id", "email") VALUES (1, 'owner@example.com')`);
  await executor.query(`INSERT INTO "pages" ("slug", "kind", "title", "status") VALUES ('privacy', 'policy', '{"en": "Our own privacy page"}', 'published')`);

  assert.deepEqual(await seedContentIfMissing(executor, seed), { faqs: 120, posts: 120, pages: seed.pages.length - 1 });
  assert.deepEqual(await seedContentIfMissing(executor, seed), { faqs: 0, posts: 0, pages: 0 }, "a second run adds nothing");

  assert.deepEqual(await loadFaqs(db), faqsFromSeed(seed.faqs));
  const articles = postsFromSeed(seed.journal);
  assert.deepEqual(await loadPostList(db), articles.map(({ slug, title, excerpt, topics, status }) => ({ slug, title, excerpt, topics, status })), "the list has every article, without its text");
  for (const article of articles) assert.deepEqual(await loadPost(db, article.slug), article);
  assert.equal(await loadPost(db, "no-such-article"), undefined);
  const pages = await loadPages(db);
  assert.equal(pages.find((page) => page.slug === "privacy")?.title.en, "Our own privacy page", "an existing page is left alone");
  assert.deepEqual(pages.find((page) => page.slug === "delivery"), pagesFromSeed(seed.pages).find((page) => page.slug === "delivery"));
  assert.ok([...(await loadFaqs(db)), ...(await loadPostList(db))].every((row) => row.status === "draft"), "everything arrives as a draft");

  const [settings] = await executor.query(`SELECT "email", "phone", "map_place", "address", "hours", "reply_time", "social" FROM "site_settings" WHERE "id" = 1`);
  assert.deepEqual(settings, {
    email: "owner@example.com",
    phone: seed.settings.phone,
    map_place: seed.settings.mapPlace,
    address: seed.settings.address,
    hours: seed.settings.hours,
    reply_time: seed.settings.replyTime,
    social: seed.settings.social,
  });

  // Links and hours changed later (as in Studio) survive the next build.
  await executor.query(`UPDATE "site_settings" SET "social" = '{"instagram": "https://www.instagram.com/another/"}', "hours" = '{"en": "Closed on Sunday"}' WHERE "id" = 1`);
  await seedContentIfMissing(executor, seed);
  const [later] = await executor.query(`SELECT "social", "hours" FROM "site_settings" WHERE "id" = 1`);
  assert.deepEqual(later, { social: { instagram: "https://www.instagram.com/another/" }, hours: { en: "Closed on Sunday" } });
});

test("what the owner took away in Studio does not come back at the next build", async () => {
  const { readFileSync } = await import("node:fs");
  const { seedContentIfMissing } = await import("../../src/db/seed");
  const read = (name: string) => JSON.parse(readFileSync(`db/seed/content/${name}.json`, "utf8"));
  const seed = { faqs: read("faqs").slice(0, 1), journal: [], pages: [], settings: read("settings") };
  const { db } = await createNeonTestDatabase();
  const executor = neonExecutor(url);
  await seedContentIfMissing(executor, seed);

  const [owner] = await executor.query(`INSERT INTO "staff" ("login", "name", "role", "password_hash") VALUES ('owner', 'Owner', 'owner', 'x') RETURNING "id", "login", "name", "role"`);
  const staff = owner as Staff;
  const { deleteFaq, listRecords } = await import("../../src/features/content/records");
  const { readSettings, saveSettings, settingsActions } = await import("../../src/features/settings/studio");
  const [question] = await listRecords(db, staff, "faq");
  assert.equal((await deleteFaq(db, staff, question.id)).ok, true);
  const details = await readSettings(db);
  assert.ok(details.phone && details.instagram, "the details of the file were loaded");
  assert.deepEqual(await saveSettings(db, staff, { ...details, phone: "", instagram: "" }), { ok: true });
  await executor.query(`INSERT INTO "activity_log" ("staff_name", "action", "summary") VALUES ('Owner', '${settingsActions.details}', 'Changed the contact details')`);

  assert.equal((await seedContentIfMissing(executor, seed)).faqs, 0, "a question that was deleted stays deleted");
  assert.deepEqual(await readSettings(db), { ...details, phone: "", instagram: "" }, "a detail that was emptied stays empty");
});

test("answers saved as one object become a list, and nothing is lost", async () => {
  const { executor } = createTestDatabase();
  await applyMigrations(executor, { migrationsFolder, limit: 6 });
  const order = (code: string, answers: string) =>
    `INSERT INTO "orders" ("order_code", "product_name", "answers", "customer_name", "phone", "address_line1", "city", "state", "pincode") VALUES ('${code}', 'Custom piece', '${answers}', 'A', '919876543210', 'x', 'Surat', 'Gujarat', '395007')`;
  await executor.query(order("RLA-AAAAA-AAAAA", '{"Colour direction": "Deep green"}'));
  await executor.query(order("RLA-BBBBB-BBBBB", "{}"));

  assert.equal(await applyMigrations(executor, { migrationsFolder, limit: 7 }), 1);
  const rows = await executor.query(`SELECT "order_code", "answers" FROM "orders" ORDER BY "order_code"`);
  assert.deepEqual(rows, [
    { order_code: "RLA-AAAAA-AAAAA", answers: [{ question: "Colour direction", answer: "Deep green" }] },
    { order_code: "RLA-BBBBB-BBBBB", answers: [] },
  ]);
});

test("files stored whole before large files were kept in parts read back byte for byte", async () => {
  const { db } = await createNeonTestDatabase({ limit: 7 });
  const executor = neonExecutor(url);
  // Every possible byte, as an order photo was stored until then.
  const bytes = Buffer.from(Array.from({ length: 1024 }, (_, index) => index % 256));
  await executor.query(`INSERT INTO "stored_files" ("key", "content_type", "bytes", "data", "created_at") VALUES ('orders/1/a.webp', 'image/webp', ${bytes.length}, '\\x${bytes.toString("hex")}', '2026-12-31T10:00:00Z')`);
  await executor.query(`INSERT INTO "media" ("storage_key", "alt", "content_type") VALUES ('orders/1/a.webp', '{"en": "A file that a row points at"}', 'image/webp')`);

  assert.equal(await applyMigrations(executor, { migrationsFolder, limit: 8 }), 1);

  const file = await readFile(db, "orders/1/a.webp");
  assert.ok(file && file.data.equals(bytes));
  assert.equal(file.contentType, "image/webp");
  assert.ok((await readFileRange(db, "orders/1/a.webp", 250, 260))?.equals(bytes.subarray(250, 260)));
  assert.equal(await storedBytes(db), bytes.length);
  const [row] = await executor.query(`SELECT "chunks", "created_at" = '2026-12-31T10:00:00Z' AS same_time, (SELECT count(*)::int FROM "stored_file_chunks") AS parts, (SELECT count(*)::int FROM "media") AS media FROM "stored_files"`);
  assert.deepEqual(row, { chunks: 0, same_time: true, parts: 0, media: 1 });
});

test("questions from before they had drafts keep every word, and a public one is known to have been public", async () => {
  const { executor, db } = createTestDatabase();
  await applyMigrations(executor, { migrationsFolder, limit: 8 });
  const columns = `"id", "slug", "question", "answer", "topic", "source", "policy_slug", "status", "sort_order", "created_at", "updated_at"`;
  await executor.query(`
    INSERT INTO "faqs" ("slug", "question", "answer", "topic", "source", "policy_slug", "status", "sort_order", "created_at", "updated_at") VALUES
      ('public', '{"en": "A question that is public?", "hi": "सवाल?"}', '{"en": "Its answer."}', 'Care', 'The old site', NULL, 'published', 3, '2026-12-31T10:00:00Z', '2026-12-31T12:00:00Z'),
      ('waiting', '{"en": "A question that is a draft?"}', '{"en": "Its answer."}', NULL, NULL, 'returns', 'draft', 4, '2026-12-31T10:00:00Z', '2026-12-31T10:00:00Z'),
      ('hidden', '{"en": "A question that is hidden?"}', '{"en": "Its answer."}', 'Care', NULL, NULL, 'hidden', 5, '2026-12-31T10:00:00Z', '2026-12-31T11:00:00Z')`);
  const before = await executor.query(`SELECT ${columns} FROM "faqs" ORDER BY "sort_order"`);

  assert.equal(await applyMigrations(executor, { migrationsFolder, limit: 9 }), 1);

  assert.deepEqual(await executor.query(`SELECT ${columns} FROM "faqs" ORDER BY "sort_order"`), before, "no row is lost and no word of it has changed");
  const added = await executor.query(`SELECT "slug", "draft", "version", "published_at" = "updated_at" AS known FROM "faqs" ORDER BY "sort_order"`);
  assert.deepEqual(added, [
    { slug: "public", draft: null, version: 1, known: true },
    { slug: "waiting", draft: null, version: 1, known: null },
    { slug: "hidden", draft: null, version: 1, known: null },
  ]);
  assert.deepEqual((await loadFaqs(db)).map((faq) => [faq.slug, faq.status]), [["public", "published"], ["waiting", "draft"], ["hidden", "hidden"]]);
});

test("creations and testimonials from before they had drafts keep every word, and what was public stays so", async () => {
  const { executor, db } = createTestDatabase();
  await applyMigrations(executor, { migrationsFolder, limit: 9 });
  await executor.query(`INSERT INTO "media" ("id", "url", "alt", "content_type", "visualization") VALUES ('00000000-0000-4000-8000-000000000001', '/media/test.webp', '{"en": "A test picture"}', 'image/webp', false)`);
  await executor.query(`
    INSERT INTO "creations" ("slug", "title", "story", "source", "permission", "approved_on", "status", "featured", "sort_order", "created_at", "updated_at") VALUES
      ('test-entry-one', '{"en": "Test entry one", "hi": "परीक्षण"}', '{"en": "Words of the test."}', 'The test', 'The test agreed', '2026-12-30', 'published', true, 3, '2026-12-31T10:00:00Z', '2026-12-31T12:00:00Z'),
      ('test-entry-two', '{"en": "Test entry two"}', NULL, NULL, NULL, NULL, 'draft', false, 4, '2026-12-31T10:00:00Z', '2026-12-31T11:00:00Z')`);
  await executor.query(`INSERT INTO "creation_images" ("creation_id", "media_id") SELECT "id", '00000000-0000-4000-8000-000000000001' FROM "creations"`);
  await executor.query(`
    INSERT INTO "testimonials" ("quote", "author_name", "author_detail", "rating", "photo_id", "source", "permission", "approved_on", "status", "sort_order", "created_at", "updated_at") VALUES
      ('{"en": "Words of test entry one."}', 'Test person one', '{"en": "A test town"}', 4, '00000000-0000-4000-8000-000000000001', 'The test', 'The test agreed', '2026-12-30', 'published', 1, '2026-12-31T10:00:00Z', '2026-12-31T12:00:00Z'),
      ('{"en": "Words of test entry two."}', 'Test person two', NULL, NULL, NULL, 'The test', 'The test agreed', NULL, 'hidden', 2, '2026-12-31T10:00:00Z', '2026-12-31T11:00:00Z')`);
  await executor.query(`INSERT INTO "instagram_posts" ("url") VALUES ('https://www.instagram.com/p/TESTcode1/')`);
  const columns = {
    creations: `"id", "slug", "title", "story", "product_id", "completed_on", "source", "permission", "approved_on", "status", "featured", "sort_order", "created_at", "updated_at"`,
    testimonials: `"id", "quote", "author_name", "author_detail", "rating", "photo_id", "source", "permission", "approved_on", "status", "sort_order", "created_at", "updated_at"`,
    creation_images: "*",
    instagram_posts: "*",
  };
  const rows = async () => Promise.all(Object.entries(columns).map(([table, names]) => executor.query(`SELECT ${names} FROM "${table}" ORDER BY "sort_order", "id"`)));
  const before = await rows();
  assert.deepEqual(before.map((table) => table.length), [2, 2, 2, 1]);

  assert.equal(await applyMigrations(executor, { migrationsFolder, limit: 10 }), 1);

  assert.deepEqual(await rows(), before, "no row is lost and no word of it has changed");
  for (const table of ["creations", "testimonials"]) {
    const added = await executor.query(`SELECT "draft", "version", "published_at" = "updated_at" AS known FROM "${table}" ORDER BY "sort_order"`);
    assert.deepEqual(added, [{ draft: null, version: 1, known: true }, { draft: null, version: 1, known: null }], table);
  }
  assert.deepEqual((await loadCreationList(db)).map((creation) => [creation.slug, creation.cover.picture.src]), [["test-entry-one", "/media/test.webp"]]);
  assert.deepEqual((await loadTestimonials(db)).map((row) => [row.authorName, row.rating]), [["Test person one", 4]]);
});

test("orders from before they could be added by hand keep every word, their price and their history", async () => {
  const { db } = await createNeonTestDatabase({ limit: 10 });
  const executor = neonExecutor(url);
  const id = "00000000-0000-4000-8000-000000000011";
  await executor.query(`INSERT INTO "staff" ("login", "name", "password_hash", "role") VALUES ('owner@example.com', 'Owner', 'x', 'owner')`);
  await executor.query(`
    INSERT INTO "orders" ("id", "order_code", "status", "product_name", "variant_name", "price_inr", "quantity", "answers", "customization", "needed_by", "customer_name", "phone", "email", "address_line1", "city", "state", "pincode", "consent_at", "closed_at", "hold_reason", "created_at", "updated_at") VALUES
      ('${id}', 'RLA-AAAAA-AAAAA', 'cancelled', 'Test piece', 'Large', 4500, 3, '[{"question": "Colour", "answer": "Green"}]', 'Test notes', '2027-02-01', 'Test Customer One', '919000000001', 'one@example.com', '1 Test Road', 'Surat', 'Gujarat', '395007', '2026-12-31T10:00:00Z', '2027-01-01T10:00:00Z', 'A test hold', now(), now())`);
  await executor.query(`
    INSERT INTO "order_events" ("order_id", "type", "from_status", "to_status", "reason", "created_at") VALUES
      ('${id}', 'status', NULL, 'new', NULL, '2026-12-31T10:00:00Z'),
      ('${id}', 'assignment', NULL, NULL, 'Assigned to Owner', '2026-12-31T11:00:00Z'),
      ('${id}', 'status', 'new', 'cancelled', 'A test reason', '2027-01-01T10:00:00Z')`);
  await executor.query(`INSERT INTO "order_notes" ("order_id", "body") VALUES ('${id}', 'A test note')`);
  const old = {
    orders: `"id", "order_code", "status", "source", "product_id", "product_name", "variant_id", "variant_name", "price_inr", "quantity", "answers", "customization", "needed_by", "customer_name", "phone", "email", "address_line1", "address_line2", "city", "state", "pincode", "consent_at", "locale", "assigned_to", "closed_at", "hold_reason", "created_at", "updated_at"`,
    order_events: `"id", "order_id", "type", "from_status", "to_status", "reason", "staff_id", "created_at"`,
    order_notes: "*",
  };
  const rows = async () => Promise.all(Object.entries(old).map(([table, names]) => executor.query(`SELECT ${names} FROM "${table}" ORDER BY "created_at", "id"`)));
  const before = await rows();
  assert.deepEqual(before.map((table) => table.length), [1, 3, 1]);

  assert.equal(await applyMigrations(executor, { migrationsFolder, limit: 11 }), 1);

  assert.deepEqual(await rows(), before, "no row is lost and no word of it has changed");
  assert.deepEqual(await executor.query(`SELECT "agreed_price_inr", "channel", "consent_note" FROM "orders"`), [{ agreed_price_inr: null, channel: null, consent_note: null }]);
  assert.deepEqual(await executor.query(`SELECT count(*)::int AS filled FROM "order_events" WHERE "details" IS NOT NULL`), [{ filled: 0 }]);
  // The order reads in Studio and on its receipt as before.
  const [owner] = (await executor.query(`SELECT "id", "login", "name", "role" FROM "staff"`)) as Staff[];
  const order = await getOrder(db, owner, "RLA-AAAAA-AAAAA");
  assert.ok(order);
  assert.deepEqual(
    [order.priceInr, order.agreedPriceInr, order.source, order.channel, order.addressMissing, order.holdReason, order.events.map((event) => [event.type, event.details])],
    [4500, null, "website", null, false, "A test hold", [["status", null], ["assignment", null], ["status", null]]],
  );
  assert.ok(order.approvals.every((line) => line.approved === null && line.lapsed === null), "nothing was recorded as approved");
  assert.equal((await getOrderReceipt(db, "RLA-AAAAA-AAAAA"))?.priceInr, 4500);
  // What the new columns take, and what they refuse.
  await executor.query(`UPDATE "orders" SET "channel" = 'phone', "agreed_price_inr" = 1`);
  await assert.rejects(executor.query(`UPDATE "orders" SET "channel" = 'post'`));
  await assert.rejects(executor.query(`UPDATE "orders" SET "agreed_price_inr" = 0`));
});
