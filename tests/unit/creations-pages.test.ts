import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CreationView, otherCreations } from "@/components/site/creations/creation-view";
import { CreationsView } from "@/components/site/creations/creations-view";
import { HomeView } from "@/components/site/home/home-view";
import { Quote, quoteSize } from "@/components/site/testimonials/quote";
import { TestimonialsView } from "@/components/site/testimonials/testimonials-view";
import { pictureIn, type Creation, type CreationPicture, type CreationSummary } from "@/features/creations/types";
import { groupOf, rowsOf, shapeOf, wallOf } from "@/features/creations/wall";
import { arrangedSections, sectionFromDoc } from "@/features/home/sections";
import { accountName } from "@/features/instagram/account";
import { postOf } from "@/features/instagram/load";
import type { InstagramPost } from "@/features/instagram/rules";
import { slugPattern } from "@/features/products/doc";
import type { Testimonial } from "@/features/testimonials/types";
import { localePath, type Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { openNav, siteNav } from "@/lib/site-config";
import { slugParams } from "@/lib/static-params";

/* The public pages of creations and testimonials, and their places on the home page. Every entry is made up for the test and says so. */

const t = getDictionary("en");
const page = (locale: Locale) => ({ locale, t: getDictionary(locale), href: (path: string) => localePath(locale, path) });
const count = (html: string, part: string | RegExp) => html.split(part).length - 1;
const headings = (html: string, level: 1 | 2 | 3) => [...html.matchAll(new RegExp(`<h${level}[^>]*>(.*?)</h${level}>`, "g"))].map((match) => match[1].replace(/<[^>]+>/g, ""));

const picture = (id: string, { width = 900, height = 1200, film = false, still = true, caption }: { width?: number; height?: number; film?: boolean; still?: boolean; caption?: string } = {}): CreationPicture => ({
  id,
  picture: still ? { src: `/uploads/${id}/${width}.webp`, srcSet: `/uploads/${id}/${width}.webp ${width}w`, width, height, focalX: 50, focalY: 50 } : null,
  width,
  height,
  ...(film ? { film: { src: `/uploads/${id}/video.mp4` } } : {}),
  alt: { en: `Test picture ${id}` },
  caption: caption ? { en: caption } : null,
  visualization: false,
});
const piece = (name: string, more: Partial<CreationSummary> = {}, film = false): CreationSummary => ({
  slug: `test-entry-${name}`,
  title: `Test entry ${name}`,
  cover: pictureIn(picture(name, { film }), "en") as CreationSummary["cover"],
  featured: false,
  ...more,
});
const testimonial = (id: string, more: Partial<Testimonial> = {}): Testimonial => ({ id, quote: `Test words ${id}.`, quoteLang: "en", name: `Test person ${id}`, ...more });

/* -------------------------------------------------------------------------- */
/* The wall                                                                    */
/* -------------------------------------------------------------------------- */

test("the wall: every picture hangs once and in order, and only the last row may leave room", () => {
  const shapes = [0.5625, 0.75, 1, 4 / 3, 1.5, 16 / 9, 2.2];
  let seed = 7;
  const next = (most: number) => (seed = (seed * 48271) % 2147483647) % most;
  for (let list = 0; list < 400; list += 1) {
    const pictures = Array.from({ length: 1 + next(30) }, () => shapes[next(shapes.length)]);
    const wall = wallOf(pictures);
    assert.ok(wall);
    const groups = [wall.first, ...wall.rows.flatMap((row) => row.groups)];
    assert.deepEqual(groups.flatMap(({ from, count: held }) => Array.from({ length: held }, (_, index) => from + index)), pictures.map((_, index) => index));
    wall.rows.forEach((row, index) => {
      assert.ok(row.groups.length <= 2 && Math.abs(row.groups.reduce((sum, group) => sum + group.ratio, 0) - row.ratio) < 1e-9);
      if (row.open) assert.equal(index, wall.rows.length - 1);
      else assert.ok(row.ratio >= 1.5 && row.ratio <= 3.6, `a row ${row.ratio} times as wide as high`);
    });
  }
  assert.equal(wallOf([]), null);
  assert.deepEqual([rowsOf([]).rows, groupOf([]), groupOf([1])?.kind, groupOf([1, 1, 1, 1])?.count], [[], undefined, "one", 3]);
  assert.deepEqual([shapeOf({}), shapeOf({ width: 100, height: 1000 }), shapeOf({ width: 5000, height: 100 })], [1, 0.5, 2.2], "square when it is not known, and never a strip");
});

test("up to three pieces as one group: the first is the large one unless that leaves the others too narrow", () => {
  const [tall, upright, square, wide] = [9 / 16, 3 / 4, 1, 16 / 9];
  const kindOf = (...shapes: number[]) => groupOf(shapes)?.kind;
  assert.deepEqual([kindOf(wide, upright), kindOf(upright, upright, upright), kindOf(square, wide, upright), kindOf(tall, wide, wide)], ["two", "large-left", "large-left", "large-left"]);
  for (const others of [[upright, upright], [tall, tall], [upright, tall]]) assert.equal(kindOf(wide, ...others), "large-right", "a wide photograph first, then two upright ones");
  assert.equal(kindOf(wide, upright, wide), "large-left", "the other way round gains nothing here");

  // The small ones are never stamps: 100 px at the least, where the group is at its narrowest beside words (about 575 px).
  const shapes = [tall, upright, square, 4 / 3, 1.5, wide];
  for (const a of shapes) for (const b of shapes) for (const c of shapes) {
    const group = groupOf([a, b, c]);
    assert.ok(group && (group.pair / group.ratio) * 575 >= 100, `${a} ${b} ${c}: ${group && group.pair / group.ratio}`);
  }
});

/* -------------------------------------------------------------------------- */
/* The pages                                                                   */
/* -------------------------------------------------------------------------- */

const gallery = (creations: CreationSummary[]) => renderToStaticMarkup(createElement(CreationsView, { creations, t, href: page("en").href }));

test("the gallery: each piece once, its picture opens larger and its name leads to its page", () => {
  const names = ["one", "two", "three", "four", "five", "six", "seven"];
  const html = gallery(names.map((name) => piece(name, {}, name === "four")));
  assert.deepEqual(headings(html, 1), ["Personal stories. Artful forms."]);
  for (const name of names) assert.equal(count(html, `href="/en/creations/test-entry-${name}"`), name === "four" ? 2 : 1);
  assert.deepEqual(headings(html, 2), ["Test entry one", "Test entry two", "Test entry three", "Test entry fourFilm", "Test entry five", "Test entry six", "Test entry seven", "Would you like one of your own?"]);
  assert.equal(count(html, 'aria-label="See this picture larger. Test entry'), 6, "a film is played on the page of its piece, not in the large view");
  assert.ok(!html.includes("video.mp4") && !html.includes("<video"));
  assert.equal(count(html, 'href="/en/custom-order"'), 1);
});

test("the gallery with one piece has the buttons beside it and no closing question, and a long one comes in parts", () => {
  const one = gallery([piece("one")]);
  assert.deepEqual([headings(one, 2), count(one, 'href="/en/custom-order"')], [["Test entry one"], 1]);
  assert.equal(gallery([]), "");
  const long = gallery(Array.from({ length: 80 }, (_, index) => piece(String(index))));
  const shown = count(long, "<article");
  assert.ok(shown >= 48 && shown < 56, String(shown));
  assert.match(long, />Show \d\d more</);
  assert.equal(count(long, "of your own?"), 1);
});

const creation: Creation = {
  slug: "test-entry-one",
  title: { en: "Test entry one", hi: "परीक्षण एक" },
  story: { en: "First test part.\n\nSecond test part." },
  pictures: [picture("a"), picture("b", { film: true, caption: "A test caption" }), picture("c", { film: true, still: false }), picture("d")],
  completedOn: "2026-03-14",
  madeFrom: { id: "DP001", slug: "test-design", name: { en: "Test design" } },
};
const view = (more: Partial<ComponentProps<typeof CreationView>> = {}, locale: Locale = "en") => renderToStaticMarkup(createElement(CreationView, { creation, ...page(locale), ...more }));

test("the page of a piece: the month but not the day, the design, the story in parts, and the way to one like it", () => {
  const html = view({ whatsapp: "https://wa.me/910000000000" });
  const text = html.replace(/<[^>]+>/g, "");
  assert.ok(text.includes("Finished in March 2026. Made from the design Test design."));
  assert.ok(!html.includes("2026-03-14") && !html.includes("14 March"), "the day is for staff");
  assert.match(html, /href="\/en\/shop\/test-design"/);
  assert.match(html, /<p class="whitespace-pre-line">First test part\.<\/p><p class="whitespace-pre-line">Second test part\.<\/p>/);
  assert.equal(count(html, 'href="https://wa.me/910000000000"'), 1, "beside the piece; the end of a short page leads to the shop");
  assert.ok(html.includes("Photographs and film of the finished piece.") && !html.includes("More finished pieces"));
  assert.ok(view({}, "hi").includes("परीक्षण एक") && view({}, "hi").includes('href="/hi/creations"'));

  const bare = view({ creation: { slug: "x", title: { en: "Test entry" }, pictures: [picture("a")] } });
  assert.ok(!bare.includes("Finished in") && !bare.includes("Made from") && !bare.includes("wa.me") && !bare.includes("of your own?") && bare.includes("Photograph of the finished piece."));
  assert.ok(view({ creation: { slug: "x", title: { en: "Test entry" }, pictures: [] } }).includes("Test entry"), "a draft without a picture, in Studio's preview");
  assert.ok(view({ creation: { ...creation, pictures: [{ ...picture("a"), visualization: true }] } }).includes(t.common.visualization), "only ever seen in Studio, and marked there");
});

test("a film is a still with a button: nothing of it is in the page, and what it shows is said in words", () => {
  const html = view();
  assert.ok(!html.includes("<video") && !html.includes("video.mp4"));
  assert.ok(html.includes('aria-label="Play the film: Test picture b"') && html.includes('aria-label="Play the film: Test picture c"'));
  assert.ok(html.includes("A test caption") && html.includes('line-clamp-3">Test picture c</figcaption>'), "without a caption the description stands under it");
  assert.equal(count(html, 'aria-label="See this picture larger.'), 2);
});

test("other pieces at the end: three at most, never the piece itself", () => {
  const all = ["one", "two", "three", "four", "five"].map((name) => piece(name));
  assert.deepEqual(otherCreations("test-entry-two", all).map(({ slug }) => slug), ["test-entry-one", "test-entry-three", "test-entry-four"]);
  const html = view({ others: otherCreations("test-entry-one", all) });
  assert.deepEqual([headings(html, 2).at(-1), headings(html, 3)], ["More finished pieces", ["Test entry two", "Test entry three", "Test entry four"]]);
});

test("a testimonial: its size by its length, and only what the customer gave", () => {
  assert.deepEqual([180, 181, 360, 361].map((length) => quoteSize("x".repeat(length))), ["short", "medium", "medium", "long"]);
  const quote = (more: Partial<Testimonial>) => renderToStaticMarkup(createElement(Quote, { testimonial: testimonial("one", more), locale: "en", t }));
  const plain = quote({});
  assert.ok(plain.includes('<blockquote lang="en"') && plain.includes("Test person one") && !plain.includes("out of 5") && !plain.includes("<img"));
  const full = quote({ rating: 4, detail: "Test city", quoteLang: "hi", photo: { src: "/uploads/p/640.webp", width: 640, height: 800, focalX: 50, focalY: 50, alt: "A test portrait" } });
  assert.ok(full.includes('aria-label="4 out of 5"') && full.includes("Test city") && full.includes('alt="A test portrait"') && full.includes('<blockquote lang="hi"'));
  assert.equal(count(quote({ quote: "Test one.\n\nTest two." }), "before:content-"), 1, "the marks stand at the beginning and at the end only");

  const list = (creations: boolean) => renderToStaticMarkup(createElement(TestimonialsView, { testimonials: [testimonial("one"), testimonial("two")], creations, ...page("gu") }));
  assert.ok(list(true).includes('href="/gu/creations"') && !list(false).includes('href="/gu/creations"') && list(false).includes('href="/gu/shop"'));
});

/* -------------------------------------------------------------------------- */
/* The home page                                                               */
/* -------------------------------------------------------------------------- */

const posts = ["AbCdEfGhIjK", "ZyXwVuTsRqP", "MnOpQrStUvW", "QwErTyUiOpA"].map((code, index) => postOf({ id: code, url: `https://www.instagram.com/${index === 1 ? "reel" : "p"}/${code}/` })) as InstagramPost[];
const home = (more: Partial<ComponentProps<typeof HomeView>> = {}, docs: Record<string, Record<string, { en: string }>> = {}) => {
  const sections = arrangedSections([]).map(({ key }) => sectionFromDoc(key, { texts: docs[key] ?? {}, pictures: {} }, {}, "en"));
  return renderToStaticMarkup(createElement(HomeView, { sections, products: [], described: {}, arrivals: [], posts: [], ...page("en"), ...more }));
};
const sectionsOf = (html: string) => [...html.matchAll(/<section aria-labelledby="(\w+)"/g)].map((match) => match[1]);

test("the three sections are on the home page only while they have something", () => {
  assert.deepEqual(sectionsOf(home()), sectionsOf(home({ creations: [], testimonials: [], instagram: { posts: [], page: "https://www.instagram.com/test/" } })));
  assert.ok(!/creations|testimonials|instagram/i.test(home()));
  const full = home({ creations: [piece("one")], testimonials: [testimonial("one")], instagram: { posts } });
  assert.deepEqual(sectionsOf(full).filter((key) => key !== "collections"), ["creations", "each", "ordering", "custom", "testimonials", "instagram"]);
});

test("the creations of the home page: three at most, those marked first before the others; one alone is led to", () => {
  const html = home({ creations: ["one", "two", "three", "four"].map((name) => piece(name, { featured: name === "four" }, name === "two")) });
  assert.deepEqual([...html.matchAll(/href="\/en\/creations\/([\w-]+)"/g)].map((match) => match[1]), ["test-entry-four", "test-entry-one", "test-entry-two"]);
  assert.ok(html.includes("See all finished pieces") && html.includes(">Film<") && !html.includes("video.mp4"));
  const one = home({ creations: [piece("one")] });
  assert.ok(one.includes("See this piece") && !one.includes('href="/en/creations"'));
});

test("the slogan stands once on the home page: where the creations are, or else where it always was", () => {
  const slogan = "Personal stories. Artful forms.";
  assert.equal(headings(home(), 2).filter((words) => words === slogan).length, 1);
  const html = home({ creations: [piece("one")] });
  assert.deepEqual([headings(html, 2).filter((words) => words === slogan).length, headings(html, 2).includes("A place to start.")], [1, true]);
  const own = home({ creations: [piece("one")] }, { each: { heading: { en: "Test heading" } } });
  assert.ok(headings(own, 2).includes("Test heading Artful forms."), "what the owner wrote stays");
});

test("the testimonials of the home page: the first one, and a button only when there are more", () => {
  const two = home({ testimonials: [testimonial("one"), testimonial("two")] });
  assert.ok(two.includes("Test words one.") && !two.includes("Test words two.") && two.includes('href="/en/testimonials"'));
  assert.ok(!home({ testimonials: [testimonial("one")] }).includes('href="/en/testimonials"'));
});

test("Instagram on the home page: lines of text, and nothing that would ask Instagram for anything", () => {
  const html = home({ instagram: { posts, page: "https://www.instagram.com/test.studio/" } });
  assert.ok(!/<iframe|<script|<img|<link|\/embed\/|preconnect/.test(html.slice(html.indexOf('aria-labelledby="instagram"'))));
  assert.deepEqual([count(html, "A post on Instagram by @test.studio"), count(html, "A reel on Instagram by @test.studio"), count(html, ">Show this post<")], [2, 1, 3], "three at most");
  assert.ok(html.includes('href="https://www.instagram.com/reel/ZyXwVuTsRqP/"') && html.includes("Nothing is loaded from Instagram until you ask for it."));
  assert.ok(home({ instagram: { posts } }).includes(">A post on Instagram<"), "without an address in Settings nobody is named");
  const names = ["https://www.instagram.com/test.studio/?hl=en", "https://instagram.com/test_1", "https://www.instagram.com/p/AbCdEfGhIjK/", "https://instagram.com.example.com/test", "not an address", undefined];
  assert.deepEqual(names.map(accountName), ["@test.studio", "@test_1", undefined, undefined, undefined, undefined]);
});

/* -------------------------------------------------------------------------- */
/* Menus and addresses                                                         */
/* -------------------------------------------------------------------------- */

test("the menus name the creations and the testimonials only while there are some, the bar at the top never the testimonials", () => {
  const open = { pages: new Set<string>(), journal: 0, faq: 0 };
  const paths = (creations: boolean, testimonials: boolean) => openNav({ ...open, creations, testimonials }).map((item) => item.path);
  assert.deepEqual(paths(false, false), ["/shop", "/saved", "/contact"]);
  assert.deepEqual(paths(true, false), ["/shop", "/creations", "/saved", "/contact"]);
  assert.deepEqual(paths(false, true), ["/shop", "/testimonials", "/saved", "/contact"]);
  assert.deepEqual(siteNav.filter((item) => !item.bar).map((item) => item.path), ["/testimonials"]);
});

test("a page with a changing address always names one to prepare, and the stand-in is no address anybody could publish", () => {
  assert.deepEqual(slugParams(["a", "b"]), [{ slug: "a" }, { slug: "b" }]);
  const [none, ...others] = slugParams([]);
  assert.equal(others.length, 0);
  assert.ok(!slugPattern.test(none.slug));
});
