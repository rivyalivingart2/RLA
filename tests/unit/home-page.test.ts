import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import snapshot from "../../db/seed/catalogue.json" with { type: "json" };
import { AnnouncementBar } from "../../src/components/site/announcement-bar";
import { HomeView } from "../../src/components/site/home/home-view";
import type { PostSummary } from "../../src/features/content/queries";
import type { DocPicture } from "../../src/features/content/types";
import { arrangedSections, homeSectionDefs, sectionFromDoc, type HomeSectionDoc, type HomeSectionKey, type HomeSectionPlace } from "../../src/features/home/sections";
import { announcementIn } from "../../src/features/settings/announcement";
import { catalogueFromSeed, localizeProduct, type Product } from "../../src/features/products/types";
import { localePath, type Locale } from "../../src/i18n/config";
import { getDictionary } from "../../src/i18n/dictionaries";

const catalogue = (locale: Locale) => catalogueFromSeed(snapshot).map((product) => localizeProduct(product, locale));
const products = catalogue("en");
const noDoc: HomeSectionDoc = { texts: {}, pictures: {} };
const id = { wide: "00000000-0000-4000-8000-000000000001", tall: "00000000-0000-4000-8000-000000000002" };
const picture = (src: string, visualization = true): DocPicture => ({ src, focalX: 50, focalY: 50, visualization, alt: { en: `What ${src} shows` }, caption: null });

/** The sections a visitor sees with these rows in the table, and with these documents published. */
function sectionsOf({ rows = [], docs = {}, library = {}, locale = "en" }: { rows?: HomeSectionPlace[]; docs?: Partial<Record<HomeSectionKey, HomeSectionDoc>>; library?: Record<string, DocPicture>; locale?: Locale } = {}) {
  return arrangedSections(rows)
    .filter(({ key, visible }) => visible && homeSectionDefs[key].ready)
    .map(({ key }) => sectionFromDoc(key, docs[key] ?? noDoc, library, locale));
}

/** The home page as HTML. */
function home({ locale = "en", ...props }: Partial<ComponentProps<typeof HomeView>> = {}): string {
  const page = { sections: sectionsOf({ locale }), products: catalogue(locale), described: {}, arrivals: [], posts: [], locale, t: getDictionary(locale), href: (path: string) => localePath(locale, path) };
  return renderToStaticMarkup(createElement(HomeView, { ...page, ...props }));
}
/** The page with one section only. */
const only = (key: HomeSectionKey, props: Partial<ComponentProps<typeof HomeView>> = {}, docs?: Partial<Record<HomeSectionKey, HomeSectionDoc>>, library?: Record<string, DocPicture>) =>
  home({ sections: sectionsOf({ docs, library }).filter((section) => section.key === key), ...props });

/** What a page says, where it leads and which pictures it shows, one line for each part: links as [address], pictures as {file}. */
const outline = (html: string) =>
  html
    .replace(/<a [^>]*?href="([^"]+)"[^>]*>/g, "[$1] ")
    .replace(/<img [^>]*?src="\/_next\/image\?url=([^&"]+)[^>]*>/g, (_, file: string) => `{${decodeURIComponent(file)}}`)
    .replace(/<\/(a|h[1-3]|p|li|picture)>|<section/g, "\n$&")
    .replace(/<[^>]+>/g, "")
    .replace(/&#x27;/g, "'")
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);
/** The headings of a page, by level. */
const headings = (html: string, level: 1 | 2 | 3) => [...html.matchAll(new RegExp(`<h${level}[^>]*>(.*?)</h${level}>`, "g"))].map((match) => match[1].replace(/<[^>]+>/g, ""));
const count = (html: string, part: string) => html.split(part).length - 1;

/* -------------------------------------------------------------------------- */
/* With nothing saved                                                          */
/* -------------------------------------------------------------------------- */

/**
 * The page as it read on 1 January 2027, taken from its HTML before its
 * sections could be changed in Studio. (That day the two were compared as
 * they are, letter for letter and in the three languages.) When the site's
 * own page is changed on purpose, change this too.
 */
