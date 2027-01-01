import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { eq } from "drizzle-orm";
import { neonExecutor } from "../../src/db/neon-executor";
import { media, productImages, storedFiles } from "../../src/db/schema";
import { seedProductsIfEmpty } from "../../src/db/seed";
import { loadCatalogue } from "../../src/features/products/catalogue";
import type { ProductDoc } from "../../src/features/products/doc";
import { picturesFromDoc, previewNotes, productFromDoc } from "../../src/features/products/preview";
import { getStudioProduct, listStudioProducts, type StudioPicture } from "../../src/features/products/studio";
import { toSummary } from "../../src/features/products/summary";
import { listTaxonomy, type TaxonomyCollection } from "../../src/features/products/taxonomy";
import { localizeProduct } from "../../src/features/products/types";
import type { Staff } from "../../src/features/staff/store";
import { createNeonTestDatabase } from "../helpers/neon-database";

/** Without the keys that are present but undefined, so two records can be compared by what they say. */
const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value));

const tables = randomUUID();
const consoles = randomUUID();
const frames = randomUUID();

/** Two collections: the second is hidden, and so is the second category of the first. */
const taxonomy: TaxonomyCollection[] = [
  {
    id: randomUUID(),
    slug: "furniture-and-spatial-art",
    name: { en: "Furniture and spatial art", hi: "फ़र्नीचर और स्थान कला" },
    description: null,
    visible: true,
    sortOrder: 0,
    categories: [
      { id: tables, slug: "tables", name: { en: "Tables", gu: "ટેબલ" }, visible: true, sortOrder: 0, productCount: 3 },
      { id: consoles, slug: "consoles", name: { en: "Consoles" }, visible: false, sortOrder: 1, productCount: 0 },
    ],
  },
  {
    id: randomUUID(),
    slug: "memory-art",
    name: { en: "Memory art" },
    description: null,
    visible: false,
    sortOrder: 1,
    categories: [{ id: frames, slug: "frames", name: { en: "Frames" }, visible: true, sortOrder: 0, productCount: 0 }],
  },
];

const shown = randomUUID();
const uploaded = randomUUID();
const gone = randomUUID();

/** The library's entries: one picture with an address, one upload without one yet. The third picture of the draft is not in the library. */
const pictures: Record<string, StudioPicture> = {
  [shown]: { src: "/products/river-channel.webp", alt: { en: "A table" }, width: 1600, height: 1200, visualization: true, focalX: 40, focalY: 60 },
  [uploaded]: { src: null, alt: { en: "A table in a room" }, width: 1200, height: 800, visualization: true, focalX: 50, focalY: 50 },
};

/** A draft as the editor saves it: partly translated, with a variant switched off and pictures in every state. */
const draft: ProductDoc = {
  slug: "river-channel",
  categoryId: tables,
  name: { en: "River Channel Table", hi: "नदी मेज़" },
  subtitle: { en: "A long table with a resin river" },
  story: { en: "Poured in three layers over a week." },
  material: { en: "Walnut and resin" },
  dimensions: { en: "180 x 90 cm", gu: "૧૮૦ x ૯૦ સેમી" },
  priceInr: 145_000,
  deliveryDays: 35,
  featured: true,
  sortOrder: 7,
  variants: [
    { id: "9d1c", name: { en: "Six seats", hi: "छह सीटें" }, priceInr: 145_000, active: true },
    { id: "new-1", name: { en: "Eight seats" }, priceInr: null, active: true },
    { id: "77aa", name: { en: "Bench to match" }, priceInr: 40_000, active: false },
  ],
  images: [
    { mediaId: shown, role: "gallery", alt: { en: "The table from above", hi: "ऊपर से मेज़" } },
    { mediaId: uploaded, role: "scene", alt: { en: "The table in a dining room" } },
    { mediaId: gone, role: "gallery", alt: { en: "A close view of the river" } },
  ],
  fields: [
    {
      key: "wood",
      type: "select",
      label: { en: "Which wood?", hi: "कौन सी लकड़ी?" },
      hint: { en: "We confirm what is in stock." },
      options: [
        { value: "walnut", label: { en: "Walnut", hi: "अखरोट" } },
        { value: "teak", label: { en: "Teak" } },
      ],
      required: true,
    },
    { key: "notes", type: "text", label: { en: "Anything else?" }, options: [], required: false, maxLength: 300, visibleWhen: { field: "wood", value: "teak" } },
  ],
};

