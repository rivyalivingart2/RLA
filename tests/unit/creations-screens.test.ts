import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { HomeView } from "@/components/site/home/home-view";
import { bulkQuestion, editorHref, hideText, previewPlace, versionLine } from "@/components/studio/content/content-doc";
import { rowsInContentView, type ContentRow } from "@/components/studio/content/content-view";
import { goneForGood } from "@/components/studio/creations/consent-doc";
import { asCreationPicture, asThumb, creationPartOf, creationParts, designsFound, notesBeforePublishing, problemsOfList, problemsOfPicture, problemsOnPage } from "@/components/studio/creations/creation-doc";
import { DesignField } from "@/components/studio/creations/design-field";
import { PermissionPart } from "@/components/studio/creations/permission-part";
import { checkWith } from "@/components/studio/editor/draft-doc";
import { WaitingSection } from "@/components/studio/home/waiting-section";
import { lastOnHomePage } from "@/components/studio/instagram/posts-doc";
import { shows } from "@/components/studio/media/words";
import { QuotePreview } from "@/components/studio/testimonials/quote-preview";
import { asPhoto, problemsOnPage as testimonialProblemsOnPage, testimonialPartOf, testimonialParts } from "@/components/studio/testimonials/testimonial-doc";
import { creationDocSchema, type CreationDoc } from "@/features/creations/doc";
import type { CreationPictures } from "@/features/creations/types";
import { onHomePage } from "@/features/home/on-home-page";
import { instagramAddress, embedAddress } from "@/features/instagram/rules";
import type { StudioMedia } from "@/features/media/studio";
import { testimonialDocSchema, type TestimonialDoc } from "@/features/testimonials/doc";
import { localePath } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { studioNav, studioPart } from "@/lib/site-config";

/* No creation, customer, quote or rating is ever made up: these entries exist only here and say so themselves. */

const id = (number: number) => `3f0e9a52-6c1d-4f0b-9a55-0a2c6f1d7e1${number}`;
const today = "2027-01-02";
const consent = { source: "The test itself", permission: "The test itself", approvedOn: "2027-01-01" };
const media = (number: number, part: Partial<StudioMedia> = {}): StudioMedia => ({ id: id(number), kind: "image", src: `/uploads/${number}/1600.webp`, srcSet: `/uploads/${number}/640.webp 640w`, alt: { en: `Test picture ${number}` }, caption: null, width: 1600, height: 1200, visualization: false, focalX: 40, focalY: 60, ...part });
const libraryOf = (...items: StudioMedia[]): CreationPictures => Object.fromEntries(items.map((item) => [item.id, asCreationPicture(item)]));

const creation: CreationDoc = { slug: "test-entry-one", title: { en: "Test entry one" }, story: { en: "" }, pictures: [id(1)], productId: null, completedOn: null, featured: false, ...consent };
const testimonial: TestimonialDoc = { quote: { en: "These are the words of test entry one." }, authorName: "Test name one", authorDetail: { en: "" }, rating: null, photoId: null, ...consent };
const nothingAgreed = { source: "", permission: "", approvedOn: null };
const refusedBy = (checked: { ok: boolean; problems?: string[] }) => checked.problems ?? [];

/** Every problem must lead to the part it is about, and every part must be tried. */
function inPart(partOf: (problem: string) => string | undefined, parts: readonly { key: string }[], cases: [string, string[]][]) {
  for (const [part, problems] of cases) {
    assert.ok(problems.length > 0 && parts.some(({ key }) => key === part), part);
    for (const problem of problems) assert.equal(partOf(problem), part, problem);
  }
  assert.deepEqual(new Set(cases.map(([part]) => part)), new Set(parts.map(({ key }) => key)));
}

/* -------------------------------------------------------------------------- */
/* What stops publishing, named at its field.                                  */
/* -------------------------------------------------------------------------- */