const asItWas = `
{/media/product-hero-001-4x5.webp}
Preserving Moments. Creating Art.
Memories,Made Eternal.
Flowers, keepsakes, tables and wall art in resin, each made to order. Choose a design, tell us your story, colours and timing, and we take it from there.
[/en/shop] See the shop
[/en/contact] Talk to us
[/en/shop/river-channel] River Channel
. Design visualization.
Our collections
[/en/shop/collection/furniture-and-spatial-art] {/media/product-hero-003-4x5.webp}
84 designs
Furniture and spatial art
Tables, consoles, seating and wall pieces, sized and coloured for the room they will live in.
[/en/shop?category=tables] Tables
[/en/shop?category=consoles] Consoles
[/en/shop?category=seating] Seating
[/en/shop?category=spatial-art] Spatial art
[/en/shop/collection/furniture-and-spatial-art] See the collection
Shallow Basin. Design visualization.
[/en/shop/collection/memory-art] {/media/generated/dp107-first-chapter-baby-keepsake-portrait-4x5.webp}
24 designs
Memory art
Wedding flowers, a baby's first things, an invitation: kept in resin so they can be held again.
[/en/shop?category=baby-keepsakes] Baby keepsakes
[/en/shop?category=flower-preservation] Flower preservation
[/en/shop?category=preservation-clocks] Preservation clocks
[/en/shop?category=ceremony-trays] Ceremony trays
[/en/shop?category=invitation-memories] Invitation memories
[/en/shop?category=nameplates] Nameplates
[/en/shop/collection/memory-art] See the collection
First Chapter. Design visualization.
[/en/shop/collection/personal-art-and-gifts] {/media/generated/dp119-promise-mini-ring-dish-portrait-4x5.webp}
12 designs
Personal art and gifts
Jewellery, desk and home objects and festive gifts, small enough to wrap.
[/en/shop?category=home-objects] Home objects
[/en/shop?category=jewellery] Jewellery
[/en/shop?category=festive] Festive
[/en/shop?category=accessories] Accessories
[/en/shop?category=desk-objects] Desk objects
[/en/shop/collection/personal-art-and-gifts] See the collection
Promise Mini Ring Dish. Design visualization.
Personal stories. Artful forms.
One piece from each of our 15 categories.
[/en/shop] All 120 designs
[/en/shop/stillwater-full-pour-dining-table] {/media/generated/dp002-stillwater-full-pour-dining-table-portrait-4x5.webp}Stillwater
Dining table
Price on request
[/en/shop/narrow-span] {/media/product-hero-005-4x5.webp}Narrow Span
Console Table
Price on request
[/en/shop/entryway-bench] {/media/product-hero-009-4x5.webp}Entryway
Bench
Price on request
[/en/shop/little-bloom-memory-frame] {/media/generated/dp106-festival-memory-plaque-portrait-4x5.webp}Little Bloom Memory
Keepsake Frame
Price on request
[/en/shop/lattice-object] {/media/product-hero-016-4x5.webp}Lattice Object
3D + Resin Study
Price on request
[/en/shop/vow-framed-varmala-keepsake] {/media/product-hero-020-4x5.webp}Vow
Varmala frame
Price on request
[/en/shop/hourglass-floral-wall-clock] {/media/generated/dp091-hourglass-floral-wall-clock-portrait-4x5.webp}Hourglass
Floral wall-clock
Price on request
[/en/shop/union-engagement-tray] {/media/generated/dp095-union-engagement-tray-portrait-4x5.webp}Union
Engagement tray
Price on request
[/en/shop/letterlight-invitation-frame] {/media/generated/dp099-letterlight-invitation-frame-portrait-4x5.webp}Letterlight
Invitation frame
Price on request
[/en/shop/threshold-family-nameplate] {/media/generated/dp103-threshold-family-nameplate-portrait-4x5.webp}Threshold
Family nameplate
Price on request
[/en/shop/everyday-resin-coaster-set] {/media/product-hero-029-4x5.webp}Everyday
Coaster-set
Price on request
[/en/shop/botanical-resin-pendant] {/media/generated/dp109-botanical-resin-pendant-portrait-4x5.webp}Botanical
Pendant
Price on request
[/en/shop/thread-of-light-resin-rakhi] {/media/generated/dp111-thread-of-light-resin-rakhi-portrait-4x5.webp}Thread of Light
Rakhi
Price on request
[/en/shop/initial-story-keychain] {/media/generated/dp110-petal-drop-earrings-portrait-4x5.webp}Initial Story
Keychain
Price on request
[/en/shop/chaptermark-flower-bookmark] {/media/generated/dp112-initial-story-keychain-portrait-4x5.webp}Chaptermark
Bookmark
Price on request
The pictures are design visualizations, for reference only. They are not photographs of completed customer projects.
How ordering works
Every piece is made to order, so ordering is a short conversation, not a checkout.
1
Choose a piece
Pick a design from the collection as your starting point.
2
Tell us your details
Size, colours, where it will live, and when you need it. Add photos if they help.
3
Confirm on WhatsApp
We reply on WhatsApp with the price and timing. Nothing is made until you have agreed the design, size, colours and price.
{/media/generated/dp086-forever-solid-block-varmala-keepsake-portrait-4x5.webp}Your flowers, your story. Kept in resin.
Tell us what you would like to preserve or create. We suggest the right piece and confirm the price with you on WhatsApp.
[/en/custom-order] Start a custom order
Forever Solid-Block Varmala Keepsake. Design visualization.
`;

