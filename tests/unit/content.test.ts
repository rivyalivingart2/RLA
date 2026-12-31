import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { infoPages } from "../../src/features/content/info-pages";
import { docFromSections, excerptOf, isVisible, pagesFromSeed, partsOf } from "../../src/features/content/types";

const read = (name: string) => JSON.parse(readFileSync(`db/seed/content/${name}.json`, "utf8"));

test("every seed record has a unique, url-safe address and real text", () => {
  for (const name of ["faqs", "journal", "pages"]) {
    const rows: { slug: string }[] = read(name);
    assert.equal(new Set(rows.map((row) => row.slug)).size, rows.length, `${name}: addresses are unique`);
    assert.ok(rows.every((row) => /^[a-z0-9-]+$/.test(row.slug)), `${name}: addresses are url-safe`);
  }
  assert.ok(read("faqs").every((faq: { question: string; answer: string }) => faq.question && faq.answer.length > 40));
  assert.ok(read("journal").every((post: { sections: unknown[] }) => post.sections.length > 0));
});

test("an FAQ only points at a policy page that exists", () => {
  const policies = new Set(read("pages").map((page: { slug: string }) => page.slug));
  for (const faq of read("faqs")) if (faq.policySlug) assert.ok(policies.has(faq.policySlug), faq.policySlug);
});

test("drafts are shown only while the site is private", () => {
  assert.equal(isVisible("published", true), true);
  assert.equal(isVisible("draft", false), true);
  assert.equal(isVisible("draft", true), false);
  assert.equal(isVisible("hidden", false), false);
});

test("sections become a document of headings and paragraphs", () => {
  const doc = docFromSections([{ heading: "One", paragraphs: ["a", "b"] }], "Lead");
  assert.deepEqual(doc.content.map((node) => node.type), ["paragraph", "heading", "paragraph", "paragraph"]);
});

test("an excerpt is cut at a word", () => {
  assert.equal(excerptOf("short"), "short");
  assert.equal(excerptOf("one two three four", 9), "one two…");
});

test("a document is cut at its headings, and each information page has the parts its layout shows", () => {
  const doc = docFromSections([{ heading: "Big", paragraphs: [] }, { heading: "Small", level: 3, paragraphs: ["a"] }, { heading: "Next", paragraphs: ["b"] }], "Lead");
  const { before, parts } = partsOf(doc.content, 2);
  assert.equal(before.length, 1);
  assert.deepEqual(parts.map((part) => part.nodes.length), [2, 1]);
  assert.equal(partsOf(parts[0].nodes, 3).parts.length, 1);

  const pages = pagesFromSeed(read("pages"));
  const expected = { about: 3, process: 4, "materials-care": 2 };
  for (const [slug, count] of Object.entries(expected)) {
    const page = pages.find((candidate) => candidate.slug === slug);
    assert.ok(page && page.kind === "info" && slug in infoPages, slug);
    assert.equal(partsOf(page.body.content, 2).parts.length, count, slug);
  }
  const care = pages.find((page) => page.slug === "materials-care")!;
  assert.deepEqual(partsOf(care.body.content, 2).parts.map((part) => partsOf(part.nodes, 3).parts.length), [3, 3]);
});
