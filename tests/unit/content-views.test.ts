/*
 * How the pages of the website and the forms of Studio show written content:
 * the levels of headings, the cover of an article, links to pages that are
 * hidden, sections of the home page that wait for something, and what the
 * Settings screen says of the announcement.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { getSchema } from "@tiptap/core";
import { Node } from "@tiptap/pm/model";
import { EditorState } from "@tiptap/pm/state";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import snapshot from "../../db/seed/catalogue.json" with { type: "json" };
import { ArticleView } from "@/components/site/article-view";
import { HomeView } from "@/components/site/home/home-view";
import { closedPages, InfoView } from "@/components/site/info-view";
import { RichText } from "@/components/site/rich-text";
import { newFaqFieldOf, previewNotes } from "@/components/studio/content/content-doc";
import { WaitingSection } from "@/components/studio/home/waiting-section";
import { announcementLine, detailsLine, visitorsSee } from "@/components/studio/settings/settings-doc";
import { movePicture, neighbourOf } from "@/components/studio/writing/picture-moves";
import { textParts } from "@/components/studio/writing/schema";
import type { PostDoc } from "@/features/content/docs";
import { infoPages } from "@/features/content/info-pages";
import type { DocPicture, RichDoc, RichNode } from "@/features/content/types";
import { homeSectionDefs, homeSectionKeys, sectionFromDoc, type HomeSection } from "@/features/home/sections";
import { catalogueFromSeed, localizeProduct } from "@/features/products/types";
import type { Announcement } from "@/features/settings/announcement";
import { localePath } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";

const t = getDictionary("en");
const href = (path: string) => localePath("en", path);
const shared = { locale: "en" as const, t, href };
const line = (text: string) => [{ type: "text" as const, text }];
const p = (text: string): RichNode => ({ type: "paragraph", content: line(text) });
const h = (level: 2 | 3, text: string): RichNode => ({ type: "heading", attrs: { level }, content: line(text) });
const doc = (...content: RichNode[]): RichDoc => ({ type: "doc", content });
const count = (html: string, part: string) => html.split(part).length - 1;

/* -------------------------------------------------------------------------- */
/* Headings                                                                    */
/* -------------------------------------------------------------------------- */

test("a small heading hangs under a large one only when one stands above it", () => {
  const levels = (content: RichNode[], props: object = {}) => [...renderToStaticMarkup(createElement(RichText, { doc: doc(...content), ...props })).matchAll(/<h([1-6])/g)].map((match) => Number(match[1]));
  assert.deepEqual(levels([h(3, "a"), p("b"), h(3, "c"), h(2, "d"), h(3, "e")]), [2, 2, 2, 3]);
  assert.deepEqual(levels([h(3, "a"), h(3, "b")]), [2, 2]);
  assert.deepEqual(levels([h(2, "a"), h(3, "b")]), [2, 3]);
  // A large heading with no words is not drawn, so nothing hangs under it.
  assert.deepEqual(levels([{ type: "heading", attrs: { level: 2 } }, h(3, "b")]), [2]);
  assert.deepEqual(levels([h(3, "a")], { underHeading: true }), [3]);
});

/* -------------------------------------------------------------------------- */
/* The cover of an article                                                     */
/* -------------------------------------------------------------------------- */

const id = "00000000-0000-4000-8000-000000000001";
const cover: DocPicture = { src: "/media/a.webp", width: 1200, height: 800, focalX: 50, focalY: 50, visualization: true, alt: { en: "A table by the sea" }, caption: { en: "From the library" } };
const post = { title: { en: "Caring for resin" }, excerpt: { en: "In short" }, topics: ["Care"], body: doc(p("The first words.")) };
const article = (more: Partial<ComponentProps<typeof ArticleView>["post"]> = {}) => renderToStaticMarkup(createElement(ArticleView, { post: { ...post, ...more }, related: [], ...shared }));

test("an article shows its cover between the opening words and the text", () => {
  const html = article({ cover });
  const order = ["In short", "<figure", 'alt="A table by the sea"', "<figcaption", "The first words."].map((part) => html.indexOf(part));
  assert.ok(order.every((at, index) => at > (order[index - 1] ?? -1)), `${order}`);
  assert.match(html.replace(/<[^>]+>/g, ""), /From the library\. Design visualization/);
  // It may be the largest thing on the first screen, so it is not waited for.
  assert.doesNotMatch(html, /loading="lazy"/);
  assert.match(html, /aspect-ratio:1\.5/);
  // A photograph of a finished piece is not called a visualization, and one without a caption has no empty line under it.
  assert.doesNotMatch(article({ cover: { ...cover, visualization: false, caption: null } }), /<figcaption|Design visualization/);
});

