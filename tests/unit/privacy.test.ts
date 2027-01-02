import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { eq } from "drizzle-orm";
import { neonExecutor } from "../../src/db/neon-executor";
import { pages, staff as staffTable } from "../../src/db/schema";
import { seedContentIfMissing } from "../../src/db/seed";
import { discardRecordDraft, getStudioRecord, publishRecord, saveRecordDraft } from "../../src/features/content/records";
import type { RichDoc } from "../../src/features/content/types";
import { consentPrivacy } from "../../src/features/creations/consent";
import { consentMissingInPrivacy } from "../../src/features/creations/studio";
import { privacySentences } from "../../src/features/instagram/rules";
import { missingInPrivacy } from "../../src/features/instagram/studio";
import { orderPrivacy, ordersMissingInPrivacy } from "../../src/features/orders/privacy";
import type { Staff } from "../../src/features/staff/store";
import { translationFiles } from "../../src/i18n/dictionaries";
import { createNeonTestDatabase, url } from "../helpers/neon-database";

/* What the privacy page has to say before Instagram posts and customers' words are shown, and the note that reminds the owner of it. */

type SeedPage = { slug: string; sections: { heading: string; paragraphs: string[] }[] };
const seed = (name: string) => JSON.parse(readFileSync(`db/seed/content/${name}.json`, "utf8"));

test("the sentences to copy are those a new database starts with, under the headings they name", () => {
  const privacy = (seed("pages") as SeedPage[]).find((page) => page.slug === "privacy");
  for (const { heading, text } of [...privacySentences, ...consentPrivacy, ...orderPrivacy]) {
    assert.ok(privacy?.sections.find((section) => section.heading === heading)?.paragraphs.includes(text), `"${heading}" holds: ${text}`);
  }
  // They name the two buttons as the website does.
  const { show, always } = translationFiles.en.instagram;
  assert.ok(privacySentences[0].text.includes(`press ${show} or ${always}.`) && privacySentences[1].text.includes(`choose ${always},`));
});

const text = (words: string): RichDoc => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: words }] }] });

test("the note goes by what visitors read on the privacy page, or by what is being written while it is not published", async () => {
  const { db } = await createNeonTestDatabase();
  const person = (name: string, role: "owner" | "staff") => ({ login: `${name}@example.com`.toLowerCase(), name, passwordHash: "x", role });
  const [owner] = (await db.insert(staffTable).values(person("Owner", "owner")).returning({ id: staffTable.id, login: staffTable.login, name: staffTable.name, role: staffTable.role })) as Staff[];
  const missing = async () => [await missingInPrivacy(db, owner), await consentMissingInPrivacy(db, owner)];
  const ordersMissing = () => ordersMissingInPrivacy(db, owner);
  const [lacks, fine] = [{ pageId: "privacy" }, null];
  assert.deepEqual(await missing(), [fine, fine], "without the page there is nothing to remind of");

  await seedContentIfMissing(neonExecutor(url), { faqs: seed("faqs"), journal: seed("journal"), pages: seed("pages"), settings: seed("settings") });
  assert.deepEqual(await missing(), [fine, fine], "a new database starts with the sentences");
  assert.equal(await ordersMissing(), fine);

  // The text of a database from before this, never published.
  await db.update(pages).set({ body: { en: text("We keep your order for 12 months."), hi: text("Instagram, permission") } }).where(eq(pages.slug, "privacy"));
  assert.deepEqual(await missing(), [lacks, lacks], "a translation does not count, because everybody can read the English one");
  assert.deepEqual(await ordersMissing(), lacks);
  const open = async () => (await getStudioRecord(db, owner, "page", "privacy"))!;
  const write = async (words: string) => {
    const page = await open();
    const saved = await saveRecordDraft(db, owner, "page", page.id, page.version, { ...page.published, body: { en: text(words) } });
    assert.ok(saved.ok);
    return { id: page.id, version: saved.version };
  };
  let draft = await write("Posts of INSTAGRAM load when you ask for them.");
  assert.deepEqual(await missing(), [fine, lacks], "before it is published the draft counts");
  assert.ok((await publishRecord(db, owner, "page", draft.id, draft.version)).ok);
  assert.deepEqual(await missing(), [fine, lacks]);

  // Once it is published only what visitors read counts.
  draft = await write("With your permission we show your words.");
  assert.deepEqual(await missing(), [fine, lacks]);
  assert.ok((await discardRecordDraft(db, owner, "page", draft.id, draft.version)).ok);
  draft = await write("With your permission we show your words.");
  assert.ok((await publishRecord(db, owner, "page", draft.id, draft.version)).ok);
  assert.deepEqual(await missing(), [lacks, fine]);
});
