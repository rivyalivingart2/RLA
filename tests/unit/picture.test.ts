import assert from "node:assert/strict";
import { test } from "node:test";
import Image, { getImageProps } from "next/image";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { HeroPicture, SitePicture, visualizationCaption } from "@/components/site/picture";
import { ProductGallery } from "@/components/site/product-gallery";
import { FillPicture } from "@/components/studio/fill-picture";
import { mediaPicture, mediaSrc, mediaSrcSet, mediaThumbSrc, mediaVideoSrc } from "@/features/media/address";
import type { ProductImage } from "@/features/products/types";
import { getDictionary } from "@/i18n/dictionaries";

const id = "3f0e9a52-6c1d-4f0b-9a55-0a2c6f1d7e11";
const copy = (width: number) => ({ width, storageKey: `media/${id}/${width}.webp` });
/** Rows of the library: a file kept with the site, a large upload, and a film with and without a still. */
const siteFile = { id, url: "/media/river.webp", storageKey: null, variants: [], width: null, height: null, focalX: 50, focalY: 50 };
const upload = { id, url: null, storageKey: copy(1600).storageKey, variants: [copy(1600), copy(640), copy(960)], width: 1600, height: 1200, focalX: 20, focalY: 75 };
const film = { id, kind: "video", url: null, storageKey: `media/${id}/video.mp4`, contentType: "video/mp4", variants: [copy(640)] };

const copies = `/uploads/${id}/640.webp 640w, /uploads/${id}/960.webp 960w, /uploads/${id}/1600.webp 1600w`;
const inHtml = (text: string) => text.replaceAll("&", "&amp;");

test("a picture is shown from its own address, or from the ready copies of an upload", () => {
  assert.deepEqual([mediaSrc(siteFile), mediaSrcSet(siteFile), mediaThumbSrc(siteFile)], ["/media/river.webp", undefined, "/media/river.webp"]);
  assert.deepEqual([mediaSrc(upload), mediaSrcSet(upload), mediaThumbSrc(upload)], [`/uploads/${id}/1600.webp`, copies, `/uploads/${id}/640.webp`]);

  const nothing = { ...upload, variants: null };
  assert.deepEqual([mediaSrc(nothing), mediaSrcSet(nothing), mediaThumbSrc(nothing)], [null, undefined, null], "nothing to show without a copy");
  assert.equal(JSON.stringify([mediaSrc(upload), mediaSrcSet(upload)]).includes("media/"), false, "the name of the stored file is never in an address");
});

test("a video has an address of its own, and its still stands for it as a picture", () => {
  assert.equal(mediaVideoSrc(film), `/uploads/${id}/video.mp4`);
  assert.equal(mediaVideoSrc({ ...film, contentType: "video/webm" }), `/uploads/${id}/video.webm`);
  assert.equal(mediaVideoSrc({ ...film, url: "/media/pour.mp4", storageKey: null }), "/media/pour.mp4");
  assert.equal(mediaVideoSrc({ ...film, kind: "image" }), null);
  assert.equal(mediaSrc(film), `/uploads/${id}/640.webp`);
  assert.equal(mediaSrc({ ...film, variants: [] }), null, "a video without a still has no picture");
  assert.equal(mediaSrc({ ...film, url: "/media/pour.mp4", storageKey: null, variants: [] }), null, "a film is never drawn as a picture");
});

test("what a page needs to draw a picture says nothing new about the site's own files", () => {
  assert.deepEqual(mediaPicture({ ...siteFile, width: 1200, height: 1500 }), { src: "/media/river.webp", focalX: 50, focalY: 50 });
  assert.deepEqual(mediaPicture(upload), { src: `/uploads/${id}/1600.webp`, srcSet: copies, width: 1600, height: 1200, focalX: 20, focalY: 75 });
  assert.equal(mediaPicture({ ...upload, variants: [] }), null);
});

/* -------------------------------------------------------------------------- */
/* Drawing                                                                     */
/* -------------------------------------------------------------------------- */

const draw = (props: ComponentProps<typeof SitePicture>) => renderToStaticMarkup(createElement(SitePicture, props));
const drawnUpload = mediaPicture(upload)!;
const centred = { ...drawnUpload, focalX: 50, focalY: 50 };
const sizes = "(min-width: 1024px) 30vw, 46vw";