test("an article without a cover has no frame for one", () => {
  assert.doesNotMatch(article(), /<figure/);
});

test("a long title does not take the size of a page's heading", () => {
  const sizeOf = (length: number) => article({ title: { en: "a".repeat(length) } }).match(/<h1 class="([^"]*)"/)?.[1] ?? "";
  // The longest title of the articles that came with the site has 68 letters; a title may have 120.
  assert.doesNotMatch(sizeOf(70), /type-h2/);
  assert.match(sizeOf(71), /type-h2/);
});

test("a text that begins with the cover picture shows it once, with the caption written in the text", () => {
  const picture = (caption: string): RichNode => ({ type: "picture", attrs: { mediaId: id, caption } });
  const begins = { cover, pictures: { [id]: cover }, body: doc(picture("Two weeks later"), p("The first words.")) };
  const html = article(begins);
  assert.equal(count(html, "<figure"), 1);
  assert.match(html.replace(/<[^>]+>/g, ""), /Two weeks later\. Design visualization/);
  // Further down it is a picture of the text like any other, and without the cover it stays where it is.
  assert.equal(count(article({ ...begins, body: doc(p("First."), picture("")) }), "<figure"), 2);
  assert.equal(count(article({ ...begins, cover: undefined }), "<figure"), 1);
});

test("the preview of an article says when its cover has left the library", () => {
  const draft: PostDoc = { slug: "a", title: { en: "A" }, excerpt: { en: "B" }, topics: ["Care"], coverId: id, body: { en: doc(p("x")) } };
  assert.match(previewNotes({}, draft, {}, "en")[0], /^The cover picture is no longer in the library/);
  assert.deepEqual(previewNotes({}, draft, { [id]: cover }, "en"), []);
});

/* -------------------------------------------------------------------------- */
/* Information pages                                                           */
/* -------------------------------------------------------------------------- */

test("no information page leads to one that does not open", () => {
  assert.deepEqual(closedPages([{ slug: "about" }, { slug: "terms" }, { slug: "materials-care" }]), ["process"]);
  assert.deepEqual(closedPages(Object.keys(infoPages).map((slug) => ({ slug }))), []);
  const view = (slug: "about" | "process" | "materials-care", closed?: ("about" | "process" | "materials-care")[]) =>
    renderToStaticMarkup(createElement(InfoView, { slug, page: { title: { en: "Title" }, body: doc(p("Words")) }, closed, ...shared }));
  assert.match(view("about"), /href="\/en\/process"/);
  assert.doesNotMatch(view("about", ["process"]), /\/en\/process/);
  assert.match(view("about", ["process"]), /href="\/en\/materials-care"/);
  assert.doesNotMatch(view("materials-care", ["process"]), /\/en\/process/);
  // Its own main button stays, and a page with no way on has no empty row of buttons.
  assert.match(view("materials-care", ["process"]), /href="\/en\/contact"/);
  assert.doesNotMatch(view("about", ["process", "materials-care"]), /<a /);
});

/* -------------------------------------------------------------------------- */
/* The home page                                                               */
/* -------------------------------------------------------------------------- */

const products = catalogueFromSeed(snapshot).map((product) => localizeProduct(product, "en"));
const sections: HomeSection[] = homeSectionKeys.filter((key) => homeSectionDefs[key].ready).map((key) => sectionFromDoc(key, { texts: { heading: { en: `Words of ${key}` } }, pictures: {} }, {}, "en"));
const home = (props: Partial<ComponentProps<typeof HomeView>> = {}) => renderToStaticMarkup(createElement(HomeView, { sections, products, described: {}, arrivals: [], posts: [], ...shared, ...props }));

test("the preview shows the words of a section that has nothing to show yet, and the website leaves the section out", () => {
  const waiting = (section: HomeSection) => createElement(WaitingSection, { section, href });
  assert.doesNotMatch(home(), /Words of (arrivals|journal)/);
  const preview = home({ waiting });
  for (const [key, leads] of [["arrivals", "/en/shop"], ["journal", "/en/journal"]] as const) {
    assert.match(preview, new RegExp(`Words of ${key}`));
    assert.match(preview, new RegExp(`aria-labelledby="${key}-waiting".*href="${leads}"`));
  }
  // Once there is something, the section itself is drawn.
  const full = home({ waiting, arrivals: products.slice(0, 2) });
  assert.match(full, /aria-labelledby="arrivals"/);
  assert.doesNotMatch(full, /arrivals-waiting/);
});

