import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ArticleView, relatedPosts } from "@/components/site/article-view";
import { ContentList } from "@/components/site/content-list";
import { PolicyView } from "@/components/site/policy-view";
import { QuestionView, relatedFaqs } from "@/components/site/question-view";
import { asTopic, bulkQuestion, editorHref, faqPartOf, faqParts, hideText, pagePartOf, policyParts, postPartOf, postParts, previewNotes, textProblem, textStates, toggledTopics, versionLine } from "@/components/studio/content/content-doc";
import { readContentView, rowsInContentView, topicsOf, writeContentView, type ContentRow, type ContentView } from "@/components/studio/content/content-view";
import { DeletedQuestions } from "@/components/studio/content/deleted-questions";
import { SourceField } from "@/components/studio/content/source-field";
import { TopicField, TopicsField } from "@/components/studio/content/topic-fields";
import { checkWith } from "@/components/studio/editor/draft-doc";
import { faqDocSchema, faqProblems, pageDocSchema, pageProblems, postDocSchema, postProblems, type FaqDoc, type PageDoc, type PostDoc } from "@/features/content/docs";
import { emptyDoc, richDocLimits } from "@/features/content/rich-doc";
import type { RichDoc } from "@/features/content/types";
import { localePath } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { openNav, siteNav } from "@/lib/site-config";

const id = "3f0e9a52-6c1d-4f0b-9a55-0a2c6f1d7e11";
const written = (text: string): RichDoc => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] });
const headings = (count: number): RichDoc => ({ type: "doc", content: Array.from({ length: count }, () => ({ type: "heading" as const, attrs: { level: 2 as const }, content: [{ type: "text" as const, text: "Care" }] })) });
const toStudio: RichDoc = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "here", marks: [{ type: "link", attrs: { href: "/studio/pages/journal/1/preview" } }] }] }] };
const tooLong = written("x".repeat(richDocLimits.characters + 1));

const page: PageDoc = { title: { en: "Delivery" }, body: { en: written("We send within India.") }, effectiveOn: null };
const post: PostDoc = { slug: "caring-for-resin", title: { en: "Caring for resin" }, excerpt: { en: "How to keep it clear." }, topics: ["Care"], coverId: null, body: { en: written("Dust it.") } };
const faq: FaqDoc = { slug: "is-it-heavy", question: { en: "Is it heavy?" }, answer: { en: "A table is about 60 kg." }, topic: "Care", source: "The workshop", policySlug: null, sortOrder: 3 };

const refusedBy = (checked: { ok: boolean; problems?: string[] }) => checked.problems ?? [];

/* -------------------------------------------------------------------------- */
/* Every problem is a link to the part of the page it is about.                */
/* -------------------------------------------------------------------------- */

/** What the server adds to the checks the page makes itself, as src/features/content/records.ts words it. */
const inLibrary = "is no longer in the library. Choose another one, or take it out.";

