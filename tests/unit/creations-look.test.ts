import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CreationView, firstSizes } from "@/components/site/creations/creation-view";
import { HomeView } from "@/components/site/home/home-view";
import { markedOnHome } from "@/components/studio/creations/consent-doc";
import { PrivacyNote } from "@/components/studio/instagram/privacy-note";
import { mayBeReal, realOnProduct, shows } from "@/components/studio/media/words";
import type { Creation, CreationPicture } from "@/features/creations/types";
import { rowsOf } from "@/features/creations/wall";
import { arrangedSections, sectionFromDoc } from "@/features/home/sections";
import { localePath, type Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";

/* How the public pages of creations are laid out, and what Studio says beside them. Every entry is made up for the test and says so. */

const t = getDictionary("en");
const count = (html: string, part: string) => html.split(part).length - 1;

const photo = (id: string, more: Partial<CreationPicture> = {}): CreationPicture => ({
  id,
  picture: { src: `/uploads/${id}/900.webp`, width: 900, height: 1200, focalX: 50, focalY: 50 },
  width: 900,
  height: 1200,
  alt: { en: `Test picture ${id}` },
  caption: null,
  visualization: false,
  ...more,
});
const film = (id: string) => photo(id, { film: { src: `/uploads/${id}/video.mp4` } });
const view = (pictures: CreationPicture[], more: Partial<Creation> = {}, locale: Locale = "en") =>
  renderToStaticMarkup(createElement(CreationView, { creation: { slug: "test-entry", title: { en: "Test entry" }, pictures, ...more }, locale, t, href: (path) => localePath(locale, path), whatsapp: "https://wa.me/910000000000" }));

test("a film is never one of two small ones, and no row is made too wide for an upright one", () => {
  const shapes = [0.5625, 0.75, 1, 4 / 3, 1.5, 16 / 9, 2.2];
  let seed = 11;
  const next = (most: number) => (seed = (seed * 48271) % 2147483647) % most;
  for (let list = 0; list < 400; list += 1) {
    const pictures = Array.from({ length: 1 + next(12) }, () => shapes[next(shapes.length)]);
    const films = new Set(pictures.flatMap((_, index) => (next(4) === 0 ? [index] : [])));
    const { rows } = rowsOf(pictures, 0, films);
    assert.deepEqual(rows.flatMap((row) => row.groups.flatMap(({ from, count: held }) => Array.from({ length: held }, (_, index) => from + index))), pictures.map((_, index) => index), "every picture hangs once and in order");
    for (const { kind, from } of rows.flatMap((row) => row.groups)) {
      const small = kind === "large-left" ? [from + 1, from + 2] : kind === "large-right" ? [from, from + 1] : [];
      assert.ok(!small.some((index) => films.has(index)), `${pictures} ${[...films]}`);
    }
  }
  const [row] = rowsOf([0.5625, 2.2, 0.75, 1.5], 0, new Set([0])).rows;
  assert.ok(0.5625 / row.ratio >= 0.2, String(row.ratio));
});

test("on a phone two upright photographs stand side by side, and a film has the whole width", () => {
  const side = 'class="flex gap-5 md:flex-row lg:gap-6 flex-row';
  assert.ok(view([photo("a"), photo("b"), photo("c")]).includes(side));
  const html = view([photo("a"), film("b"), photo("c")]);
  assert.ok(!html.includes(side) && html.includes('aria-label="Play the film: Test picture b"'));
});

test("the first picture of a piece asks for a copy as wide as it is drawn", () => {
  assert.equal(firstSizes(0.75), "(min-width: 1280px) 35rem, (min-width: 1024px) 35rem, (min-width: 768px) 52vw, 92vw");
  assert.equal(firstSizes(1.5), "(min-width: 1280px) 50rem, (min-width: 1024px) 62vw, 92vw");
  assert.equal(firstSizes(16 / 9), "(min-width: 1280px) 76rem, 92vw");
});

test("what the pictures are is said under the last one, before the buttons at the end", () => {
  const at = (html: string, part: string) => html.indexOf(part);
  const one = view([photo("a")]);
  assert.ok(at(one, "Photograph of the finished piece.") < at(one, "</figure>"), "with a single picture, in its figure");
  const open = view([photo("a"), photo("b")]);
  assert.ok(at(open, "Photographs of the finished piece.") < at(open, t.creations.closingLead) && at(open, "Photographs of the finished piece.") > open.lastIndexOf("</figure>"));
  assert.equal(count(open, "Photographs of the finished piece."), 1);
  assert.equal(count(view([photo("a"), photo("b"), photo("c"), photo("d"), photo("e")]), "Photographs of the finished piece."), 1);
});

test("a short page ends with the shop, a long one with the same two buttons again", () => {
  const short = view([photo("a"), photo("b")]);
  assert.deepEqual([count(short, "wa.me"), count(short, 'href="/en/custom-order"'), count(short, 'href="/en/shop"')], [1, 1, 1]);
  const long = view(Array.from({ length: 12 }, (_, index) => photo(String(index))));
  assert.deepEqual([count(long, "wa.me"), count(long, 'href="/en/custom-order"'), count(long, 'href="/en/shop"')], [2, 2, 0]);
});

test("under a picture across the page nothing stands beside an empty place: a short story has the buttons under it, a long one fills its side alone", () => {
  const wide = photo("a", { width: 1600, height: 900, picture: { src: "/uploads/a/1600.webp", width: 1600, height: 900, focalX: 50, focalY: 50 } });
  const buttons = (words: number) => view([wide], { story: { en: "Test word. ".repeat(words).trim() } }).match(/<div class="([^"]*)"><div class="flex flex-wrap gap-3">/)?.[1] ?? "";
  assert.match(buttons(20), /lg:col-start-2 /);
  assert.match(buttons(80), /lg:col-start-1 /);
  assert.match(buttons(0), /lg:col-start-2 .*lg:justify-self-end/);
});

