import assert from "node:assert/strict";
import { test } from "node:test";
import { lineOf } from "../../src/components/studio/editor/draft-doc";
import { checkDoc, followLinks, keepRows, onlyMissing, openDoc, partOf, problemsOfQuestion, problemsOfRow, type FieldRow } from "../../src/components/studio/products/editor/editor-doc";
import type { ProductListCollection } from "../../src/components/studio/products/products-table";
import { publishProblems, type DocField, type ProductDoc } from "../../src/features/products/doc";
import { readView, rowsInView, writeView, type ListView } from "../../src/features/products/list-view";

const category = "5b1f6f0e-6f0a-4c59-9d5e-0c3f1f6a7b11";
const picture = (last: string) => `0d9a7c2e-3b44-4f0e-8a51-7e2b9c4d6f2${last}`;
const wood: DocField = { key: "wood", type: "select", label: { en: "Which wood?" }, options: [{ value: "teak", label: { en: "Teak" } }, { value: "oak", label: { en: "Oak" } }], required: true };
const teak: DocField = { key: "teak", type: "text", label: { en: "About the teak" }, options: [], required: false, visibleWhen: { field: "wood", value: "teak" } };

const doc: ProductDoc = {
  slug: "ocean-tray",
  categoryId: category,
  name: { en: "Ocean tray" },
  subtitle: { en: "A serving tray" },
  story: { en: "Poured in two layers of blue resin." },
  material: { en: "Resin and walnut" },
  dimensions: { en: "40 x 25 cm" },
  priceInr: null,
  deliveryDays: null,
  featured: false,
  sortOrder: 10,
  variants: [{ id: "first", name: { en: "Small" }, priceInr: null, active: true }],
  images: [{ mediaId: picture("2"), role: "gallery", alt: { en: "A blue resin tray on a table" } }],
  fields: [wood, teak],
};

/* -------------------------------------------------------------------------- */
/* The editor's working copy.                                                  */
/* -------------------------------------------------------------------------- */

test("\"ask only when\" follows a question and a choice that get another name", () => {
  const { fields } = openDoc(doc, 0);
  const [question, after] = fields;
  const change = (next: Partial<FieldRow>) => followLinks([{ ...question, ...next }, after])[1].visibleWhen;

  assert.deepEqual(change({ key: "timber" }), { field: "timber", value: "teak" });
  const renamed = question.options.map((option) => (option.value === "teak" ? { ...option, value: "old_teak" } : option));
  assert.deepEqual(change({ key: "timber", options: renamed }), { field: "timber", value: "old_teak" });
  assert.deepEqual(change({ options: [...question.options].reverse() }), { field: "wood", value: "teak" }, "another order of the choices changes nothing");

  // What is gone leaves the condition as it was, and the checklist says so.
  assert.deepEqual(followLinks([after])[0].visibleWhen, { field: "wood", value: "teak" });
  assert.deepEqual(change({ options: question.options.slice(1) }), { field: "wood", value: "teak" });
  assert.match(publishProblems({ ...doc, fields: [teak] }).join(), /asked only after a certain answer/);
});

test("after publishing, the editor carries on with the variants' lasting ids and the rows it had", () => {
  const before = openDoc({ ...doc, variants: [...doc.variants, { id: "new-1", name: { en: "Large" }, priceInr: 5_000, active: true }] }, 3);
  const lasting = "7c0e2f1a-9a55-4b1b-8a56-2f1f3a9b7c10";
  const published: ProductDoc = { ...doc, variants: [doc.variants[0], { id: lasting, name: { en: "Large" }, priceInr: 5_000, active: true }] };
  const after = keepRows(published, before, 3);

  assert.deepEqual(after.variants.map((variant) => variant.id), ["first", lasting], "a second save must not make the variant anew");
  const names = (of: typeof before) => [of.variants, of.images, of.fields, ...of.fields.map((field) => field.options)].map((rows) => rows.map((row) => row.uid));
  assert.deepEqual(names(after), names(before), "nothing on the screen is drawn afresh");
  assert.deepEqual(followLinks([{ ...after.fields[0], key: "timber" }, after.fields[1]])[1].visibleWhen, { field: "timber", value: "teak" }, "and the questions are still joined");

  const shorter = keepRows({ ...published, variants: published.variants.slice(0, 1) }, before, 4);
  assert.equal(shorter.variants.length, 1, "a list of another length gets names of its own");
});