test("a draft becomes the product its public page would show", () => {
  assert.deepEqual(plain(productFromDoc("DP001", draft, pictures, taxonomy, "en")), {
    id: "DP001",
    slug: "river-channel",
    name: "River Channel Table",
    subtitle: "A long table with a resin river",
    story: "Poured in three layers over a week.",
    material: "Walnut and resin",
    dimensions: "180 x 90 cm",
    size: "large",
    category: { slug: "tables", name: "Tables", sortOrder: 0 },
    collection: { slug: "furniture-and-spatial-art", name: "Furniture and spatial art", sortOrder: 0 },
    images: [{ src: "/products/river-channel.webp", alt: "The table from above", role: "gallery", visualization: true, focalX: 40, focalY: 60 }],
    fields: [
      {
        key: "wood",
        type: "select",
        label: "Which wood?",
        hint: "We confirm what is in stock.",
        options: [
          { value: "walnut", label: "Walnut" },
          { value: "teak", label: "Teak" },
        ],
        required: true,
      },
      { key: "notes", type: "text", label: "Anything else?", options: [], required: false, maxLength: 300, visibleWhen: { field: "wood", value: "teak" } },
    ],
    variants: [
      { id: "9d1c", name: "Six seats", priceInr: 145_000 },
      { id: "new-1", name: "Eight seats" },
    ],
    priceInr: 145_000,
    deliveryDays: 35,
    featured: true,
  });
});

test("the preview is in the chosen language, and in English where a text is not translated", () => {
  const hindi = productFromDoc("DP001", draft, pictures, taxonomy, "hi");
  assert.deepEqual(
    [hindi.name, hindi.subtitle, hindi.dimensions, hindi.category.name, hindi.collection.name],
    ["नदी मेज़", "A long table with a resin river", "180 x 90 cm", "Tables", "फ़र्नीचर और स्थान कला"],
  );
  assert.deepEqual(hindi.variants.map((variant) => variant.name), ["छह सीटें", "Eight seats"]);
  assert.equal(hindi.images[0].alt, "ऊपर से मेज़");
  assert.deepEqual([hindi.fields[0].label, hindi.fields[0].hint, hindi.fields[0].options.map((option) => option.label)], ["कौन सी लकड़ी?", "We confirm what is in stock.", ["अखरोट", "Teak"]]);

  const gujarati = productFromDoc("DP001", draft, pictures, taxonomy, "gu");
  assert.deepEqual([gujarati.name, gujarati.dimensions, gujarati.category.name], ["River Channel Table", "૧૮૦ x ૯૦ સેમી", "ટેબલ"]);
});

test("a variant that is switched off is not offered, and one without a price takes the product's", () => {
  const { variants, priceInr } = productFromDoc("DP001", draft, pictures, taxonomy, "en");
  assert.deepEqual(variants.map((variant) => variant.id), ["9d1c", "new-1"]);
  assert.equal(variants[1].priceInr, undefined, "no price of its own");
  assert.equal(priceInr, 145_000);

  const onRequest = productFromDoc("DP001", { ...draft, priceInr: null, deliveryDays: null }, pictures, taxonomy, "en");
  assert.deepEqual([onRequest.priceInr, onRequest.deliveryDays], [undefined, undefined], "an empty price is Price on request, not a price of nothing");
});

test("every picture keeps its place, with no address for one that cannot be shown yet", () => {
  assert.deepEqual(picturesFromDoc(draft, pictures, "hi"), [
    { src: "/products/river-channel.webp", alt: "ऊपर से मेज़", role: "gallery", visualization: true, focalX: 40, focalY: 60 },
    { src: null, alt: "The table in a dining room", role: "scene", visualization: true, focalX: 50, focalY: 50 },
    { src: null, alt: "A close view of the river", role: "gallery", visualization: false, focalX: 50, focalY: 50 },
  ]);
  assert.deepEqual(picturesFromDoc({ ...draft, images: [] }, pictures, "en"), []);
  // The product itself carries only what the website can show, as the public catalogue does.
  assert.deepEqual(productFromDoc("DP001", draft, pictures, taxonomy, "en").images.map((image) => image.src), ["/products/river-channel.webp"]);
});