test("every problem of a page, an article and a question leads to its part", () => {
  const long = "x".repeat(5000);
  const pageCases: [string, string[]][] = [
    ["title", [...pageProblems({ ...page, title: { en: "" } }), ...refusedBy(checkWith(pageDocSchema, { ...page, title: { en: long } }))]],
    ["text", [...pageProblems({ ...page, body: { en: toStudio, hi: headings(21), gu: emptyDoc } }), ...pageProblems({ ...page, body: { en: emptyDoc } }), ...refusedBy(checkWith(pageDocSchema, { ...page, body: { en: tooLong } })), `Picture 2 of the Hindi text ${inLibrary}`]],
    ["date", refusedBy(checkWith(pageDocSchema, { ...page, effectiveOn: "soon" }))],
  ];
  const postCases: [string, string[]][] = [
    ["title", [...postProblems({ ...post, title: { en: "" }, excerpt: { en: "" } }), ...refusedBy(checkWith(postDocSchema, { ...post, title: { en: long }, excerpt: { en: long } }))]],
    ["text", [...postProblems({ ...post, body: { en: emptyDoc } }), ...postProblems({ ...post, body: { en: toStudio } }), `Picture 1 of the English text ${inLibrary}`]],
    ["topics", [...postProblems({ ...post, topics: [] }), ...refusedBy(checkWith(postDocSchema, { ...post, topics: ["a", "b", "c", "d", "e", "f"] })), ...refusedBy(checkWith(postDocSchema, { ...post, topics: [long], coverId: "no" })), `The cover picture ${inLibrary}`]],
    ["address", [...postProblems({ ...post, slug: "Not Good" }), ...postProblems({ ...post, slug: "new" }), ...refusedBy(checkWith(postDocSchema, { ...post, slug: long })), 'Another article already uses the address "a". Choose a different address.', 'Another article had the address "a" before, and links to it still lead there. Choose a different address.']],
  ];
  const before = { published: faq, everPublished: false };
  const faqCases: [string, string[]][] = [
    ["question", [...faqProblems({ ...faq, question: { en: "" }, answer: { en: "" } }, before), ...refusedBy(checkWith(faqDocSchema, { ...faq, question: { en: long }, answer: { en: long } }))]],
    ["source", [...faqProblems({ ...faq, topic: "", source: "" }, before), ...refusedBy(checkWith(faqDocSchema, { ...faq, topic: long, source: long, policySlug: "No!" })), "Choose the policy again: the one that is linked does not exist."]],
    ["address", [...faqProblems({ ...faq, slug: "other" }, { ...before, everPublished: true }), ...faqProblems({ ...faq, slug: "a b" }, before), ...refusedBy(checkWith(faqDocSchema, { ...faq, slug: long, sortOrder: -1 })), 'Another question already uses the address "a". Choose a different address.']],
  ];
  const inPart = (partOf: (problem: string) => string | undefined, parts: readonly { key: string }[], cases: [string, string[]][]) => {
    for (const [part, problems] of cases) {
      assert.ok(problems.length > 0 && parts.some(({ key }) => key === part), part);
      for (const problem of problems) assert.equal(partOf(problem), part, problem);
    }
    assert.deepEqual(new Set(cases.map(([part]) => part)), new Set(parts.map(({ key }) => key)), "every part is tried");
  };
  inPart(pagePartOf, policyParts, pageCases);
  inPart(postPartOf, postParts, postCases);
  inPart(faqPartOf, faqParts, faqCases);
  assert.equal(pagePartOf("The saved draft cannot be read. Save your changes again, or discard the draft."), undefined);
});

test("a problem of a long text is shown in its own language, and the tab says where to look", () => {
  const body = { en: written("Dust it."), hi: headings(21) };
  const [problem] = pageProblems({ ...page, body });
  assert.match(problem, /^The Hindi text has 21 large headings/);
  const [link] = pageProblems({ ...page, body: { en: written("Dust it."), gu: toStudio } });
  assert.equal(link, "A link leads to a page inside Studio, in the Gujarati text. Use the page's address on the website, such as /journal/caring-for-resin.");
  assert.deepEqual([textProblem([link], "gu"), textProblem([link], "en")], [link, undefined]);
  assert.deepEqual([textProblem([problem], "hi"), textProblem([problem], "en"), textProblem([problem], "gu")], [problem, undefined, undefined]);
  assert.deepEqual(textStates(body, [problem]), { en: "written", hi: "wrong", gu: "empty" });
  assert.deepEqual(textStates({ en: emptyDoc, gu: tooLong }, []), { en: "empty", hi: "empty", gu: "wrong" }, "a text that is too long is wrong before anyone asks to publish");
  assert.equal(textStates({ en: emptyDoc }, ["Write the text in English."]).en, "wrong");
});

/* -------------------------------------------------------------------------- */
/* Topics and sources.                                                         */
/* -------------------------------------------------------------------------- */

test("a new topic is tidied, and one that is in use already is not made twice", () => {
  assert.equal(asTopic("  Wedding \n flowers ", ["Care"]), "Wedding flowers");
  assert.equal(asTopic("care", ["Care", "Colour"]), "Care");
  assert.equal(asTopic("   ", ["Care"]), "");
});