test("only what the server would keep differently counts as unsaved", () => {
  const open = openDoc(doc, 0);
  const fingerprint = (work: typeof open) => lineOf(checkDoc(work), work);
  assert.equal(fingerprint({ ...open, name: { en: "Ocean tray " } }), fingerprint(open));
  assert.notEqual(fingerprint({ ...open, name: { en: "Ocean trays" } }), fingerprint(open));
  const checked = checkDoc({ ...open, name: { en: "x".repeat(121) } });
  assert.ok(!checked.ok && /name may be up to 120/.test(checked.problems[0]));
});

/* -------------------------------------------------------------------------- */
/* Problems and the part of the page they are about.                           */
/* -------------------------------------------------------------------------- */

test("every line the checklist can show leads to its part of the page", () => {
  const question = (change: Partial<DocField>): ProductDoc["fields"] => [{ key: "edge", type: "text", label: { en: "Edge" }, options: [], required: false, ...change }];
  const image = doc.images[0];
  /** For each part, documents that between them cause every sentence of `publishProblems` about it. */
  const wrong: Record<string, Partial<ProductDoc>[]> = {
    details: [{ name: { en: "" }, subtitle: { en: "" }, story: { en: "" }, material: { en: "" }, dimensions: { en: "" } }],
    category: [{ slug: "Ocean Tray" }, { slug: "collection" }],
    price: [{ priceInr: 0, deliveryDays: 0 }],
    variants: [{ variants: [{ id: "a", name: { en: "" }, priceInr: 0, active: true }, { id: "a", name: { en: "B" }, priceInr: null, active: true }] }],
    pictures: [{ images: [] }, { images: [{ ...image, alt: { en: "" }, role: "scene" }, { ...image, role: "scene" }] }],
    questions: [
      { fields: [...question({ label: { en: "" } }), ...question({ key: "Bad key" }), ...question({})] },
      { fields: question({ type: "select", options: [{ value: "", label: { en: "" } }] }) },
      { fields: question({ type: "select", options: [{ value: "a", label: { en: "A" } }, { value: "a", label: { en: "A" } }] }) },
      { fields: [...question({ type: "number", min: 600 }), ...question({ key: "width", type: "number", min: 9, max: 3 }), ...question({ key: "quantity", type: "number", max: 501 })] },
      { fields: question({ visibleWhen: { field: "wood", value: "teak" } }) },
    ],
  };
  let lines = 0;
  for (const [part, changes] of Object.entries(wrong)) {
    for (const change of changes) {
      const problems = publishProblems({ ...doc, ...change });
      assert.ok(problems.length > 0);
      for (const problem of problems) assert.equal(partOf(problem), part, problem);
      lines += problems.length;
    }
  }
  assert.ok(lines >= 24, `${lines} lines were looked at`);
  // What only the server can find out.
  assert.equal(partOf('Another product already uses the address "ocean-tray". Choose a different address.'), "category");
  assert.equal(partOf("Choose a category."), "category");
  assert.equal(partOf("Picture 4 is no longer in the library. Remove it from the product."), "pictures");

  // A wrong value is pointed out at once; what is merely not filled in waits until the owner asks to publish.
  assert.ok(publishProblems({ ...doc, ...wrong.details[0] }).every(onlyMissing));
  assert.ok(!publishProblems({ ...doc, slug: "collection", priceInr: 0 }).some(onlyMissing));
});