test("a draft whose category is gone still draws, with no category or collection", () => {
  const lost = productFromDoc("DP001", { ...draft, categoryId: randomUUID() }, pictures, taxonomy, "en");
  assert.deepEqual([lost.category, lost.collection], [{ slug: "", name: "", sortOrder: 0 }, { slug: "", name: "", sortOrder: 0 }]);
  assert.equal(lost.name, "River Channel Table");
});

test("an unfinished draft draws without failing", () => {
  const empty: ProductDoc = { ...draft, name: { en: "" }, subtitle: { en: "" }, story: { en: "" }, material: { en: "" }, dimensions: { en: "" }, priceInr: null, deliveryDays: null, variants: [], images: [], fields: [] };
  const product = productFromDoc("DP121", empty, {}, taxonomy, "gu");
  assert.deepEqual([product.id, product.name, product.images, product.variants, product.fields, product.priceInr], ["DP121", "", [], [], [], undefined]);
});

test("the notes say where the website would differ from the preview", () => {
  const ready = { ...draft, images: draft.images.slice(0, 1) };
  assert.deepEqual(previewNotes(ready, pictures, taxonomy), [], "nothing to add for a product that is shown as it will be");

  assert.deepEqual(previewNotes(draft, pictures, taxonomy), [
    "Picture 3 is no longer in the library. Remove it from the product in the editor.",
    "1 picture cannot be shown yet. It is drawn here as an empty frame with its description, and the website leaves it out until it can be shown.",
  ]);

  const waiting = { ...draft, images: [draft.images[1], { ...draft.images[1], mediaId: randomUUID() }] };
  const library = { ...pictures, [waiting.images[1].mediaId]: pictures[uploaded] };
  assert.deepEqual(previewNotes(waiting, library, taxonomy), [
    "2 pictures cannot be shown yet. Each is drawn here as an empty frame with its description, and the website leaves them out until they can be shown.",
  ]);

  assert.deepEqual(previewNotes({ ...ready, images: [] }, pictures, taxonomy), ["This product has no pictures yet. The empty frame shows where the main picture will go."]);
});

test("the notes warn when publishing would not put the product on the website", () => {
  const ready = { ...draft, images: draft.images.slice(0, 1) };
  assert.deepEqual(previewNotes({ ...ready, categoryId: consoles }, pictures, taxonomy), ['The category "Consoles" is hidden, so this product stays off the website until the category is shown again.']);
  assert.deepEqual(previewNotes({ ...ready, categoryId: frames }, pictures, taxonomy), ['The collection "Memory art" is hidden, so this product stays off the website until the collection is shown again.']);
  assert.deepEqual(previewNotes({ ...ready, categoryId: randomUUID() }, pictures, taxonomy), ["The category of this product no longer exists. Choose a category in the editor."]);
});

test("the preview of an upload carries its ready copies, its size and its focus point", () => {
  const src = "/uploads/a/1600.webp";
  const upload: StudioPicture = { src, srcSet: `/uploads/a/640.webp 640w, ${src} 1600w`, alt: { en: "What the library calls it" }, width: 1600, height: 1067, visualization: false, focalX: 30, focalY: 80 };
  assert.deepEqual(picturesFromDoc({ ...draft, images: draft.images.slice(1, 2) }, { [uploaded]: upload }, "en"), [
    { src, srcSet: upload.srcSet, width: 1600, height: 1067, alt: "The table in a dining room", role: "scene", visualization: false, focalX: 30, focalY: 80 },
  ]);
});