test("the name of a piece never waits for scrolling to be clear", () => {
  assert.doesNotMatch(view([photo("a")]).split("</h1>")[0], /\breveal\b/);
});

test("the question at the end is never set larger than the name of the piece, and stands beside a single upright picture on a tablet too", () => {
  const html = view([photo("a"), photo("b")]);
  const question = html.match(new RegExp(`<h2 class="([^"]*)">${t.creations.closingLead}`))?.[1] ?? "";
  assert.ok(question && !question.includes("text-"), question);
  const beside = "md:max-lg:grid-cols-[min(56%,calc(var(--row)*38rem))_minmax(0,1fr)]";
  assert.ok(html.includes(beside));
  assert.ok(!view([photo("a"), photo("b"), photo("c")]).includes(beside), "two pictures fill the width of a tablet");
});

test("a story that is not translated is marked as English, and one that is, is not", () => {
  const story = { en: "These are test words.", hi: "ये परीक्षण के शब्द हैं।" };
  const marked = /<div lang="en" class="[^"]*"><p class="whitespace-pre-line">These are test words\./;
  assert.match(view([photo("a")], { story }, "gu"), marked);
  assert.doesNotMatch(view([photo("a")], { story }, "hi"), /lang="en"/);
  assert.doesNotMatch(view([photo("a")], { story }), /lang=/);
});

test("the preview of the home page: a hidden section changes nothing in the others", () => {
  const page = (hidden: string[]) => {
    const sections = arrangedSections([]).map(({ key }) => ({ ...sectionFromDoc(key, { texts: {}, pictures: {} }, {}, "en"), visible: !hidden.includes(key) }));
    const cover = { id: "a", picture: photo("a").picture!, alt: "Test picture", caption: "" };
    const props: ComponentProps<typeof HomeView> = { sections, products: [], described: {}, arrivals: [], posts: [], creations: [{ slug: "test-entry", title: "Test entry", cover, featured: false }], locale: "en", t, href: (path) => localePath("en", path) };
    return renderToStaticMarkup(createElement(HomeView, props)).replace(/<[^>]+>/g, "");
  };
  assert.ok(page([]).includes("A place to start."));
  const hidden = page(["creations"]);
  assert.ok(!hidden.includes("A place to start.") && count(hidden, "Personal stories. Artful forms.") === 2, "the hidden section is drawn, and the other keeps its own heading, as on the website");
});

test("the lists of Studio mark what stands on the home page, and never a draft", () => {
  const row = (id: string, status: "published" | "draft" | "hidden", featured?: boolean) => ({ id, status, ...(featured === undefined ? {} : { featured }) });
  const marked = (rows: ReturnType<typeof markedOnHome>) => rows.flatMap((item) => (item.onHome ? [(item as unknown as { id: string }).id] : []));
  assert.deepEqual(marked(markedOnHome("testimonial", [row("a", "draft"), row("b", "hidden"), row("c", "published"), row("d", "published")])), ["c"]);
  assert.deepEqual(marked(markedOnHome("creation", [row("a", "draft", true), row("b", "published", false), row("c", "published", false), row("d", "published", false), row("e", "published", true)])), ["b", "c", "e"]);
  assert.deepEqual(marked(markedOnHome("creation", [])), []);
});

test("the library calls a real photograph what it is, and the product editor names it as the shop does", () => {
  assert.deepEqual([shows("image", true), shows("image", false), shows("video", false)], ["Design visualization", "Real photograph", "Real film"]);
  assert.equal(realOnProduct, t.shop.finishedPiece);
  assert.match(mayBeReal("image"), /^Of a finished piece, the workshop or a customer\. Never a picture made by computer\.$/);
});

test("the note about the privacy page shows every sentence with its heading, a button to copy it and the way to the editor", () => {
  const sentences = [{ heading: "Test heading one", text: "The first test sentence." }, { heading: "Test heading two", text: "The second test sentence." }];
  const html = renderToStaticMarkup(createElement(PrivacyNote, { pageId: "privacy", sentences, missing: "The test page says nothing of this." }));
  const text = html.replace(/<[^>]+>/g, "");
  for (const { heading, text: words } of sentences) assert.ok(text.includes(`Under &quot;${heading}&quot;${words}Copy: the sentence for`));
  assert.ok(text.startsWith("The test page says nothing of this.") && html.includes('href="/studio/pages/page/privacy"'));
  assert.doesNotMatch(html, /role="(alert|status)"|text-(warning|error)/, "it alarms nobody");
});