test("what stands in New arrivals is not shown a second time while there is something else", () => {
  const arrivals = [products[3], products[40]];
  const links = (html: string, slug: string) => count(html, `href="/en/shop/${slug}"`);
  const without = home();
  const shownBefore = products.filter((product) => links(without, product.slug) > 0 && !product.featured).slice(1, 4);
  assert.ok(shownBefore.length > 1, "pieces that the page shows when there are no arrivals");
  for (const pieces of [arrivals, shownBefore]) {
    const html = home({ arrivals: pieces });
    for (const piece of pieces) assert.equal(links(html, piece.slug), 1, piece.name);
  }
  // Hidden, or with one piece only, the section is not there, and the page is as it was.
  assert.equal(home({ arrivals: shownBefore.slice(0, 1) }), without);
  const hidden = sections.filter((section) => section.key !== "arrivals");
  assert.equal(home({ sections: hidden, arrivals: shownBefore }), home({ sections: hidden }));
});

/* -------------------------------------------------------------------------- */
/* Studio                                                                      */
/* -------------------------------------------------------------------------- */

test("a picture in the text moves by one part, and what happened is said", () => {
  const schema = getSchema(textParts());
  const start = Node.fromJSON(schema, doc(p("one"), { type: "picture", attrs: { mediaId: id, caption: "" } }, p("two")));
  const editor = { state: EditorState.create({ doc: start }), view: { dispatch: (tr: EditorState["tr"]) => void (editor.state = editor.state.apply(tr)) } };
  const move = (by: -1 | 1) => {
    let at = -1;
    editor.state.doc.forEach((node, offset) => void (node.type.name === "picture" && (at = offset)));
    return movePicture(editor as never, at, by);
  };
  const order = () => editor.state.doc.children.map((node) => node.textContent || "picture");
  assert.equal(neighbourOf(start, 5, -1)?.textContent, "one");
  assert.deepEqual(move(1), { moved: true, said: "Picture moved down. It is part 3 of 3." });
  assert.deepEqual(order(), ["one", "two", "picture"]);
  assert.deepEqual(move(1), { moved: false, said: "The picture is already last." });
  move(-1);
  assert.deepEqual(move(-1), { moved: true, said: "Picture moved up. It is part 1 of 3." });
  assert.deepEqual(move(-1), { moved: false, said: "The picture is already first." });
  assert.deepEqual(order(), ["picture", "one", "two"]);
});

test("a refused new question is pointed out at its field", () => {
  const field = {
    "Write the question in English, at least 5 characters.": "question",
    "The question may be up to 300 characters.": "question",
    "The answer may be up to 5,000 characters.": "answer",
    "The topic may be up to 60 characters.": "topic",
    "The source may be up to 300 characters.": "source",
    "Write where the answer comes from, or choose the policy it rests on.": "source",
    "Choose the policy from the list.": "source",
    "Please check what you entered.": undefined,
    "Your login has ended, so nothing was changed.": undefined,
  };
  for (const [problem, at] of Object.entries(field)) assert.equal(newFaqFieldOf(problem), at, problem);
});

test("the Settings screen says what visitors see of the announcement now, not what is typed", () => {
  const on: Announcement = { text: { en: "Closed for Diwali" }, link: "", active: true };
  const off = { ...on, active: false };
  const none: Announcement = { text: { en: "" }, link: "", active: false };
  assert.match(visitorsSee(on, on), /^This is on every page/);
  assert.match(visitorsSee(off, off), /^It is switched off/);
  assert.match(visitorsSee(none, none), /^Write the text/);
  // Nothing typed is public before it is saved, in either direction.
  assert.equal(visitorsSee(off, on), "Visitors still see the saved announcement until you save.");
  assert.equal(visitorsSee(none, on), "Visitors still see the saved announcement until you save.");
  assert.equal(visitorsSee(on, off), "Visitors see it once you save.");
  assert.match(visitorsSee({ ...on, text: { en: "Open again" } }, on), /^Visitors see this once you save\. Until then/);
  assert.match(visitorsSee({ ...off, link: "/shop" }, off), /^It is switched off/);
});

test("a form of the Settings screen is unsaved only when the server would keep something else", () => {
  const details = { whatsapp: "918320404132", phone: "", email: "", address: "Surat", hours: "", replyTime: "", mapUrl: "", mapPlace: "", instagram: "" };
  assert.equal(detailsLine({ ...details, whatsapp: "+91 83204 04132", address: " Surat " }), detailsLine(details));
  assert.notEqual(detailsLine({ ...details, phone: "Surat", address: "" }), detailsLine(details), "the same words in another field are a change");
  const said: Announcement = { text: { en: "Closed" }, link: "/contact", active: true };
  assert.equal(announcementLine({ ...said, text: { en: "Closed ", hi: "" }, link: " /en/contact" }), announcementLine(said));
  assert.notEqual(announcementLine({ ...said, active: false }), announcementLine(said));
  assert.notEqual(announcementLine({ ...said, link: "no link" }), announcementLine(said));
});
