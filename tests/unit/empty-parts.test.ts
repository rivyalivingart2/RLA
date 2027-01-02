import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test, type TestContext } from "node:test";
import { creationImages, creations, media, testimonials } from "../../src/db/schema";
import { locales } from "../../src/i18n/config";
import { createNeonTestDatabase, url } from "../helpers/neon-database";
import { request, run } from "../helpers/next-server";

/*
 * Creations and testimonials start empty: then their pages answer "not
 * found", and no menu and no sitemap names them. Everything comes with the
 * first published entry and goes with the last. Every entry is made up for
 * the test and says so in its words.
 */

/** The site open to everybody, on an empty database. */
async function openSite(t: TestContext) {
  const before = { DATABASE_URL: process.env.DATABASE_URL, SITE_INDEXABLE: process.env.SITE_INDEXABLE };
  t.after(() => {
    for (const [name, value] of Object.entries(before)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });
  Object.assign(process.env, { DATABASE_URL: url, SITE_INDEXABLE: "true" });
  const { db } = await createNeonTestDatabase();
  request.db = db;
  return db;
}

test("a page, its links and its line in the sitemap come with the first published entry and go with the last", async (t) => {
  const db = await openSite(t);
  const { default: CreationsPage } = await import("../../src/app/[locale]/(site)/creations/page");
  const { default: CreationPage } = await import("../../src/app/[locale]/(site)/creations/[slug]/page");
  const { default: TestimonialsPage } = await import("../../src/app/[locale]/(site)/testimonials/page");
  const { getSiteNav } = await import("../../src/features/content/queries");
  const { default: sitemap } = await import("../../src/app/sitemap");

  /** Where each page leads in each language (undefined: it opens), and which of the two are in the menus and the sitemap. */
  const look = async () => {
    const pages = [];
    for (const locale of locales) {
      request.locale = locale;
      const params = Promise.resolve({ locale, slug: "test-entry-one" });
      pages.push([(await run(CreationsPage)).to, (await run(() => CreationPage({ params, searchParams: Promise.resolve({}) }))).to, (await run(TestimonialsPage)).to]);
    }
    const named = (path: string) => /creation|testimonial/.test(path);
    return { pages, menu: (await getSiteNav()).map(({ path }) => path as string).filter(named), sitemap: (await sitemap()).map((line) => new URL(line.url).pathname).filter(named) };
  };
  const everywhere = (...row: (string | undefined)[]) => locales.map(() => row);
  const nothing = { pages: everywhere("404", "404", "404"), menu: [], sitemap: [] };
  assert.deepEqual(await look(), nothing);

  // Written, and not published.
  const [photo] = await db.insert(media).values({ url: `/media/test-${randomUUID()}.webp`, alt: { en: "A test picture" }, contentType: "image/webp", visualization: false }).returning({ id: media.id });
  const [creation] = await db.insert(creations).values({ slug: "test-entry-one", title: { en: "Test entry one" } }).returning({ id: creations.id });
  await db.insert(creationImages).values({ creationId: creation.id, mediaId: photo.id });
  await db.insert(testimonials).values({ quote: { en: "Words of test entry one." }, authorName: "Test person one", source: "The test", permission: "The test" });
  assert.deepEqual(await look(), nothing, "a draft is none, also while the site is private");

  await db.update(creations).set({ status: "published", publishedAt: new Date() });
  assert.deepEqual(await look(), {
    pages: everywhere(undefined, undefined, "404"),
    menu: ["/creations"],
    sitemap: locales.flatMap((locale) => [`/${locale}/creations`, `/${locale}/creations/test-entry-one`]),
  });
  await db.update(testimonials).set({ status: "published", publishedAt: new Date() });
  await db.update(creations).set({ status: "hidden" });
  assert.deepEqual(await look(), { pages: everywhere("404", "404", undefined), menu: ["/testimonials"], sitemap: locales.map((locale) => `/${locale}/testimonials`) });
  await db.update(testimonials).set({ status: "hidden" });
  assert.deepEqual(await look(), nothing);
});