test("an article takes up to five topics, the main one first", () => {
  const five = ["a", "b", "c", "d", "e"];
  assert.deepEqual(toggledTopics(["a"], "b", 5), ["a", "b"]);
  assert.deepEqual(toggledTopics(["a", "b"], "a", 5), ["b"]);
  assert.equal(toggledTopics(five, "f", 5), five);
  assert.equal(toggledTopics(five, "", 9), five);

  const nothing = () => {};
  const field = (value: string[]) => renderToStaticMarkup(createElement(TopicsField, { value, onChange: nothing, inUse: ["Care", "Colour", "Gifts"] }));
  const names = [...field(["Gifts", "New one"]).matchAll(/aria-pressed="(true|false)"[^>]*>(?:<svg.*?<\/svg>)?([^<]+)/g)].map(([, ticked, name]) => `${name} ${ticked}`);
  assert.deepEqual(names, ["Gifts true", "New one true", "Care false", "Colour false"], "the ticked ones stand first, also one that no list knows");
  assert.match(field(["Gifts", "Care"]), /Main topic/);
  assert.doesNotMatch(field(["Gifts"]), /Main topic|up to 5 topics\./);
  const full = field(["Gifts", "Care", "x", "y", "z"]);
  assert.match(full, /An article may have up to 5 topics\. Take a tick away/);
  assert.equal(full.match(/aria-disabled="true"/g)?.length, 2, "the last one that is not ticked, and the button for a new one");
  assert.match(renderToStaticMarkup(createElement(TopicField, { value: "Only here", onChange: nothing, inUse: ["Care"] })), /<option value="Only here" selected="">/, "a topic that is not in use elsewhere can still be seen");
});

test("where an answer comes from is shown as it is stored, and missing sources are pointed out", () => {
  const field = (value: ComponentProps<typeof SourceField>["value"]) => renderToStaticMarkup(createElement(SourceField, { value, onChange: () => {}, policies: [{ slug: "delivery", title: "Delivery and installation" }] }));
  assert.match(field({ source: "", policySlug: null }), /It is not written down yet where this answer comes from/);
  assert.match(field({ source: "Agreed in March", policySlug: null }), /value="Agreed in March"/);
  const both = field({ source: "From the old website", policySlug: "delivery" });
  assert.match(both, /<option value="delivery" selected="">Delivery and installation/);
  assert.match(both, /Also noted: From the old website/);
  assert.match(field({ source: "", policySlug: "gone" }), /A policy that does not exist any more/);
});

/* -------------------------------------------------------------------------- */
/* The lists.                                                                  */
/* -------------------------------------------------------------------------- */

const row = (slug: string, part: Partial<ContentRow> = {}): ContentRow => ({ id, slug, title: slug, topics: ["Care"], status: "draft", version: 1, hasDraft: false, changed: "", changedAt: 0, published: "", publishedAt: null, path: `/faq/${slug}`, ...part });
const everything: ContentView = { q: "", status: "", topic: "", draft: false, sort: null, page: 1 };

test("the address holds the whole view of a list, and nothing it does not know", () => {
  const view: ContentView = { q: "room & light", status: "hidden", topic: "Colour & light", draft: true, sort: { column: "changed", descending: true }, page: 3 };
  const read = (text: string) => readContentView(new URLSearchParams(text), ["Care", "Colour & light"], ["title", "changed"]);
  assert.deepEqual(read(writeContentView(view)), view);
  assert.equal(writeContentView(everything), "");
  assert.deepEqual(read("status=gone&topic=Nothing&sort=secret&dir=desc&page=-2&kind=faq"), everything);
});

test("120 questions are searched and filtered by title, topic, address and status", () => {
  const rows = Array.from({ length: 120 }, (_, index) => row(`question-${index + 1}`, { title: `Question ${index + 1}`, topics: index % 2 ? ["Care"] : ["Colour and light"], status: index < 30 ? "published" : "draft", hasDraft: index === 3 }));
  const found = (part: Partial<ContentView>) => rowsInContentView(rows, { ...everything, ...part }).length;
  assert.deepEqual([found({}), found({ status: "published" }), found({ topic: "Care" }), found({ draft: true }), found({ q: "  COLOUR 117 " }), found({ q: "question-118" }), found({ q: "nothing" })], [120, 30, 60, 1, 1, 1, 0]);
  assert.deepEqual(topicsOf([row("a", { topics: ["Gifts", "Care"] }), row("b"), row("c", { topics: [] })]), ["Care", "Gifts"]);
  assert.equal(rowsInContentView([row("about", { title: "Art for the way you live.", menuName: "Our story" })], { ...everything, q: "our story" }).length, 1, "a page is found by its name in the menu");
});