test("with nothing saved the home page says, links and shows exactly what it did before its sections could be edited", () => {
  assert.deepEqual(outline(home()), asItWas.trim().split("\n"));
  const hindi = home({ locale: "hi" });
  assert.ok(hindi.includes('href="/hi/shop/river-channel"') && !hindi.includes('href="/en'));
  assert.equal(renderToStaticMarkup(createElement(HomeView, { sections: sectionsOf(), products: [], described: {}, arrivals: [], posts: [], locale: "en", t: getDictionary("en"), href: (path: string) => path })).includes("undefined"), false, "also without any product");
});

/* -------------------------------------------------------------------------- */
/* What the owner changes                                                      */
/* -------------------------------------------------------------------------- */

test("the sections follow the owner's order, and a hidden one is not in the page", () => {
  const place = (key: HomeSectionKey, sortOrder: number, visible = true) => ({ key, sortOrder, visible });
  const ids = (html: string) => [...html.matchAll(/<section aria-labelledby="(\w+)"/g)].map((match) => match[1]);
  const posts = [article("a")];
  assert.deepEqual(ids(home({ posts })), ["collections", "each", "ordering", "custom", "journal"], "without new pieces there are no new arrivals");
  const html = home({ posts, arrivals: products.slice(0, 2), sections: sectionsOf({ rows: [place("journal", 5), place("steps", 6), place("each", 7, false), place("hero", 900, false)] }) });
  assert.deepEqual(ids(html), ["journal", "ordering", "collections", "arrivals", "custom"]);
  assert.ok(html.indexOf("<h1") > 0 && html.indexOf("<h1") < html.indexOf("<h2"), "the opening stays first, whatever the table says");
});

test("the owner's words take the place of the site's own, and a text that was emptied leaves nothing behind", () => {
  const docs = {
    hero: { texts: { eyebrow: { en: "" }, heading: { en: "Flowers," }, accent: { en: "" }, body: { en: "" } }, pictures: {} },
    each: { texts: { accent: { en: "" }, body: { en: "From {count} categories" }, button: { en: "See all {count}" } }, pictures: {} },
  };
  const hero = only("hero", {}, docs);
  assert.deepEqual(headings(hero, 1), ["Flowers,"]);
  assert.ok(!/eyebrow|accent-words|type-lead/.test(hero));
  const each = only("each", {}, docs);
  assert.ok(each.includes("From 15 categories") && each.includes("See all 120") && !each.includes("accent-words"));
  assert.ok(only("collections", { described: { "memory-art": "What the owner wrote" } }).includes("What the owner wrote"));
});