test("every problem of a creation leads to its part", () => {
  const long = "x".repeat(5000);
  const library = libraryOf(media(1), media(2, { visualization: true }), media(3, { alt: { en: " " } }), media(4, { kind: "video", src: null, srcSet: undefined, videoSrc: "/uploads/4/video.mp4" }));
  const page = (patch: Partial<CreationDoc>) => problemsOnPage({ ...creation, ...patch }, library, today);
  const saving = (patch: object) => refusedBy(checkWith(creationDocSchema, { ...creation, ...patch }));
  assert.deepEqual(page({}), []);
  inPart(creationPartOf, creationParts, [
    ["title", [...page({ title: { en: "" } }), ...page({ story: { en: "", hi: "कुछ" } }), ...saving({ title: { en: long }, story: { en: long } })]],
    ["pictures", [...page({ pictures: [] }), ...page({ pictures: [id(4), id(2), id(3), id(9)] }), ...saving({ pictures: Array.from({ length: 30 }, (_, index) => `3f0e9a52-6c1d-4f0b-9a55-0a2c6f1d7${100 + index}`) }), ...saving({ pictures: ["no"] }), "A picture in it was deleted from the library, or marked there as a design visualization, just now. Publish again to see which one."]],
    ["details", [...page({ completedOn: "2027-02-01" }), ...saving({ completedOn: "soon", productId: "" }), "Choose the design again: the one that is linked does not exist."]],
    ["permission", [...page(nothingAgreed), ...page({ approvedOn: "2027-02-01" }), ...saving({ source: long, permission: long, approvedOn: "soon" })]],
    ["address", [...page({ slug: "Not Good" }), ...page({ slug: "new" }), ...saving({ slug: long }), 'Another creation already uses the address "a". Choose a different address.', 'Another creation had the address "a" before, and links to it still lead there. Choose a different address.']],
  ]);
  assert.equal(page(nothingAgreed).length, 3, "source, permission and approval date are each named");
  assert.equal(creationPartOf("The saved draft cannot be read. Save your changes again, or discard the draft."), undefined);
});

test("what is wrong with a picture stands at its own row, and what is wrong with the list above it", () => {
  const library = libraryOf(media(2, { visualization: true }), media(3, { alt: { en: "" } }), media(4, { kind: "video", src: null, srcSet: undefined, videoSrc: "/uploads/4/video.webm" }));
  const problems = problemsOnPage({ ...creation, pictures: [id(4), id(2), id(3), id(9)] }, library, today);
  const at = (index: number) => problemsOfPicture(problems, index).join(" ");
  assert.match(at(0), /^The first picture is a film without a still/);
  assert.match(at(1), /^Picture 2 is a design visualization/);
  assert.match(at(2), /^Picture 3 has no description/);
  assert.match(at(3), /^Picture 4 is no longer in the library/);
  assert.deepEqual(problemsOfList(problems), []);
  assert.deepEqual(problemsOfPicture(["Picture 12 has no description. Open it in the library and write one."], 0), [], "the first is not the twelfth");
  assert.deepEqual(problemsOfList(problemsOnPage({ ...creation, pictures: [], ...nothingAgreed }, library, today)), ["Add at least one photograph or film of the finished piece."]);

  assert.deepEqual(notesBeforePublishing({ pictures: [] }, library), ["There is no picture yet, so the page has only its words. Add a photograph in the editor."]);
  assert.equal(notesBeforePublishing({ pictures: [id(4), id(2), id(3), id(9)] }, library).length, 4, "the preview says the same of the pictures");
});

test("every problem of a testimonial leads to its part", () => {
  const long = "x".repeat(5000);
  const photos = { [id(1)]: asPhoto(media(1))!, [id(2)]: asPhoto(media(2, { visualization: true }))!, [id(3)]: asPhoto(media(3, { alt: { en: "" } }))! };
  const page = (patch: Partial<TestimonialDoc>) => testimonialProblemsOnPage({ ...testimonial, ...patch }, photos, today);
  const saving = (patch: object) => refusedBy(checkWith(testimonialDocSchema, { ...testimonial, ...patch }));
  assert.deepEqual([...page({}), ...page({ photoId: id(1), rating: 5 })], []);
  inPart(testimonialPartOf, testimonialParts.filter(({ key }) => key !== "looks"), [
    ["quote", [...page({ quote: { en: "Short" } }), ...saving({ quote: { en: long } })]],
    ["person", [...page({ authorName: "" }), ...page({ authorDetail: { en: "", gu: "કંઈક" } }), ...page({ photoId: id(2) }), ...page({ photoId: id(3) }), ...page({ photoId: id(9) }), ...saving({ authorName: long, authorDetail: { en: long }, rating: 7, photoId: "no" }), "A picture in it was deleted from the library, or marked there as a design visualization, just now. Publish again to see which one."]],
    ["permission", [...page(nothingAgreed), ...page({ approvedOn: "2027-02-01" }), ...saving({ source: long, permission: long, approvedOn: "soon" })]],
  ]);
});

/* -------------------------------------------------------------------------- */
/* Pictures, films and designs.                                                */
/* -------------------------------------------------------------------------- */