test("a file of the site is drawn by next/image exactly as it was before uploads", () => {
  const src = "/media/river.webp";
  const hover = "transition-transform duration-700 ease-(--ease-luxury) group-hover:scale-[1.05] motion-reduce:transition-none";
  const before = (props: Partial<ComponentProps<typeof Image>>) => renderToStaticMarkup(createElement(Image, { src, alt: "A river table", fill: true, sizes, ...props }));
  const picture = { src, focalX: 50, focalY: 50 };

  assert.equal(draw({ picture, alt: "A river table", sizes, frame: 4 / 5, className: hover }), before({ className: `object-cover ${hover}` }));
  assert.equal(draw({ picture, alt: "A river table", sizes, frame: 4 / 5, priority: true }), before({ className: "object-cover", priority: true }));
  assert.equal(draw({ picture, alt: "A river table", sizes, whole: true }), before({ className: "object-contain" }));
  assert.equal(renderToStaticMarkup(createElement(FillPicture, { src, sizes: "96px" })), before({ alt: "", sizes: "96px", className: "object-cover" }));
});

test("an upload is drawn from its own copies, never through the image optimiser", () => {
  const html = draw({ picture: centred, alt: "A walnut tray", sizes });
  assert.ok(!html.includes("_next/image"));
  assert.ok(html.includes(`srcSet="${copies}" src="/uploads/${id}/1600.webp"`), html);
  for (const part of [`sizes="${sizes}"`, 'loading="lazy"', 'decoding="async"', 'width="1600"', 'height="1200"', 'alt="A walnut tray"', "object-cover"]) assert.ok(html.includes(part), part);
  assert.ok(!/style=|fetchPriority/i.test(html), "cut around the middle, in its turn");

  const first = draw({ picture: centred, alt: "", sizes, priority: true });
  assert.ok(first.includes('loading="eager"') && /fetchPriority="high"/i.test(first));

  // An address alone is enough, and one from elsewhere never stops a page.
  const small = renderToStaticMarkup(createElement(FillPicture, { src: `/uploads/${id}/640.webp`, sizes: "40px" }));
  assert.ok(small.includes(`src="/uploads/${id}/640.webp"`) && !small.includes("_next/image") && !small.includes("srcSet"));
  for (const src of ["https://example.com/a.webp", "//example.com/a.webp", "blob:http://localhost/1"]) assert.ok(draw({ picture: { src }, alt: "", sizes }).includes(`src="${src}"`));
});

test("where a picture is cut, the point chosen in Studio stays in view", () => {
  assert.ok(draw({ picture: drawnUpload, alt: "", sizes }).includes('style="object-position:20% 75%"'));
  assert.ok(draw({ picture: { src: "/media/river.webp", focalX: 20, focalY: 75 }, alt: "", sizes }).includes("object-position:20% 75%"), "for a file of the site too");
  assert.ok(renderToStaticMarkup(createElement(FillPicture, { ...drawnUpload, sizes: "96px" })).includes("object-position:20% 75%"));
  assert.ok(!draw({ picture: drawnUpload, alt: "", sizes, whole: true }).includes("object-position"), "a picture shown whole stands in the middle");
});

test("an upload that is wider than its frame asks for a larger copy", () => {
  const asked = (frame: number, of = centred) => /sizes="([^"]+)"/.exec(draw({ picture: of, alt: "", sizes, frame }))?.[1];
  assert.equal(asked(2 / 3), "(min-width: 1024px) 60vw, 92vw", "4:3 in 2:3 is drawn twice as wide as the frame");
  assert.equal(asked(16 / 9), sizes, "a picture that is narrower than its frame is as wide as the frame");
  assert.equal(asked(2 / 3, { ...centred, width: 900, height: 1600 }), sizes);
});

test("a picture looked at closely is whole and drawn from the largest copy", () => {
  const html = draw({ picture: drawnUpload, alt: "", sizes, whole: true });
  assert.ok(html.includes("object-contain") && html.includes(`src="/uploads/${id}/1600.webp"`) && !html.includes("srcSet") && !html.includes("sizes="));
});