test("a picture the owner chose is shown on its own screens, and each screen is told what its picture is", () => {
  const caption = (pictures: HomeSectionDoc["pictures"], library: Record<string, DocPicture>) => only("hero", {}, { hero: { texts: {}, pictures } }, library).match(/<p class="type-caption mt-8">(.*?)<\/p>/)?.[1].replace(/ href="[^"]*"/, "");
  const name = '<span class="link-underline pb-0.5">River Channel</span></a>';
  const link = "-my-3 inline-block py-3 hover:text-accent-strong";
  assert.equal(caption({}, {}), `<a class="${link}">${name}<span>. Design visualization.</span>`);
  assert.equal(caption(id, { [id.wide]: picture("/media/a.webp"), [id.tall]: picture("/media/b.webp") }), "<span>Design visualization.</span>", "the piece is not named when it is not shown");
  assert.equal(caption(id, { [id.wide]: picture("/media/a.webp", false), [id.tall]: picture("/media/b.webp", false) }), undefined, "a photograph of a finished piece is never called a visualization");
  assert.equal(caption({ wide: id.wide }, { [id.wide]: picture("/media/a.webp", false) }), `<a class="${link} md:hidden">${name}<span class="md:hidden">. Design visualization.</span>`, "only phones see the piece");
  assert.equal(caption({ tall: id.tall }, { [id.tall]: picture("/media/b.webp") }), `<a class="${link} max-md:hidden">${name}<span class="max-md:hidden">. Design visualization.</span><span class="md:hidden">Design visualization.</span>`);

  const own = only("hero", {}, { hero: { texts: {}, pictures: id } }, { [id.wide]: picture("/media/a.webp"), [id.tall]: picture("/media/b.webp") });
  assert.match(own, /<source media="\(min-width: 768px\)" srcSet="[^"]*a\.webp/);
  assert.match(own, /<img[^>]*b\.webp/);
  const call = (library: Record<string, DocPicture>) => outline(only("custom", {}, { custom: { texts: {}, pictures: { picture: id.wide } } }, library));
  assert.deepEqual(call({ [id.wide]: picture("/media/a.webp") }).at(-1), "Design visualization.");
  assert.ok(call({ [id.wide]: picture("/media/a.webp", false) }).at(-1)?.startsWith("[/en/custom-order]"));
  assert.ok(call({}).at(-1)?.startsWith("Forever Solid-Block"), "a picture that left the library: the site chooses again");
});

/* -------------------------------------------------------------------------- */
/* New arrivals                                                                */
/* -------------------------------------------------------------------------- */

test("new arrivals: every piece once, the newest first, in any number from 2 to 8", () => {
  for (const few of [0, 1]) assert.equal(only("arrivals", { arrivals: products.slice(0, few) }), "");
  for (let total = 2; total <= 8; total += 1) {
    const arrivals = products.slice(10, 10 + total);
    const html = only("arrivals", { arrivals });
    assert.deepEqual(headings(html, 3), arrivals.map((piece) => piece.name), `${total} pieces`);
    for (const piece of arrivals) assert.equal(count(html, `href="/en/shop/${piece.slug}"`), 1, "each piece is one link");
    assert.equal(count(html, "Price on request"), 1, "only the newest has its price line");
    assert.equal(count(html, getDictionary("en").shop.picturesNote), 1);
    assert.deepEqual(headings(html, 2), ["New arrivals."]);
  }
});

test("new arrivals: a photograph of a finished piece among them says so, and no visualization passes for one", () => {
  const real = (piece: Product): Product => ({ ...piece, images: piece.images.map((image) => ({ ...image, visualization: false })) });
  const t = getDictionary("en").shop;
  const pieces = products.slice(10, 14);
  const mixed = only("arrivals", { arrivals: [pieces[0], real(pieces[1]), pieces[2], pieces[3]] });
  assert.deepEqual([count(mixed, t.finishedPiece), count(mixed, t.picturesNoteMixed)], [1, 1]);
  const allReal = only("arrivals", { arrivals: pieces.map(real) });
  assert.deepEqual([count(allReal, t.finishedPiece), count(allReal, t.picturesNote)], [0, 0]);

  // Two pieces: the newest has room for its picture in a room, unless that one is of another kind.
  const river = products[0];
  const scene = river.images.find((image) => image.role === "scene")!;
  const shows = (arrivals: Product[]) => only("arrivals", { arrivals }).includes(encodeURIComponent(scene.src));
  assert.deepEqual([shows([river, pieces[0]]), shows([river, pieces[0], pieces[1]])], [true, false]);
  assert.equal(shows([{ ...river, images: river.images.map((image) => (image === scene ? image : { ...image, visualization: false })) }, pieces[0]]), false);
});