test("a picture chosen in the window is known as the server would describe it", () => {
  const photo = asCreationPicture(media(1));
  assert.deepEqual(photo.picture, { src: "/uploads/1/1600.webp", srcSet: "/uploads/1/640.webp 640w", width: 1600, height: 1200, focalX: 40, focalY: 60 });
  assert.equal(photo.film, undefined);
  const film = asCreationPicture(media(4, { kind: "video", src: null, srcSet: undefined, videoSrc: "/uploads/4/video.webm" }));
  assert.deepEqual([film.picture, film.film], [null, { src: "/uploads/4/video.webm" }]);
  assert.equal(asThumb(film).src, null);
  assert.equal(shows("video", false), "Film of a real finished piece");
  assert.equal(asPhoto(media(1, { src: null })), undefined, "a photo that cannot be shown is none");
});

test("a design is found by its name or its reference, and a hidden one says what becomes of its link", () => {
  const designs = [{ id: "DP001", name: "River Channel", onWebsite: true }, { id: "DP010", name: "Café tray", onWebsite: false }];
  const found = (typed: string) => designsFound(designs, typed).map((design) => design.id);
  assert.deepEqual([found(""), found("  "), found("dp0"), found("CHANNEL river"), found("cafe"), found("river tray")], [[], [], ["DP001", "DP010"], ["DP001"], ["DP010"], []]);
  const field = (value: string | null) => renderToStaticMarkup(createElement(DesignField, { value, onChange: () => {}, designs }));
  assert.match(field(null), /None chosen\..*Search by name or reference/);
  assert.match(field("DP010"), /Café tray.*DP010.*Visitors cannot open this design in the shop now/);
  assert.match(field("DP999"), /A design that is not there any more/);
});

/* -------------------------------------------------------------------------- */
/* What the screens say.                                                       */
/* -------------------------------------------------------------------------- */

test("the part about permission says it is for Studio only, and names what is missing at its field", () => {
  const shown = problemsOnPage({ ...creation, ...nothingAgreed }, libraryOf(media(1)), today);
  for (const what of ["creation", "testimonial"] as const) {
    const part = renderToStaticMarkup(createElement(PermissionPart, { id: "x", what, value: nothingAgreed, onChange: () => {}, shown, today }));
    assert.match(part, /visitors never see this part/);
    assert.equal(part.match(/aria-invalid="true"/g)?.length, 3);
    for (const problem of shown) assert.ok(part.includes(problem), problem);
  }
});

test("deleting says what goes, what stays in the library, and that hiding is the other way", () => {
  assert.match(goneForGood("creation", "published"), /^Its page, its story, the permission and its whole history are deleted\. This cannot be undone\. Its pictures stay in the library.*hide it instead\.$/);
  assert.match(goneForGood("testimonial", "draft"), /^The quote, the name, the permission and the whole history are deleted\./);
  assert.doesNotMatch(goneForGood("testimonial", "draft"), /hide it instead/, "what is not on the website cannot be hidden");
});

test("creations and testimonials are asked about, hidden and previewed like the other records", () => {
  const row = (part: object = {}) => ({ status: "published" as const, hasDraft: false, ...part });
  assert.equal(bulkQuestion("creation", "published", [row({ status: "draft" })])?.text, "Visitors can see it on the website straight away.");
  assert.equal(bulkQuestion("testimonial", "hidden", [row(), row()])?.title, "Hide 2 testimonials?");
  assert.match(hideText("creation", "a"), /leaves the gallery and the home page/);
  assert.match(hideText("testimonial", id(1)), /leaves the website at once/);
  assert.equal(editorHref("testimonial", { id: id(1), slug: id(1) }), `/studio/testimonials/${id(1)}`);
  assert.deepEqual(previewPlace("creation", { id: id(1), slug: "a" }), { address: `/studio/creations/${id(1)}/preview`, back: { label: "Back to the editor", href: `/studio/creations/${id(1)}` } });
  assert.match(versionLine({ kind: "creation", status: "draft", publishedAt: null }), /The creation is not published yet, so visitors do not see it\./);
  const part = (pathname: string) => studioPart(pathname, studioNav);
  assert.deepEqual(["/studio/creations/order", "/studio/testimonials/new", "/studio/instagram"].map((at) => [part(at)?.label, part(at)?.ownerOnly]), [["Creations", false], ["Testimonials", false], ["Instagram", false]]);
});

