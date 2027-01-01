import assert from "node:assert/strict";
import { test } from "node:test";
import { AppRouterContext, type AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { createElement, type ComponentProps, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { z } from "zod";
import { AddressField, asAddress } from "@/components/studio/editor/address-field";
import { afterPublishing, checkWith, editorRevisions, editorServer, newsOf, onlyMissing, openCopy, openRecord, type DocRules, type EditorServer } from "@/components/studio/editor/draft-doc";
import { EditorFrame } from "@/components/studio/editor/editor-frame";
import { Section } from "@/components/studio/editor/editor-parts";
import { LanguageTabs } from "@/components/studio/editor/language-tabs";
import { useDraftEditor, type EditorActions } from "@/components/studio/editor/use-draft-editor";
import { withoutEnd } from "@/components/studio/format";
import { statusDisplay } from "@/components/studio/status";
import { contentStatuses } from "@/db/schema";
import { faqProblems, pageProblems, postProblems } from "@/features/content/docs";

/* A record made up for these tests: a note with a title and the points under it. */
type NoteDoc = { title: string; points: string[] };
type NoteWork = Omit<NoteDoc, "points"> & { points: string[]; uids: string[] };

const noteSchema = z.object({ title: z.string().trim().max(10, "The title may be up to 10 characters."), points: z.array(z.string()) });
const noteProblems = (doc: NoteDoc) => (doc.title.trim() ? [] : ["Write the title."]);
const checkNote = (work: NoteDoc) => checkWith<NoteDoc>(noteSchema, work);
const plain: DocRules<NoteDoc, NoteDoc> = { open: (doc) => doc, check: checkNote };

const published: NoteDoc = { title: "Resin", points: ["Keep dry"] };
const note: EditorServer<NoteDoc> = { status: "published", version: 3, everPublished: true, published };

/* -------------------------------------------------------------------------- */
/* The working copy.                                                           */
/* -------------------------------------------------------------------------- */

test("a record of the database becomes plain data for the browser, with its dates written out", () => {
  const savedAt = "2027-01-01T05:25:00.000Z";
  const record = { status: "draft" as const, version: 2, publishedAt: null, published, draft: { doc: { ...published, title: "New" }, savedBy: { id: "s1", name: "Asha" }, savedAt }, pictures: {} };
  const plainly = (value: unknown) => JSON.parse(JSON.stringify(value).replaceAll("\u00a0", " "));
  assert.deepEqual(plainly(editorServer(record)), { status: "draft", version: 2, everPublished: false, published, draft: { doc: { ...published, title: "New" }, savedBy: "Asha", savedOn: "1 Jan 2027, 10:55 am" } });
  assert.ok(!("draft" in editorServer({ ...record, draft: undefined, publishedAt: new Date() })) && editorServer({ ...record, publishedAt: new Date() }).everPublished);
  assert.deepEqual(plainly(editorRevisions([{ id: "r1", createdAt: new Date(savedAt), staffName: "", changed: ["Original"] }])), [{ id: "r1", when: "1 Jan 2027, 10:55 am", by: "", changed: ["Original"] }]);
});

test("the editor opens the saved draft, else what is published, with nothing unsaved", () => {
  assert.deepEqual(openRecord(note, 0, plain).doc, published);
  const copy = openRecord({ ...note, version: 4, draft: { doc: { ...published, title: "Draft" }, savedBy: "Asha", savedOn: "today" } }, 2, plain);
  assert.deepEqual([copy.doc.title, copy.version, copy.turn], ["Draft", 4, 2]);
  const line = (title: string) => openCopy({ ...published, title }, 1, 0, plain).savedLine;
  assert.equal(line("Resin "), line("Resin"), "a space the server takes away is no change");
  assert.notEqual(line("Resin art"), line("Resin"));
  const tooLong = checkNote({ ...published, title: "x".repeat(11) });
  assert.ok(!tooLong.ok && tooLong.problems[0] === "The title may be up to 10 characters.");
  const broken = checkNote({ title: 4 } as unknown as NoteDoc);
  assert.ok(!broken.ok && broken.problems.length === 1 && /Reload the page/.test(broken.problems[0]), "no technical words reach the page, and nothing is said twice");
});

test("after publishing the page carries on where it was", () => {
  const before = { ...openRecord(note, 1, plain), doc: { ...published, title: "Resin " } };
  const same = afterPublishing(before, { ...published }, 5, plain);
  assert.equal(same.doc, before.doc, "what is on the page stays the same object, so no part is drawn afresh");
  assert.deepEqual([same.version, same.turn], [5, 1]);
  assert.equal(same.savedLine, openRecord(note, 0, plain).savedLine, "and nothing is unsaved");

  assert.equal(afterPublishing(before, { ...published, title: "Changed" }, 5, plain).doc.title, "Changed", "what the server made of it wins");
  assert.equal(afterPublishing(before, undefined, 3, plain).doc, before.doc, "nothing new was published");

  // A working copy with names of its own brings its own way of joining the two.
  const rows: DocRules<NoteDoc, NoteWork> = {
    open: (doc, turn) => ({ ...doc, uids: doc.points.map((_, index) => `${turn}-${index}`) }),
    check: checkNote,
    keep: (doc, work) => ({ ...doc, uids: work.uids }),
  };
  const named = { ...openRecord(note, 0, rows), doc: { ...published, uids: ["mine"] } };
  assert.deepEqual(afterPublishing(named, { ...published, points: ["Keep cool"] }, 4, rows).doc, { title: "Resin", points: ["Keep cool"], uids: ["mine"] });
});

test("new data from the server never takes the place of unsaved work, unless the person asked for it", () => {
  const news = (version: number, dirty: boolean, adoptFrom: number | null = null) => newsOf({ version, known: 3, dirty, adoptFrom });
  assert.equal(news(4, false), "latest");
  assert.equal(news(3, false), "keep", "the same version, read again");
  assert.equal(news(4, true), "keep", "the next save meets the two-editors check");
  assert.equal(news(4, true, 4), "theirs", "\"Open their version\"");
  assert.equal(news(5, true, 4), "theirs", "and somebody saved once more in the meantime");
  assert.equal(news(3, true, 4), "keep", "their version has not arrived yet");
});

test("what is not filled in yet waits until the owner asks to publish; what is wrong is pointed out at once", () => {
  const empty = { en: "" };
  const nothing = { type: "doc" as const, content: [] };
  const post = { slug: "a", title: empty, excerpt: empty, topics: [], coverId: null, body: { en: nothing } };
  const faq = { slug: "a", question: empty, answer: empty, topic: "", source: "", policySlug: null, sortOrder: 0 };
  const unfinished = [...pageProblems({ title: empty, body: { en: nothing }, effectiveOn: null }), ...postProblems(post), ...faqProblems(faq, { published: faq, everPublished: false })];
  assert.ok(unfinished.length >= 9 && unfinished.every(onlyMissing), unfinished.filter((problem) => !onlyMissing(problem)).join());
  const wrong = [...postProblems({ ...post, title: { en: "Title" }, excerpt: { en: "Text" }, topics: ["Care"], slug: "Not An Address" })].filter((problem) => !/text/.test(problem));
  assert.ok(wrong.length === 1 && !wrong.some(onlyMissing), wrong.join());
});

/* -------------------------------------------------------------------------- */
/* What stands around the fields.                                              */
/* -------------------------------------------------------------------------- */

const noRouter = {} as AppRouterInstance;
const draw = (node: ReactNode) => renderToStaticMarkup(createElement(AppRouterContext.Provider, { value: noRouter }, node)).replaceAll("\u00a0", " ");
/** The page's words, without its tags. */
const words = (html: string) => html.replace(/<[^>]+>/g, " ").replaceAll("&#x27;", "'").replace(/\s+/g, " ");

const unused = async (): Promise<never> => assert.fail("nothing is sent by drawing the page");
const actions: EditorActions<NoteDoc> = { save: unused, publish: unused, discard: unused, restore: unused, setStatus: unused, remove: unused };
const parts = [{ key: "text", title: "Text" }, { key: "points", title: "Points" }] as const;

type NoteEditorProps = { server?: Partial<EditorServer<NoteDoc>>; owner?: boolean; offWebsite?: string; can?: EditorActions<NoteDoc> };

function NoteEditor({ server, owner = true, offWebsite, can = actions }: NoteEditorProps) {
  const editor = useDraftEditor<NoteDoc, NoteDoc, "text" | "points">({
    what: "note",
    server: { ...note, ...server },
    owner,
    idleMinutes: 30,
    parts,
    partOf: (problem) => (/title/.test(problem) ? "text" : undefined),
    open: plain.open,
    check: checkNote,
    problems: noteProblems,
    offWebsite: () => offWebsite,
    actions: can,
  });
  const fields: ComponentProps<typeof Section> = { id: editor.ids.text, title: "Text", children: "The fields" };
  const revisions = [{ id: "r1", when: "1 Jan 2027, 10:55 am", by: "Asha", changed: ["Title"] }];
  const frame: ComponentProps<typeof EditorFrame> = {
    editor,
    trail: [{ label: "Notes", href: "/studio/notes" }],
    title: editor.work.title || "Note without a title",
    href: "/studio/notes/1",
    websiteHref: "/en/notes/resin",
    revisions: editor.everPublished ? revisions : [],
    revisionLimit: 20,
    children: createElement(Section, fields),
  };
  return createElement(EditorFrame, frame);
}
const page = (props: NoteEditorProps = {}) => words(draw(createElement(NoteEditor, props)));

test("the owner can publish, hide and delete; staff can save a draft and look", () => {
  const owner = page();
  for (const button of ["Save draft", "Publish", "Preview", "Hide", "Delete this note", "Restore as draft"]) assert.ok(owner.includes(button), button);
  assert.match(owner, /Notes Resin.*See it on the website.*Nothing is missing for publishing\..*The fields.*History.*by Asha.*Changed: Title\. This is the version on the website now\./);
  assert.ok(!owner.includes("Discard draft") && !owner.includes("Unsaved"));

  const staff = page({ owner: false });
  for (const button of ["Save draft", "Preview", "Restore as draft"]) assert.ok(staff.includes(button), button);
  for (const button of [" Publish ", " Hide ", "Delete this note"]) assert.ok(!staff.includes(button), button);
  assert.ok(staff.includes("Only the owner can publish."));
});

test("only what a kind of record can do is offered", () => {
  const { save, publish, discard, restore } = actions;
  const bare = page({ can: { save, publish, discard, restore } });
  assert.ok(!bare.includes(" Hide ") && !bare.includes("Delete") && bare.includes("Publish"), "the opening of the home page is never hidden or deleted");
  const hidden = page({ server: { status: "hidden" } });
  assert.match(hidden, /Show again.*The note is hidden\./);
  assert.ok(!hidden.includes("See it on the website"));
  assert.match(page({ offWebsite: "fewer than 2 are new" }), /Not on the website: fewer than 2 are new\./);
});

test("a record that is new, and one that was taken back to draft, each say where they stand", () => {
  const draft = { doc: { title: "", points: [] }, savedBy: "Meera", savedOn: "1 Jan 2027, 9:00 am" };
  const fresh = page({ server: { status: "draft", everPublished: false, draft } });
  assert.match(fresh, /Note without a title.*Draft Unpublished changes Draft saved by Meera on 1 Jan 2027, 9:00 am.*Before this note can be published 1 thing Write the title\..*This note has not been published yet/);
  assert.match(fresh, /Text 1 , 1 thing to do before publishing/);
  assert.ok(!fresh.includes(" Hide ") && !fresh.includes(" Show again "));
  const back = page({ server: { status: "draft" } });
  assert.ok(back.includes("Changed: Title.") && !back.includes("on the website now") && !back.includes("has not been published yet"));
});

test("a draft that cannot be read is not passed over in silence, and can be thrown away", () => {
  const lost = page({ server: { unreadableDraft: true } });
  assert.match(lost, /Discard draft.*A draft was saved that this page cannot read any more What you see here is the note as it was published last, without that draft\./);
  assert.ok(!lost.includes("Nothing is missing for publishing"), "the warning says that it cannot be published until then");
  assert.ok(!page().includes("cannot read any more"));
  assert.ok(page({ server: { unreadableDraft: true, everPublished: false, status: "draft" } }).includes("as it was first made"));
});

test("the question before hiding never ends in two marks", () => {
  assert.deepEqual(["A piece, shaped together.", "Who confirms it? ", "River Channel", "No. 4"].map(withoutEnd), ["A piece, shaped together", "Who confirms it", "River Channel", "No. 4"]);
});

test("every status has one name and one colour, and amber is kept for what may be lost", () => {
  assert.deepEqual(contentStatuses.map((status) => statusDisplay[status]), [{ label: "Draft", tone: "info" }, { label: "Published", tone: "success" }, { label: "Hidden", tone: "neutral" }]);
});

/* -------------------------------------------------------------------------- */
/* The fields several editors share.                                           */
/* -------------------------------------------------------------------------- */

test("an address is typed as it will be stored, and says what becomes of the old one", () => {
  assert.deepEqual(["Caring for  résin_art!", "-a--b-", "HELLO"].map((typed) => asAddress(typed, 120)), ["caring-for-resin-art", "a-b-", "hello"]);
  assert.equal(asAddress("abcdef", 3), "abc");
  const field = (value: string, publicSlug?: string) =>
    words(draw(createElement(AddressField, { what: "article", base: "/journal/", example: "caring-for-resin", value, onChange: () => {}, max: 120, ...(publicSlug ? { publicSlug } : {}) })));
  assert.ok(!field("new").includes("Visitors may know"));
  assert.match(field("new", "old"), /Visitors may know this article at \/journal\/ ?old\./);
  assert.match(field("old", "old"), /The page address is \/journal\/ ?old Visitors may know this address\. If you change it, the old one keeps working/);
});

test("the tabs of a long text say which languages are written, and only the open one is drawn", () => {
  const drawn: string[] = [];
  const tabs: ComponentProps<typeof LanguageTabs> = {
    label: "Text of the article",
    states: { en: "written", hi: "empty", gu: "wrong" },
    children: (lang, name) => {
      drawn.push(lang);
      return name;
    },
  };
  const html = draw(createElement(LanguageTabs, tabs));
  assert.match(words(html), /English Written Hindi Not written Gujarati Needs attention/);
  assert.deepEqual(drawn, ["en"]);
  assert.equal(html.match(/role="tab"/g)?.length, 3);
  const panels = [...html.matchAll(/role="tabpanel"[^>]* id="([^"]+)"|id="([^"]+)"[^>]*role="tabpanel"/g)].map((found) => found[1] ?? found[2]);
  assert.deepEqual([...html.matchAll(/aria-controls="([^"]+)"/g)].map((found) => found[1]), panels, "each tab names a panel that is there");
});
