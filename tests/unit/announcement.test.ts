import assert from "node:assert/strict";
import { test } from "node:test";
import { siteSettings, staff as staffTable } from "../../src/db/schema";
import { announcementIn, announcementSchema, type Announcement } from "../../src/features/settings/announcement";
import { readAnnouncement, readSettings, saveAnnouncement, saveSettings, settingsActions, settingsSchema, type SettingsInput } from "../../src/features/settings/studio";
import { logActivity, type Staff } from "../../src/features/staff/store";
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

/** An empty database with an owner and a staff member, and what the activity log would say of a change. */
async function settings() {
  const { db } = await createNeonTestDatabase();
  const rows = await db
    .insert(staffTable)
    .values([{ login: "o", name: "Owner", passwordHash: "x", role: "owner" }, { login: "p", name: "Partner", passwordHash: "x", role: "owner" }, { login: "h", name: "Helper", passwordHash: "x", role: "staff" }])
    .returning({ id: staffTable.id, login: staffTable.login, name: staffTable.name, role: staffTable.role });
  const [owner, partner, helper] = rows as [Staff, Staff, Staff];
  return { db, owner, partner, helper };
}
const done = { ok: true };
const nothing: Announcement = { text: { en: "" }, link: "", active: false };

test("only the owner changes it, and the contact details stay as they are", async () => {
  const { db, owner, helper } = await settings();

  assert.deepEqual(await readAnnouncement(db, owner), nothing, "off until the owner writes one");
  assert.equal(await readAnnouncement(db, helper), "forbidden");
  assert.deepEqual(await saveAnnouncement(db, helper, closed), { ok: false, reason: "forbidden" });
  const details = { ...(await readSettings(db)), email: "a@example.com", hours: "By appointment" };
  assert.deepEqual(await saveSettings(db, helper, details), { ok: false, reason: "forbidden" });
  assert.deepEqual(await saveSettings(db, owner, details), done);
  assert.deepEqual(await saveAnnouncement(db, owner, closed), done);
  assert.deepEqual(await readAnnouncement(db, owner), closed);
  assert.deepEqual(await readSettings(db), details);
  await saveSettings(db, owner, { ...details, email: "" });
  assert.deepEqual(await readAnnouncement(db, owner), closed, "and the other way round");
  assert.deepEqual(await saveAnnouncement(db, owner, nothing), done);
  assert.deepEqual(await readAnnouncement(db, owner), nothing);
});

test("of two owners the second is told who was first, and may save all the same", async () => {
  const { db, owner, partner } = await settings();
  const opened = await readAnnouncement(db, owner);
  assert.ok(opened !== "forbidden");

  assert.deepEqual(await saveAnnouncement(db, owner, closed, opened), done);
  await logActivity(db, owner, settingsActions.announcement, "Put an announcement on the website");
  assert.deepEqual(await saveAnnouncement(db, owner, closed, opened), done, "the same once more: the first answer may have been lost");

  const theirs: Announcement = { text: { en: "New colours" }, link: "", active: true };
  const refused = await saveAnnouncement(db, partner, theirs, opened);
  assert.ok(!refused.ok && refused.reason === "conflict");
  assert.equal(refused.by, "Owner");
  assert.ok(Math.abs(Date.now() - Date.parse(refused.at)) < 60_000);
  assert.deepEqual(await readAnnouncement(db, owner), closed, "and nothing was written");
  // Every part of it counts, also a translation and whether it is shown.
  for (const other of [{ ...closed, active: false }, { ...closed, link: "" }, { ...closed, text: { en: closed.text.en } }]) assert.equal((await saveAnnouncement(db, partner, theirs, other)).ok, false);

  assert.deepEqual(await saveAnnouncement(db, partner, theirs), done, "save mine anyway");
  assert.deepEqual(await readAnnouncement(db, owner), theirs);
});

test("a change of the contact details is noticed by its own form only, and keeps what the form does not show", async () => {
  const { db, owner, partner } = await settings();
  await db.insert(siteSettings).values({ id: 1, phone: "0261 123", hours: { en: "By appointment", hi: "समय लेकर" }, social: { instagram: "https://instagram.com/a", youtube: "https://youtube.com/b" } });
  const details = await readSettings(db);
  const notice = await readAnnouncement(db, owner);
  assert.ok(notice !== "forbidden");

  assert.deepEqual(await saveAnnouncement(db, owner, closed, notice), done);
  const mine = { ...details, whatsapp: "918320404132", hours: "Every morning", instagram: "" };
  assert.deepEqual(await saveSettings(db, owner, mine, details), done, "the announcement saved meanwhile is no change of the details");
  const [row] = await db.select().from(siteSettings);
  assert.deepEqual([row.hours, row.social, row.announcementActive], [{ en: "Every morning", hi: "समय लेकर" }, { youtube: "https://youtube.com/b" }, true]);

  // The page may hold what was saved as it was typed.
  assert.deepEqual(await saveSettings(db, owner, { ...mine, phone: "0261 456" }, { ...mine, whatsapp: "+91 83204 04132", phone: " 0261 123 " }), done);

  const late = await saveSettings(db, partner, { ...details, email: "b@example.com" }, details);
  assert.ok(!late.ok && late.reason === "conflict");
  assert.equal(late.by, "Someone else", "no line of the activity log says who it was");
  assert.equal((await readSettings(db)).phone, "0261 456");
  assert.deepEqual(await saveSettings(db, partner, { ...details, email: "b@example.com" }), done);
  assert.equal((await readSettings(db)).phone, "0261 123");
});

test("what is wrong with a contact detail is said in plain English, under its field", () => {
  const wrong = (values: Partial<SettingsInput>) =>
    (settingsSchema.safeParse({ whatsapp: "", phone: "", email: "", address: "", hours: "", replyTime: "", mapUrl: "", mapPlace: "", instagram: "", ...values }).error?.issues ?? []).map((issue) => [issue.path.join("."), issue.message]);
  assert.deepEqual(wrong({}), [], "every detail may be left empty");
  assert.deepEqual(wrong({ whatsapp: "12345", phone: "1".repeat(31), email: "a@b", mapUrl: "javascript:alert(1)", instagram: "http://instagram.com/a" }), [
    ["whatsapp", "The WhatsApp number must have 10 to 15 digits, with the country code."],
    ["phone", "The phone number may be up to 30 characters."],
    ["email", "Enter an email address such as name@example.com."],
    ["mapUrl", "The Google Maps link must be a full address that starts with https://."],
    ["instagram", "The Instagram link must be a full address that starts with https://."],
  ]);
  assert.equal(schema.safeParse({ text: { en: "" }, link: "", active: true }).error?.issues[0].path[0], "text");
});
