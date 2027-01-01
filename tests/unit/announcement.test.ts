import assert from "node:assert/strict";
import { test } from "node:test";
import { staff as staffTable } from "../../src/db/schema";
import { announcementIn, announcementSchema, type Announcement } from "../../src/features/settings/announcement";
import { readAnnouncement, readSettings, saveAnnouncement, saveSettings } from "../../src/features/settings/studio";
import type { Staff } from "../../src/features/staff/store";
import { createNeonTestDatabase } from "../helpers/neon-database";

const site = "https://rivya.example";
const schema = announcementSchema(site);
const closed: Announcement = { text: { en: "Closed for Diwali, 7 to 12 November", hi: "दीवाली पर बंद" }, link: "/contact", active: true };

test("the announcement is drawn only when it is switched on and has words", () => {
  assert.deepEqual(announcementIn(closed, "en"), { text: closed.text.en, locale: "en", link: { href: "/en/contact", external: false } });
  assert.deepEqual(announcementIn(closed, "hi"), { text: "दीवाली पर बंद", locale: "hi", link: { href: "/hi/contact", external: false } });
  assert.deepEqual(announcementIn(closed, "gu"), { text: closed.text.en, locale: "en", link: { href: "/gu/contact", external: false } }, "without a translation the English words, and it says that they are English");
  assert.deepEqual(announcementIn({ ...closed, link: "" }, "en"), { text: closed.text.en, locale: "en" });
  assert.deepEqual(announcementIn({ ...closed, link: "https://example.com/a" }, "gu")?.link, { href: "https://example.com/a", external: true });
  assert.equal(announcementIn({ ...closed, active: false }, "en"), null);
  assert.equal(announcementIn({ ...closed, text: { en: "" } }, "en"), null);
});

test("what the owner may write, and where its link may lead", () => {
  const link = (typed: string) => {
    const parsed = schema.safeParse({ ...closed, link: typed });
    return parsed.success ? parsed.data.link : parsed.error.issues[0].message;
  };
  const refused = "Use a page of this website, such as /shop, or a link that starts with https://.";
  assert.deepEqual(["", " /shop ", "/hi/shop?category=tables", `${site}/en/journal/a`, "https://example.com", "www.example.com"].map(link), ["", "/shop", "/shop?category=tables", "/journal/a", "https://example.com", "https://www.example.com"]);
  for (const typed of ["http://example.com", "javascript:alert(1)", "//example.com", "/\\example.com", "mailto:a@example.com", "/studio", "/studio/orders", "shop", "https://a b"]) assert.equal(link(typed), refused, typed);

  const message = (value: unknown) => schema.safeParse(value).error?.issues[0].message;
  assert.equal(message({ ...closed, text: { en: "x".repeat(141) } }), "The announcement may be up to 140 characters.");
  assert.equal(message({ ...closed, text: { en: " " } }), "Write the announcement in English.");
  assert.equal(message({ text: { en: "", hi: "दीवाली" }, link: "", active: false }), "Write the announcement in English.");
  assert.equal(message({ text: { en: "", hi: "", gu: "" }, link: "", active: false }), undefined, "it may be emptied");
});

test("only the owner changes it, and the contact details stay as they are", async () => {
  const { db } = await createNeonTestDatabase();
  const rows = await db
    .insert(staffTable)
    .values([{ login: "o", name: "Owner", passwordHash: "x", role: "owner" }, { login: "h", name: "Helper", passwordHash: "x", role: "staff" }])
    .returning({ id: staffTable.id, login: staffTable.login, name: staffTable.name, role: staffTable.role });
  const [owner, helper] = rows as [Staff, Staff];

  assert.deepEqual(await readAnnouncement(db, owner), { text: { en: "" }, link: "", active: false }, "off until the owner writes one");
  assert.equal(await readAnnouncement(db, helper), "forbidden");
  assert.equal(await saveAnnouncement(db, helper, closed), "forbidden");
  const details = { ...(await readSettings(db)), email: "a@example.com", hours: "By appointment" };
  await saveSettings(db, details);
  assert.equal(await saveAnnouncement(db, owner, closed), "done");
  assert.deepEqual(await readAnnouncement(db, owner), closed);
  assert.deepEqual(await readSettings(db), details);
  await saveSettings(db, { ...details, email: "" });
  assert.deepEqual(await readAnnouncement(db, owner), closed, "and the other way round");
  assert.equal(await saveAnnouncement(db, owner, { text: { en: "" }, link: "", active: false }), "done");
  assert.deepEqual(await readAnnouncement(db, owner), { text: { en: "" }, link: "", active: false });
});