/* -------------------------------------------------------------------------- */
/* From the journal                                                            */
/* -------------------------------------------------------------------------- */

function article(slug: string, cover?: DocPicture): PostSummary {
  return { slug, title: { en: `About ${slug}`, hi: `${slug} के बारे में` }, excerpt: { en: `In short, ${slug}` }, topics: ["Care", "Flowers"], status: "published", ...(cover ? { cover } : {}) };
}

test("from the journal: the newest article with its description, the others by their titles, and only the newest shows a cover", () => {
  assert.equal(only("journal", { posts: [] }), "");
  const posts = [article("a", picture("/media/a.webp")), article("b", picture("/media/b.webp")), article("c")];
  assert.deepEqual(outline(only("journal", { posts })), [
    "From the journal.",
    "Notes on resin, flowers and the rooms they live in.",
    "[/en/journal/a] {/media/a.webp}About a",
    "In short, a",
    "Care. Design visualization.",
    "[/en/journal/b] About b",
    "Care",
    "[/en/journal/c] About c",
    "Care",
    "[/en/journal] Read the journal",
  ]);
  assert.deepEqual(outline(only("journal", { posts: [article("a", picture("/media/a.webp", false))] })).slice(2), ["[/en/journal/a] {/media/a.webp}About a", "In short, a", "Care", "[/en/journal] Read the journal"], "one article, with a photograph");
  assert.ok(!only("journal", { posts: posts.slice(1).reverse() }).includes("<img"), "the newest has no cover, so there is no picture");
  assert.deepEqual(headings(only("journal", { posts, locale: "hi" }), 3), ["a के बारे में", "b के बारे में", "c के बारे में"]);
});

/* -------------------------------------------------------------------------- */
/* The announcement above the header                                           */
/* -------------------------------------------------------------------------- */

test("the announcement is one link, or plain words, in the language it is really in", () => {
  const draw = (link: string, { locale = "en", preview = false, text = { en: "Closed for Diwali", hi: "दीवाली पर बंद" } }: { locale?: Locale; preview?: boolean; text?: { en: string; hi?: string } } = {}) =>
    renderToStaticMarkup(createElement(AnnouncementBar, { announcement: announcementIn({ text, link, active: true }, locale)!, label: getDictionary(locale).site.announcement, preview }));
  const words = (html: string) => html.replace(/<[^>]+>/g, "");

  const plain = draw("");
  assert.match(plain, /^<div role="region" aria-label="Announcement"/);
  assert.ok(!/<a |<svg/.test(plain), "without a link nothing looks like one");
  const inside = draw("/contact", { locale: "hi" });
  assert.match(inside, /<a [^>]*href="\/hi\/contact"[^>]*><span lang="hi"/);
  assert.equal(words(inside), "दीवाली पर बंद");
  assert.match(draw("/contact", { locale: "gu" }), /href="\/gu\/contact"[^>]*><span lang="en"/, "English words say that they are English");
  const outside = draw("https://example.com/fair");
  assert.match(outside, /<a href="https:\/\/example\.com\/fair" target="_blank" rel="noopener noreferrer"/);
  assert.equal(words(outside), "Closed for Diwali");
  assert.equal(words(draw("/shop", { text: { en: "Closed" } })), "Closed");
  const shown = draw("/contact", { preview: true });
  assert.ok(!shown.includes("<a ") && shown.includes("<svg"), "in Studio it looks the same, but cannot be pressed");
});