test("the home page's picture in two crops is as it was, and takes uploads and their focus points", () => {
  const hero = (wide: ComponentProps<typeof HeroPicture>["wide"], tall: ComponentProps<typeof HeroPicture>["tall"]) => renderToStaticMarkup(createElement(HeroPicture, { wide, tall }));
  const common = { alt: "", fill: true, sizes: "100vw", priority: true } as const;
  const props = (src: string) => getImageProps({ ...common, src }).props;
  const wide = { src: "/media/room.webp", focalX: 50, focalY: 50 };
  const tall = { src: "/media/river.webp", focalX: 50, focalY: 50 };

  // As the page drew it before uploads.
  const { srcSet, ...img } = props(tall.src);
  const before = createElement(
    "picture",
    null,
    createElement("source", { media: "(min-width: 768px)", srcSet: props(wide.src).srcSet, sizes: "100vw" }),
    createElement("source", { srcSet, sizes: "100vw" }),
    createElement("img", { ...img, alt: "", fetchPriority: "high", className: "absolute inset-0 size-full object-cover" }),
  );
  assert.equal(hero(wide, tall), renderToStaticMarkup(before));

  const mixed = hero(drawnUpload, tall);
  assert.ok(mixed.includes(`<source media="(min-width: 768px)" srcSet="${copies}" sizes="167vw"/>`), mixed);
  assert.ok(mixed.includes(`<source srcSet="${inHtml(srcSet!)}" sizes="100vw"/>`));
  assert.ok(mixed.includes("--focus-wide:20% 75%;--focus-tall:50% 50%") && mixed.includes("object-(--focus-tall) md:object-(--focus-wide)"));

  const uploaded = hero(wide, centred);
  assert.ok(uploaded.includes(`src="/uploads/${id}/1600.webp"`) && uploaded.includes(`srcSet="${copies}"`) && !uploaded.includes("--focus"));
});

test("no picture of the gallery stands beside an empty place, and one with a row to itself asks for a copy as wide as that row", () => {
  const t = getDictionary("en");
  const asked = (...roles: ProductImage["role"][]) => {
    const images = roles.map((role, index): ProductImage => ({ ...centred, src: `/uploads/${id}/${index}.webp`, alt: "", role, visualization: true }));
    const html = renderToStaticMarkup(createElement(ProductGallery, { images, productName: "Tray", labels: { ...t.product, ...t.common, finishedPiece: t.shop.finishedPiece } }));
    return html.split("<button").slice(1).map((tile) => [/ (aspect-\S+?)[ "]/.exec(tile)?.[1], /sizes="[^"]* (\d+vw)"/.exec(tile)?.[1]]);
  };
  const tile = ["aspect-[4/5]", "75vw"];
  const first = ["aspect-[4/5]", "153vw"];
  assert.deepEqual(asked("gallery", "gallery", "scene", "gallery"), [first, tile, ["aspect-video", "92vw"], tile]);
  assert.deepEqual(asked("gallery", "scene", "gallery"), [first, tile, tile], "with an odd number a room scene is a tile like the others");
  assert.deepEqual(asked("gallery", "gallery"), [first, ["aspect-[5/4]", "98vw"]], "without a room scene the last picture takes the row");
  assert.deepEqual(asked("scene", "gallery", "gallery", "gallery"), [first, tile, tile, ["aspect-[5/4]", "98vw"]]);
  assert.deepEqual(asked("gallery"), [first]);
});

/* -------------------------------------------------------------------------- */
/* "Design visualization"                                                      */
/* -------------------------------------------------------------------------- */

test("each picture of a product says what it is: a design visualization, or a photo of the real finished piece", () => {
  const t = getDictionary("en");
  const mark = t.common.visualization;
  const real = t.shop.finishedPiece;
  const gallery = (...kinds: boolean[]) => {
    const images = kinds.map((visualization, index): ProductImage => ({ ...drawnUpload, src: `/uploads/${id}/${index}.webp`, alt: `Picture ${index}`, role: "gallery", visualization }));
    const html = renderToStaticMarkup(createElement(ProductGallery, { images, productName: "Tray", labels: { ...t.product, ...t.common, finishedPiece: t.shop.finishedPiece } }));
    return { tiles: html.split("<button").slice(1).map((tile) => tile.slice(0, tile.indexOf("</button>"))), html };
  };

  const all = gallery(true, true);
  assert.ok(all.html.includes(t.product.visualizationNote), "one note for all of them, as before");
  assert.ok(all.tiles.every((tile) => !tile.includes(mark) && !tile.includes(real)));

  const none = gallery(false, false);
  assert.ok(!/visuali[sz]ation/i.test(none.html));
  assert.ok(none.tiles.every((tile) => tile.includes(`>${real}</span>`)));

  const some = gallery(false, true, false);
  assert.deepEqual(some.tiles.map((tile) => tile.includes(`>${mark}</span>`)), [false, true, false]);
  assert.deepEqual(some.tiles.map((tile) => tile.includes(`>${real}</span>`)), [true, false, true]);
  assert.deepEqual(some.tiles.map((tile) => /aria-label="[^"]*\. ([^".]+)"/.exec(tile)?.[1]), [real, mark, real], "also for who cannot see it");
  assert.ok(some.html.includes(t.product.visualizationNoteMixed) && !some.html.includes(t.product.visualizationNote));

  assert.deepEqual(visualizationCaption([], t.product), { marked: false, note: undefined });
});
