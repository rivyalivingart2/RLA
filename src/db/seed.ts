import { randomUUID } from "node:crypto";
import { drizzle } from "drizzle-orm/pg-proxy";
import { faqsFromSeed, pagesFromSeed, postsFromSeed } from "../features/content/types";
import { catalogueFromSeed } from "../features/products/types";
import type { SqlExecutor, Statement } from "./migrate";
import { type LocalizedText, blogPosts, categories, faqs, media, pages, productFields, productImages, products, siteSettings } from "./schema";

/** Builds SQL only; it is never asked to run a query. */
const build = drizzle(async () => {
  throw new Error("This database object only builds SQL.");
});

function chunks<T>(rows: T[], size: number): T[][] {
  const result: T[][] = [];
  for (let start = 0; start < rows.length; start += size) result.push(rows.slice(start, start + size));
  return result;
}

/**
 * Loads the starting catalogue into an EMPTY products table, in one
 * transaction. If the table already holds products it does nothing, so
 * products edited in Studio are never overwritten.
 * Returns how many products were loaded.
 */
export async function seedProductsIfEmpty(executor: SqlExecutor, documents: unknown[]): Promise<number> {
  const [{ total }] = await executor.query(`SELECT count(*)::int AS total FROM "products"`);
  if (Number(total) > 0) return 0;

  const catalogue = catalogueFromSeed(documents);
  if (catalogue.length !== documents.length) {
    throw new Error(`${documents.length - catalogue.length} products in the seed file failed the product checks.`);
  }

  // The collections are created by the migrations.
  const collectionIds = new Map(
    (await executor.query(`SELECT "id", "slug" FROM "collections"`)).map((row) => [String(row.slug), String(row.id)]),
  );

  const categoryRows = new Map<string, typeof categories.$inferInsert>();
  const mediaRows = new Map<string, typeof media.$inferInsert & { id: string }>();
  const productRows: (typeof products.$inferInsert)[] = [];
  const imageRows: (typeof productImages.$inferInsert)[] = [];
  const fieldRows: (typeof productFields.$inferInsert)[] = [];
  const now = new Date();

  catalogue.forEach((product, index) => {
    const collectionId = collectionIds.get(product.collection.slug);
    if (!collectionId) throw new Error(`Collection ${product.collection.slug} is missing. Run the migrations first.`);

    let category = categoryRows.get(product.category.slug);
    if (!category) {
      category = {
        id: randomUUID(),
        collectionId,
        slug: product.category.slug,
        name: product.category.name,
        sortOrder: product.category.sortOrder,
      };
      categoryRows.set(product.category.slug, category);
    }

    productRows.push({
      id: product.id,
      slug: product.slug,
      categoryId: category.id!,
      name: product.name,
      subtitle: product.subtitle,
      story: product.story,
      material: product.material,
      dimensions: product.dimensions,
      priceInr: product.priceInr ?? null,
      status: "published",
      publishedAt: now,
      sortOrder: index,
    });

    product.images.forEach((image, position) => {
      let row = mediaRows.get(image.src);
      if (!row) {
        row = {
          id: randomUUID(),
          url: image.src,
          alt: image.alt,
          visualization: image.visualization,
          contentType: contentTypeOf(image.src),
        };
        mediaRows.set(image.src, row);
      }
      imageRows.push({ productId: product.id, mediaId: row.id, role: image.role, sortOrder: position + 1 });
    });

    product.fields.forEach((field, position) => {
      fieldRows.push({
        productId: product.id,
        key: field.key,
        type: field.type,
        label: field.label,
        hint: field.hint ?? null,
        options: field.options,
        required: field.required,
        maxLength: field.maxLength ?? null,
        min: field.min ?? null,
        max: field.max ?? null,
        visibleWhen: field.visibleWhen ?? null,
        sortOrder: position + 1,
      });
    });
  });

  const statements: Statement[] = [
    ...chunks([...categoryRows.values()], 100).map((rows) => build.insert(categories).values(rows)),
    ...chunks([...mediaRows.values()], 100).map((rows) => build.insert(media).values(rows)),
    ...chunks(productRows, 50).map((rows) => build.insert(products).values(rows)),
    ...chunks(imageRows, 200).map((rows) => build.insert(productImages).values(rows)),
    ...chunks(fieldRows, 100).map((rows) => build.insert(productFields).values(rows)),
    build.insert(siteSettings).values({ id: 1 }).onConflictDoNothing(),
  ].map((query) => {
    const { sql, params } = query.toSQL();
    return { text: sql, params };
  });

  await executor.transaction(statements);
  return productRows.length;
}