test("a page is opened by its address, an article and a question by what never changes", () => {
  assert.deepEqual((["page", "post", "faq"] as const).map((kind) => editorHref(kind, { id, slug: "terms" })), ["/studio/pages/page/terms", `/studio/pages/journal/${id}`, `/studio/pages/questions/${id}`]);
});

test("a change of several records asks about those that visitors will notice", () => {
  const published = row("a", { status: "published" });
  const waiting = row("b", { status: "published", hasDraft: true });
  const draft = row("c");
  assert.equal(bulkQuestion("faq", "hidden", [draft]), undefined, "hiding a draft changes nothing for visitors");
  assert.equal(bulkQuestion("faq", "published", [published]), undefined);
  assert.deepEqual([bulkQuestion("faq", "published", [draft])?.title, bulkQuestion("faq", "published", [draft])?.text], ["Publish 1 question?", "Visitors can read it on the website straight away."]);
  const both = bulkQuestion("post", "published", [published, waiting, draft]);
  assert.equal(both?.title, "Publish 2 articles?");
  assert.match(String(both?.text), /Unpublished changes, which 1 article has, are published too\./);
  assert.match(String(bulkQuestion("page", "published", [draft])?.text), /A policy that has no date yet applies from today\./);
  const hide = bulkQuestion("page", "hidden", [published, waiting, draft]);
  assert.equal(hide?.title, "Hide 2 pages?");
  assert.match(String(hide?.text), /^Of the 3 ticked pages, only 2 are published now\. They leave the website .* the links to them in the menu/);
  assert.match(String(bulkQuestion("faq", "draft", [published])?.text), /^It leaves the website until you publish it again\. Nothing is deleted\.$/);
  assert.match(hideText("page", "privacy", "policy"), /the one on the order form/);
  assert.doesNotMatch(hideText("page", "terms", "policy"), /order form/);
});

/* -------------------------------------------------------------------------- */
/* Previews and the public pages they are drawn with.                          */
/* -------------------------------------------------------------------------- */

test("a preview says which version it shows and what visitors see meanwhile", () => {
  const savedAt = "2027-01-01T05:25:00.000Z";
  const draft = { doc: post, savedBy: { id: "s", name: "Meera" }, savedAt };
  const line = (part: Partial<Parameters<typeof versionLine>[0]>) => versionLine({ kind: "post", status: "draft", publishedAt: null, ...part }).replaceAll("\u00a0", " ");
  assert.equal(line({}), "This is the article as it was first made. The article is not published yet, so visitors do not see it.");
  assert.equal(line({ status: "published", publishedAt: new Date() }), "This is the published version, as visitors see it now.");
  assert.equal(line({ status: "published", publishedAt: new Date(), draft }), "This is the draft saved by Meera on 1 Jan 2027, 10:55 am. Visitors still see the published version.");
  assert.match(line({ status: "hidden", publishedAt: new Date() }), /published last\. The article is hidden/);
  assert.match(line({ publishedAt: new Date() }), /published last\. The article is a draft again/);

  const pictured: RichDoc = { type: "doc", content: [{ type: "picture", attrs: { mediaId: id, caption: "" } }] };
  assert.deepEqual(previewNotes({}, { ...post, body: { en: written("x"), hi: pictured } }, {}, "en"), [], "only the language that is shown counts");
  assert.match(previewNotes({}, { ...post, body: { en: written("x"), hi: pictured } }, {}, "hi")[0], /^A picture in the text is no longer in the library/);
  assert.match(previewNotes({ pageKind: "policy" }, page, {}, "en")[0], /No date is chosen/);
  assert.deepEqual(previewNotes({ pageKind: "info" }, page, {}, "en"), []);
});