test("for a published product the preview is the product visitors get", async () => {
  const url = "postgres://test:test@localhost:4444/test";
  const { db } = await createNeonTestDatabase();
  await seedProductsIfEmpty(neonExecutor(url), JSON.parse(readFileSync("db/seed/catalogue.json", "utf8")));
  // The reading functions take the signed-in person only to show that there is one.
  const staff: Staff = { id: randomUUID(), login: "owner@example.com", name: "Owner", role: "owner" };

  const catalogue = await loadCatalogue(db);
  const collections = await listTaxonomy(db, staff);
  assert.ok(catalogue.length > 0);

  // One product of every category: they differ in pictures, questions and where they sit in the shop.
  const samples = [...new Map(catalogue.map((product) => [product.category.slug, product])).values()];
  assert.ok(samples.length > 3);
  for (const published of samples) {
    const product = await getStudioProduct(db, staff, published.id);
    assert.ok(product, `${published.id} can be opened`);
    for (const locale of ["en", "hi", "gu"] as const) {
      assert.deepEqual(
        plain(productFromDoc(product.id, product.published, product.pictures, collections, locale)),
        plain(localizeProduct(published, locale)),
        `${published.id} in ${locale}`,
      );
    }
    assert.deepEqual(previewNotes(product.published, product.pictures, collections), [], `${published.id} is shown as it is`);
    assert.ok(picturesFromDoc(product.published, product.pictures, "en").every((picture) => picture.src !== null));
  }
});

test("a product whose main picture is an upload is on the website, in the lists and in the preview", async () => {
  const url = "postgres://test:test@localhost:4444/test";
  const { db } = await createNeonTestDatabase();
  await seedProductsIfEmpty(neonExecutor(url), JSON.parse(readFileSync("db/seed/catalogue.json", "utf8")));
  const staff: Staff = { id: randomUUID(), login: "owner@example.com", name: "Owner", role: "owner" };
  const before = (await loadCatalogue(db)).find((product) => product.id === "DP001")!;

  // A photograph of a real finished piece, as the library keeps it, put before the product's own pictures.
  const id = randomUUID();
  const variants = [640, 960, 1600].map((width) => ({ width, storageKey: `media/${id}/${width}.webp` }));
  await db.insert(storedFiles).values(variants.map(({ storageKey }) => ({ key: storageKey, contentType: "image/webp", bytes: 1, data: Buffer.from("a") })));
  await db.insert(media).values({ id, storageKey: variants[2].storageKey, variants, alt: { en: "The finished table", hi: "तैयार मेज़" }, visualization: false, contentType: "image/webp", width: 1600, height: 1067, bytes: 3, focalX: 30, focalY: 80 });
  await db.insert(productImages).values({ productId: "DP001", mediaId: id, role: "gallery", sortOrder: -1 });

  const catalogue = await loadCatalogue(db);
  const shown = catalogue.find((product) => product.id === "DP001")!;
  const copies = `/uploads/${id}/640.webp 640w, /uploads/${id}/960.webp 960w, /uploads/${id}/1600.webp 1600w`;
  assert.deepEqual(shown.images, [
    { src: `/uploads/${id}/1600.webp`, srcSet: copies, width: 1600, height: 1067, alt: { en: "The finished table", hi: "तैयार मेज़" }, role: "gallery", visualization: false, focalX: 30, focalY: 80 },
    ...before.images,
  ]);
  const card = toSummary(localizeProduct(shown, "hi")).image;
  assert.deepEqual([card?.srcSet, card?.alt, card?.visualization, card?.focalX, card?.focalY], [copies, "तैयार मेज़", false, 30, 80]);

  const product = await getStudioProduct(db, staff, "DP001");
  assert.ok(product);
  assert.deepEqual(plain(productFromDoc("DP001", product.published, product.pictures, await listTaxonomy(db, staff), "en")), plain(localizeProduct(shown, "en")));
  const row = (await listStudioProducts(db, staff)).find((item) => item.id === "DP001");
  assert.deepEqual(row?.image, { src: `/uploads/${id}/640.webp`, alt: "The finished table", visualization: false }, "the list draws it small, so it takes the smallest copy");

  // A video, or an upload with no copy of it, is not a picture anyone can be shown.
  await db.update(media).set({ variants: [] }).where(eq(media.id, id));
  assert.deepEqual((await loadCatalogue(db)).find((item) => item.id === "DP001")?.images, before.images);
});