function contentTypeOf(path: string): string {
  const extension = path.toLowerCase().split(".").pop();
  if (extension === "webp") return "image/webp";
  if (extension === "png") return "image/png";
  if (extension === "avif") return "image/avif";
  return "image/jpeg";
}

export type ContentSeed = {
  faqs: Parameters<typeof faqsFromSeed>[0];
  journal: Parameters<typeof postsFromSeed>[0];
  pages: Parameters<typeof pagesFromSeed>[0];
  settings: { email: string; phone: string; whatsapp: string; mapUrl: string; mapPlace: string; address: string; hours: LocalizedText; replyTime: LocalizedText; social: Record<string, string> };
};

/**
 * Loads the starting written content, all of it as drafts, in one transaction:
 * the FAQs and the journal only into an empty table, each page only if no page
 * has its address yet, and each contact detail only where none is saved.
 * Nothing that already exists is changed, so edits made in Studio are safe.
 * Nor does anything come back that the owner took away in Studio: once the
 * contact details were saved there an empty one stays empty, and questions
 * that were all deleted stay deleted.
 * Returns how many rows were added.
 */
export async function seedContentIfMissing(executor: SqlExecutor, seed: ContentSeed): Promise<{ faqs: number; posts: number; pages: number }> {
  const [counts] = await executor.query(
    `SELECT (SELECT count(*)::int FROM "faqs") + (SELECT count(*)::int FROM "revisions" WHERE "entity_type" = 'faq') AS faqs, (SELECT count(*)::int FROM "blog_posts") AS posts`,
  );
  const existingPages = new Set((await executor.query(`SELECT "slug" FROM "pages"`)).map((row) => String(row.slug)));

  const faqRows = Number(counts.faqs) > 0 ? [] : faqsFromSeed(seed.faqs).map((faq, index) => ({
    slug: faq.slug,
    question: faq.question,
    answer: faq.answer,
    topic: faq.topic ?? null,
    policySlug: faq.policySlug ?? null,
    source: "Brought over from the previous website as a draft",
    status: faq.status,
    sortOrder: index,
  }));
  const start = Date.now();
  const postRows = Number(counts.posts) > 0 ? [] : postsFromSeed(seed.journal).map((post, index) => ({
    slug: post.slug,
    title: post.title,
    excerpt: post.excerpt,
    body: { en: post.body },
    topics: post.topics,
    status: post.status,
    // One millisecond apart, so the articles keep the order of the file.
    createdAt: new Date(start + index),
  }));
  const pageRows = pagesFromSeed(seed.pages)
    .filter((page) => !existingPages.has(page.slug))
    .map((page) => ({ slug: page.slug, kind: page.kind, title: page.title, body: { en: page.body }, status: page.status }));

  const inserts = [
    ...chunks(faqRows, 60).map((rows) => build.insert(faqs).values(rows)),
    ...chunks(postRows, 30).map((rows) => build.insert(blogPosts).values(rows)),
    ...chunks(pageRows, 20).map((rows) => build.insert(pages).values(rows)),
    build.insert(siteSettings).values({ id: 1 }).onConflictDoNothing(),
  ].map((query) => {
    const { sql, params } = query.toSQL();
    return { text: sql, params };
  });
  const { email, phone, whatsapp, mapUrl, mapPlace, address, hours, replyTime, social } = seed.settings;
  await executor.transaction([
    ...inserts,
    {
      text: `UPDATE "site_settings" SET "email" = COALESCE("email", $1), "phone" = COALESCE("phone", $2), "whatsapp" = COALESCE("whatsapp", $3), "map_url" = COALESCE("map_url", $4), "map_place" = COALESCE("map_place", $5), "address" = COALESCE("address", $6), "hours" = COALESCE("hours", $7::jsonb), "reply_time" = COALESCE("reply_time", $8::jsonb), "social" = CASE WHEN "social" = '{}'::jsonb THEN $9::jsonb ELSE "social" END WHERE "id" = 1 AND NOT EXISTS (SELECT 1 FROM "activity_log" WHERE "action" = 'settings.save')`,
      params: [email, phone, whatsapp, mapUrl, mapPlace, address, JSON.stringify(hours), JSON.stringify(replyTime), JSON.stringify(social)],
    },
  ]);
  return { faqs: faqRows.length, posts: postRows.length, pages: pageRows.length };
}