test("an article, a policy and a question are read in the page's language, else wholly in English", () => {
  const shared = (locale: "en" | "hi" | "gu") => ({ locale, t: getDictionary(locale), href: (path: string) => localePath(locale, path) });
  const { body, ...rest } = { ...post, body: { en: written("Dust it."), hi: written("धूल साफ़ करें।") } };
  const posts = ["a", "b", "caring-for-resin"].map((slug) => ({ slug, title: { en: `Article ${slug}` }, excerpt: { en: "" }, topics: [slug === "b" ? "Gifts" : "Care"], status: "published" as const }));
  const related = relatedPosts("caring-for-resin", "Care", posts);
  assert.deepEqual(related.map((other) => other.slug), ["a"]);
  assert.deepEqual(relatedPosts("a", undefined, posts), []);
  const article = (locale: "hi" | "gu") => renderToStaticMarkup(createElement(ArticleView, { post: { ...rest, body: body.en, bodyIn: { hi: body.hi } }, related, ...shared(locale) }));
  assert.match(article("hi"), /धूल साफ़ करें।/);
  assert.doesNotMatch(article("hi"), /Dust it/);
  assert.match(article("gu"), /<div lang="en"[^>]*>.*Dust it/);
  assert.match(article("gu"), /href="\/gu\/journal\/a"/);

  const policy = (effectiveOn?: string) => renderToStaticMarkup(createElement(PolicyView, { page: { title: page.title, body: page.body.en, effectiveOn }, others: [{ slug: "terms", title: { en: "Terms" } }], ...shared("en") }));
  assert.match(policy("2027-01-05"), /In effect from 5 January 2027\./);
  assert.match(policy(), /Not yet in effect\..*We send within India\..*href="\/en\/policies\/terms"/);

  const faqs = [{ slug: "b", question: { en: "Other?" }, answer: { en: "Yes." }, topic: "Care", status: "published" as const }];
  assert.deepEqual([relatedFaqs("b", "Care", faqs).length, relatedFaqs("a", "Care", faqs).length, relatedFaqs("a", "", faqs).length], [0, 1, 0]);
  const question = renderToStaticMarkup(createElement(QuestionView, { faq: { question: faq.question, answer: { en: "One.\n\n\nTwo." }, topic: "Care" }, policy: { slug: "delivery", title: { en: "Delivery" } }, related: faqs, ...shared("en") }));
  assert.match(question, /<p class="type-lead">One\.<\/p><p class="text-muted">Two\.<\/p>/);
  assert.match(question, /href="\/en\/policies\/delivery"/);
});

/* -------------------------------------------------------------------------- */
/* Nothing in it yet.                                                          */
/* -------------------------------------------------------------------------- */

test("a journal or a list of questions with nothing in it has no link in the menu, and blames no search", () => {
  const paths = (open: Parameters<typeof openNav>[0]) => openNav(open).map((item) => item.path);
  assert.deepEqual(paths({ pages: new Set(["about", "privacy"]), journal: 1, faq: 120, creations: true, testimonials: true }), siteNav.map((item) => item.path));
  assert.deepEqual(paths({ pages: new Set(), journal: 0, faq: 0, creations: false, testimonials: false }), ["/shop", "/saved", "/contact"]);

  const labels = { ...getDictionary("en").content, search: "Search the journal", empty: "No articles yet." };
  const empty = renderToStaticMarkup(createElement(ContentList, { items: [], labels }));
  assert.match(empty, />No articles yet\.</);
  assert.doesNotMatch(empty, /<input|<select|results|Nothing matches/);
  assert.match(renderToStaticMarkup(createElement(ContentList, { items: [{ href: "/en/journal/a", title: "A", text: "", topics: [], draft: false }], labels })), /<input.*1 result/);
});

test("the last words of a deleted question can be read, in every language, with the draft that was waiting", () => {
  const doc: FaqDoc = { slug: "is-it-safe", question: { en: "Is it safe?", hi: "क्या यह सुरक्षित है?" }, answer: { en: "Yes." }, topic: "Care", source: "The maker's guide", policySlug: null, sortOrder: 1 };
  const shown = renderToStaticMarkup(createElement(DeletedQuestions, { questions: [{ id, deletedAt: new Date("2027-01-05T10:00:00Z"), deletedBy: "Owner", doc, draft: { ...doc, answer: { en: "Yes, once it has cured." } } }] }));
  for (const words of ["Deleted questions (1)", "Is it safe?", "क्या यह सुरक्षित है?", "Yes.", "Yes, once it has cured.", "Care", "The maker&#x27;s guide", "/faq/is-it-safe", "by Owner"]) assert.ok(shown.includes(words), words);
  assert.ok(!shown.startsWith("<details open"));
  assert.equal(renderToStaticMarkup(createElement(DeletedQuestions, { questions: [] })), "");
});