test("a problem is shown at the row it is about, also when two questions read the same", () => {
  const colour = (key: string): DocField => ({ key, type: "select", label: { en: "Colour" }, options: [], required: false });
  const fields = [colour("colour"), colour("colour_2"), ...Array.from({ length: 7 }, (_, index): DocField => ({ ...teak, key: `text_${index}`, visibleWhen: undefined })), { ...colour("colour_3"), label: { en: "" } }];
  const problems = publishProblems({ ...doc, fields });
  const at = (index: number) => problemsOfQuestion(problems, fields[index], index);
  assert.deepEqual(at(0), ['Question 1 ("Colour") needs at least two choices.'], "question 1, and neither 2 nor 10");
  assert.deepEqual(at(1), ['Question 2 ("Colour") needs at least two choices.']);
  assert.deepEqual(at(9), ["Question 10 needs its wording in English.", "Question 10 needs at least two choices."]);

  const same = [wood, { ...wood, label: { en: "Again" } }];
  const shared = publishProblems({ ...doc, fields: same });
  assert.ok([0, 1].every((index) => /share the short name "wood"/.test(problemsOfQuestion(shared, same[index], index)[0])), "both questions say that they share a name");

  const variants = publishProblems({ ...doc, variants: Array.from({ length: 11 }, (_, index) => ({ id: String(index), name: { en: index === 0 || index === 10 ? "" : "Size" }, priceInr: null, active: true })) });
  assert.deepEqual(problemsOfRow(variants, "Variant", 0), ["Variant 1 needs an English name."]);
});

/* -------------------------------------------------------------------------- */
/* The product list: what the address says, and what it leaves.                */
/* -------------------------------------------------------------------------- */

const collections: ProductListCollection[] = [
  { slug: "furniture", name: "Furniture", categories: [{ slug: "tables", name: "Tables" }, { slug: "seating", name: "Seating" }] },
  { slug: "memory", name: "Memory art (hidden)", categories: [{ slug: "frames", name: "Frames" }] },
];
const sortable = ["name", "price"];
const nothing: ListView = { q: "", status: "", collection: "", category: "", featured: "", draft: false, sort: null, page: 1 };
const read = (address: string) => readView(new URLSearchParams(address), collections, sortable);

test("the list's view survives a trip through the address", () => {
  const view: ListView = { q: "live edge, 2", status: "hidden", collection: "furniture", category: "tables", featured: "no", draft: true, sort: { column: "price", descending: true }, page: 3 };
  assert.deepEqual(read(writeView(view)), view);
  assert.equal(writeView(nothing), "");
  assert.deepEqual(read(""), nothing);
  assert.deepEqual(read(writeView({ ...nothing, sort: { column: "name", descending: false } })).sort, { column: "name", descending: false });
});

test("an old or mistyped address still opens the list", () => {
  assert.deepEqual(read("status=gone&collection=nowhere&category=nothing&featured=maybe&draft=1&sort=colour&dir=desc&page=-2"), nothing);
  assert.equal(read("page=2.5").page, 1);
  assert.equal(read("category=frames").category, "frames");
  assert.equal(read("collection=furniture&category=frames").category, "", "a category counts only inside the chosen collection");
  assert.equal(read(`q=${"x".repeat(150)}`).q.length, 100);
});

test("search and filters leave the rows that match all of them", () => {
  const row = (id: string, name: string, more: Partial<Parameters<typeof rowsInView>[0][number]> = {}) => ({ id, name, material: "Resin and oak", status: "published" as const, collectionSlug: "furniture", categorySlug: "tables", featured: false, hasDraft: false, ...more });
  const rows = [
    row("DP001", "River Channel", { featured: true }),
    row("DP002", "Live-edge bench", { categorySlug: "seating", hasDraft: true }),
    row("DP003", "Café table", { status: "hidden" }),
    row("DP004", "Bridal bouquet", { collectionSlug: "memory", categorySlug: "frames", material: "Preserved flowers", status: "draft" }),
  ];
  const left = (view: Partial<ListView>) => rowsInView(rows, { ...nothing, ...view }).map((item) => item.id);
  assert.deepEqual(left({}), ["DP001", "DP002", "DP003", "DP004"]);
  assert.deepEqual(left({ q: "  " }), ["DP001", "DP002", "DP003", "DP004"]);
  assert.deepEqual(left({ q: "live edge" }), ["DP002"]);
  assert.deepEqual(left({ q: "cafe" }), ["DP003"]);
  assert.deepEqual(left({ q: "dp00 flowers" }), ["DP004"], "every word must be found, in the name, the reference or the material");
  assert.deepEqual(left({ status: "published" }), ["DP001", "DP002"]);
  assert.deepEqual(left({ collection: "furniture", category: "tables" }), ["DP001", "DP003"]);
  assert.deepEqual(left({ featured: "yes" }), ["DP001"]);
  assert.deepEqual(left({ featured: "no", status: "published" }), ["DP002"]);
  assert.deepEqual(left({ draft: true }), ["DP002"]);
});