test("a testimonial is found by its name and its words, never by the id that stands for its address", () => {
  const row = (number: number, part: Partial<ContentRow>): ContentRow => ({ id: id(number), slug: id(number), title: "", topics: [], status: "draft", version: 1, hasDraft: false, changed: "", changedAt: 0, published: "", publishedAt: null, path: "/testimonials", ...part });
  const rows = [row(1, { title: "Test name one", quote: "These are the words of test entry one." }), row(2, { title: "Test name two", quote: "Something else." }), row(3, { slug: "test-entry-three", title: "Test entry three" })];
  const found = (q: string) => rowsInContentView(rows, { q, status: "", topic: "", draft: false }).map((item) => item.id);
  assert.deepEqual([found("words entry"), found("name two"), found("test-entry-three"), found("3f0e9a52")], [[id(1)], [id(2)], [id(3)], []]);
});

/* -------------------------------------------------------------------------- */
/* How it looks.                                                               */
/* -------------------------------------------------------------------------- */

test("a testimonial is shown as the website draws it: stars and a photo only when there are any", () => {
  const draw = (doc: Partial<TestimonialDoc>, photo?: StudioMedia) => renderToStaticMarkup(createElement(QuotePreview, { id: id(1), doc: { ...testimonial, ...doc }, photo: photo && asPhoto(photo) }));
  const plain = draw({});
  assert.match(plain, /On a phone.*These are the words of test entry one\..*Test name one.*On a computer/);
  assert.doesNotMatch(plain, /out of 5|<img|Language shown|The test itself/, "nothing that was not given, and nothing of the permission");
  assert.match(draw({ rating: 4 }), /4 out of 5/);
  assert.match(draw({}, media(1)), /<img/);
  assert.doesNotMatch(draw({}, media(2, { visualization: true })), /<img/, "a design visualization is no photo of a customer");
  assert.match(draw({ quote: { en: testimonial.quote.en, hi: "ये परीक्षण के शब्द हैं।" } }), /Language shown.*English.*Hindi/);
  assert.match(draw({ quote: { en: " " } }), /once there is a quote/);
});

test("Studio marks as many entries as the home page really shows", () => {
  const section = (key: "creations" | "testimonials" | "instagram") => ({ key, texts: { heading: "Test" }, pictures: {} });
  const href = (path: string) => localePath("en", path);
  const numbers = [1, 2, 3, 4, 5];
  const page = renderToStaticMarkup(
    createElement(HomeView, {
      sections: [section("creations"), section("testimonials"), section("instagram")],
      products: [],
      described: {},
      arrivals: [],
      posts: [],
      creations: numbers.map((number) => ({ slug: `test-entry-${number}`, title: `Test entry ${number}`, featured: false, cover: { id: id(number), picture: { src: `/uploads/${number}/640.webp`, focalX: 50, focalY: 50 }, alt: "Test", caption: "" } })),
      testimonials: numbers.map((number) => ({ id: id(number), quote: `Words of test entry ${number}.`, quoteLang: "en" as const, name: `Test name ${number}` })),
      instagram: { posts: numbers.map((number) => ({ id: id(number), kind: "post" as const, code: `TESTENTRY${number}`, href: instagramAddress({ kind: "post", code: `TESTENTRY${number}` }), embed: embedAddress({ code: `TESTENTRY${number}` }) })) },
      locale: "en",
      t: getDictionary("en"),
      href,
    }),
  );
  const counted = (words: (number: number) => string) => numbers.filter((number) => page.includes(words(number))).length;
  assert.equal(counted((number) => `/creations/test-entry-${number}"`), onHomePage.creations);
  assert.equal(counted((number) => `Words of test entry ${number}.`), onHomePage.testimonials);
  assert.equal(counted((number) => `/p/TESTENTRY${number}/`), onHomePage.instagram);

  const posts = numbers.map((number) => ({ key: String(number), visible: number !== 2 }));
  assert.deepEqual([lastOnHomePage(posts), lastOnHomePage(posts.slice(0, 4)), lastOnHomePage([])], ["4", undefined, undefined], "the third that is shown, and only when more follow");
});

test("the three new sections say in the preview what they wait for, with a button only where it leads somewhere", () => {
  const href = (path: string) => localePath("en", path);
  const waiting = (key: "creations" | "testimonials" | "instagram" | "journal") => renderToStaticMarkup(createElement(WaitingSection, { section: { key, texts: { heading: "Test", button: "Test button" }, pictures: {} }, href }));
  assert.match(waiting("creations"), /No finished piece is published yet\./);
  assert.match(waiting("testimonials"), /No testimonial is published yet\./);
  assert.match(waiting("instagram"), /No Instagram post is shown yet\./);
  for (const key of ["creations", "testimonials", "instagram"] as const) assert.doesNotMatch(waiting(key), /<a /);
  assert.match(waiting("journal"), /href="\/en\/journal"/);
});
