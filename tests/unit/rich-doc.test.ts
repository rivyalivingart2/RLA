import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { getSchema } from "@tiptap/core";
import { Node, Slice } from "@tiptap/pm/model";
import { EditorState } from "@tiptap/pm/state";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { InfoView } from "../../src/components/site/info-view";
import { RichText } from "../../src/components/site/rich-text";
import { levelLists, leftBehind, tidyPasted } from "../../src/components/studio/writing/paste";
import { textParts } from "../../src/components/studio/writing/schema";
import { infoPages, type InfoSlug } from "../../src/features/content/info-pages";
import { bodyFor, docPicture, docProblem, emptyDoc, isEmptyDoc, isSafeLink, leadsToStudio, linkFrom, linksOf, mediaIdsOf, openingCover, plainText, richDocLimits, richDocSchema, sameDoc, sizeOf, storedDoc } from "../../src/features/content/rich-doc";
import { pagesFromSeed, postsFromSeed, type DocPicture, type RichDoc } from "../../src/features/content/types";
import { getDictionary } from "../../src/i18n/dictionaries";

const read = (name: string) => JSON.parse(readFileSync(`db/seed/content/${name}.json`, "utf8"));
const seeds = [...postsFromSeed(read("journal")), ...pagesFromSeed(read("pages"))];

const schema = getSchema(textParts());
/** A document opened in the writing area and read back from it, or an error when it cannot hold it. */
function throughEditor(doc: unknown): unknown {
  const node = Node.fromJSON(schema, doc);
  node.check();
  return JSON.parse(JSON.stringify(node.toJSON()));
}

const id = "3f2b1c9a-6c1e-4f0a-9d53-0a1b2c3d4e5f";
const words = (text: string, ...marks: object[]) => ({ type: "text", text, ...(marks.length ? { marks } : {}) });
const p = (...content: object[]) => ({ type: "paragraph", ...(content.length ? { content } : {}) });
const h = (level: unknown, ...content: object[]) => ({ type: "heading", attrs: { level }, ...(content.length ? { content } : {}) });
const list = (type: string, ...items: object[][]) => ({ type, content: items.map((content) => ({ type: "listItem", content })) });
const quote = (...content: object[]) => ({ type: "blockquote", content });
const link = (href: unknown) => ({ type: "link", attrs: { href } });
const picture = (attrs: object = { mediaId: id, caption: "" }) => ({ type: "picture", attrs });
const doc = (...content: unknown[]) => ({ type: "doc", content });
const text = (...content: unknown[]) => richDocSchema.parse(doc(...content));

test("every article and page that came with the site is allowed, opens in the writing area and comes back unchanged", () => {
  assert.equal(seeds.length, 127);
  for (const { slug, body } of seeds) {
    assert.deepEqual(richDocSchema.parse(body), body, `${slug}: stored as it is`);
    assert.deepEqual(throughEditor(body), body, `${slug}: back from the writing area`);
  }
});

/** One of everything a text may hold, in the form it is stored in. */
const everything = doc(
  h(2, words("Large")),
  h(3, words("Small "), words("and bold", { type: "bold" })),
  p(words("One line"), { type: "hardBreak" }, words("and the next, "), words("marked", link("https://example.com/a?b=c#d"), { type: "bold" }, { type: "italic" })),
  p(),
  h(2),
  list("bulletList", [p(words("a"))], [p(words("b")), p(words("more")), list("orderedList", [p(words("c")), list("bulletList", [p(words("d"))])])], [p()]),
  list("orderedList", [p(words("1"))]),
  quote(p(words("Said")), p(words("twice"))),
  picture({ mediaId: id, caption: "हमारी मेज़" }),
  picture(),
);

test("one of everything is allowed in both places, and stays the same", () => {
  assert.deepEqual(richDocSchema.parse(everything), everything);
  assert.deepEqual(throughEditor(everything), everything);
});

/** Documents the two must judge alike: each block and mark in each place, and the values of each attribute. */
function candidates(): [string, unknown][] {
  const blocks: [string, () => object][] = [
    ["heading 2", () => h(2, words("a"))],
    ["heading 3", () => h(3, words("a"))],
    ["paragraph", () => p(words("a"))],
    ["bullets", () => list("bulletList", [p(words("a"))])],
    ["numbers", () => list("orderedList", [p(words("a"))])],
    ["quote", () => quote(p(words("a")))],
    ["picture", () => picture()],
    ["list item", () => ({ type: "listItem", content: [p(words("a"))] })],
    ["text", () => words("a")],
    ["break", () => ({ type: "hardBreak" })],
    ["document", () => doc(p(words("a")))],
    ...["codeBlock", "horizontalRule", "taskList", "table", "image", "iframe", "script"].map((type): [string, () => object] => [type, () => ({ type })]),
  ];
  const inside: [string, (block: object) => object][] = [
    ["the document", (block) => block],
    ["a heading", (block) => h(2, block)],
    ["a paragraph", (block) => p(block)],
    ["a quote", (block) => quote(block)],
    ["a quote, after a paragraph", (block) => quote(p(), block)],
    ["bullets", (block) => ({ type: "bulletList", content: [block] })],
    ["numbers", (block) => ({ type: "orderedList", content: [block] })],
    ["a point", (block) => list("bulletList", [block])],
    ["a point, after its paragraph", (block) => list("bulletList", [p(), block])],
    ["a point, after its paragraph and another", (block) => list("orderedList", [p(), p(), block])],
  ];
  const marked = (...marks: unknown[]) => doc(p({ type: "text", text: "a", marks }));
  const bold = { type: "bold" };
  return [
    ...blocks.flatMap(([name, block]) => inside.map(([place, put]): [string, unknown] => [`${name} in ${place}`, doc(put(block()))])),
    ...[undefined, null, 0, 1, 2, 3, 4, "2", 2.5].map((level): [string, unknown] => [`heading of level ${JSON.stringify(level)}`, doc(h(level, words("a")))]),
    ["heading without attributes", doc({ type: "heading", content: [words("a")] })],
    ["empty text", doc(p({ type: "text", text: "" }))],
    ["empty list", doc({ type: "bulletList", content: [] })],
    ["list without content", doc({ type: "orderedList" })],
    ["empty point", doc({ type: "bulletList", content: [{ type: "listItem" }] })],
    ["empty quote", doc({ type: "blockquote" })],
    ["numbers from 3", doc({ ...list("orderedList", [p()]), attrs: { start: 3 } })],
    ["paragraph with a style", doc({ ...p(words("a")), attrs: { textAlign: "center" } })],
    ["picture with content", doc({ ...picture(), content: [p()] })],
    ["picture with an address", doc(picture({ mediaId: id, caption: "", src: "https://example.com/a.jpg" }))],
    ["picture without an id", doc(picture({ caption: "" }))],
    ["picture of a made-up id", doc(picture({ mediaId: "../../etc", caption: "" }))],
    ["picture with a long caption", doc(picture({ mediaId: id, caption: "a".repeat(richDocLimits.caption) }))],
    ["picture with a longer caption", doc(picture({ mediaId: id, caption: "a".repeat(richDocLimits.caption + 1) }))],
    ["picture with a number for a caption", doc(picture({ mediaId: id, caption: 7 }))],
    ["bold", marked(bold)],
    ["italic", marked({ type: "italic" })],
    ["bold twice", marked(bold, bold)],
    ["bold with an attribute", marked({ ...bold, attrs: { class: "x" } })],
    ["bold break", doc(p(words("a", bold), { type: "hardBreak", marks: [bold] }, words("b", bold)))],
    ["bold paragraph", doc({ ...p(words("a")), marks: [bold] })],
    ["two links on the same words", marked(link("/a"), link("/b"))],
    ...["underline", "strike", "code", "textStyle", "highlight"].map((type): [string, unknown] => [type, marked({ type })]),
    ["link without an address", marked({ type: "link" })],
    ["link in a new window", marked({ type: "link", attrs: { href: "/shop", target: "_blank" } })],
    ...[...safeLinks, ...dangerousLinks, 7, null].map((href): [string, unknown] => [`link to ${JSON.stringify(href)}`, marked(link(href))]),
  ];
}

const safeLinks = [
  "https://example.com",
  "http://example.com/a/b?c=d&e=f#g",
  "HTTPS://Example.com",
  "https://hi.wikipedia.org/wiki/राल",
  "mailto:hello@example.com",
  "mailto:hello@example.com?subject=A%20table",
  "tel:+919999999999",
  "tel:0261-123456",
  "/",
  "/shop/river-channel?colour=teal#sizes",
];
const dangerousLinks = [
  "",
  " ",
  "shop",
  "www.example.com",
  "#part",
  "?a=b",
  "javascript:alert(1)",
  "JavaScript:alert(1)",
  " javascript:alert(1)",
  "java\nscript:alert(1)",
  "java\tscript:alert(1)",
  "\u0001javascript:alert(1)",
  "data:text/html,<script>alert(1)</script>",
  "vbscript:msgbox(1)",
  "file:///etc/passwd",
  "blob:https://example.com/1",
  "ftp://example.com",
  "//evil.example",
  "///evil.example",
  "/\\evil.example",
  "\\\\evil.example",
  "/\t/evil.example",
  "/\n/evil.example",
  "https:\\\\evil.example",
  "https:evil.example",
  "https:/evil.example",
  "https://",
  "https:///evil.example",
  "https://?a",
  "https://rivya.example@evil.example",
  "https://rivya.example:443@evil.example/",
  "https://exa mple.com",
  "https://example.com/a b",
  "https://example.com/\u202Egpj.exe",
  "https://example.com/\u0000",
  "https://example.com/\uD800",
  "mailto:",
  "mailto:someone",
  "tel:",
  "tel:javascript",
  `/${"a".repeat(richDocLimits.link)}`,
];

test("the writing area and the server allow exactly the same", () => {
  let allowed = 0;
  for (const [name, candidate] of candidates()) {
    const server = richDocSchema.safeParse(candidate);
    let editor: unknown;
    try {
      editor = throughEditor(candidate);
      // What it only dropped quietly was not allowed either.
      if (JSON.stringify(sorted(editor)) !== JSON.stringify(sorted(candidate))) editor = undefined;
    } catch {
      editor = undefined;
    }
    assert.equal(server.success, editor !== undefined, name);
    if (server.success) {
      allowed += 1;
      assert.deepEqual(server.data, editor, name);
    }
  }
  assert.ok(allowed > 30, `${allowed} allowed`);
});

/** The same value with the keys of every object in one order, for comparing as text. */
const sorted = (value: unknown): unknown =>
  Array.isArray(value) ? value.map(sorted) : value && typeof value === "object" ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)).map(([key, inner]) => [key, sorted(inner)])) : value;

test("the schema names the same blocks and marks as the writing area", () => {
  const inText = new Set<string>();
  const walk = (node: { type: string; content?: unknown[]; marks?: { type: string }[] }) => {
    inText.add(node.type);
    node.marks?.forEach((mark) => inText.add(mark.type));
    node.content?.forEach((child) => walk(child as typeof node));
  };
  walk(everything as never);
  assert.deepEqual([...Object.keys(schema.nodes), ...Object.keys(schema.marks)].sort(), [...inText].sort());
});

test("only safe addresses may be linked", () => {
  for (const address of safeLinks) assert.equal(isSafeLink(address), true, address);
  for (const address of dangerousLinks) assert.equal(isSafeLink(address), false, JSON.stringify(address));
  const refused = richDocSchema.safeParse(doc(p(words("a", link("javascript:alert(1)")))));
  assert.match(refused.error!.issues[0].message, /^A link leads to an address the website does not allow/);
});

test("a typed address becomes the link the person means", () => {
  const own = ["https://rivya.example"];
  const cases: [string, string | null][] = [
    ["  https://example.com/a ", "https://example.com/a"],
    ["www.example.com", "https://www.example.com"],
    ["instagram.com/rivya", "https://instagram.com/rivya"],
    ["example.com:8080/a", "https://example.com:8080/a"],
    ["name@example.com", "mailto:name@example.com"],
    ["+91 99999 99999", "tel:+919999999999"],
    ["(0261) 123-4567", "tel:02611234567"],
    ["/shop", "/shop"],
    ["/hi/shop?category=tables", "/shop?category=tables"],
    ["/en", "/"],
    ["https://rivya.example", "/"],
    ["https://rivya.example/gu/journal/a#b", "/journal/a#b"],
    ["https://rivya.example.evil.example/en/shop", "https://rivya.example.evil.example/en/shop"],
    ["https://rivya.example//evil.example", null],
    ["shop", null],
    ["our shop", null],
    ["javascript:alert(1)", null],
    ["//evil.example", null],
    ["rivya.example/en/shop", "/shop"],
    ["/studious", "/studious"],
    ["", null],
  ];
  for (const [typed, link] of cases) {
    assert.equal(linkFrom(typed, own), link, JSON.stringify(typed));
    if (link) assert.ok(isSafeLink(link), link);
  }
});

test("an address inside Studio is no link for visitors, and a saved text that has one can still be read", () => {
  const own = ["https://rivya.example"];
  for (const typed of ["/studio", " /studio/pages/journal/1/preview", "/studio?a=b", "/en/studio/media", "https://rivya.example/studio/pages", "https://rivya.example/shop/../studio"]) {
    assert.equal(linkFrom(typed, own), null, typed);
    assert.equal(leadsToStudio(typed, own), true, typed);
  }
  for (const typed of ["/shop", "/studious", "/journal/studio", "https://example.com/studio", "studio", "", "mailto:studio@example.com"]) assert.equal(leadsToStudio(typed, own), false, typed);
  const saved = text(p(words("a", link("/studio/orders"))), list("bulletList", [p(words("b", link("/shop")))]));
  assert.deepEqual(linksOf(saved), ["/studio/orders", "/shop"]);
});

test("a text spoilt by hand is read as far as it is whole, and stops nothing", () => {
  const good = p(words("Still here"));
  const damaged: [string, unknown, unknown[]][] = [
    ["no text at all", undefined, []],
    ["null", null, []],
    ["a word", "text", []],
    ["a text without parts", { type: "doc" }, []],
    ["parts that are none", { type: "doc", content: { type: "paragraph" } }, []],
    ["a part that is nothing", doc(good, null, 3, { type: "iframe" }), [good]],
    ["a picture without an id", doc({ type: "picture" }, good, picture({ mediaId: "1" })), [good]],
    ["a caption that is a number", doc(picture({ mediaId: id, caption: 5 })), [picture()]],
    ["a heading without its level", doc({ type: "heading", content: [words("A")] }), [h(2, words("A"))]],
    ["a link without its address", doc(p(words("a", { type: "link" }, { type: "bold" }))), [p(words("a", { type: "bold" }))]],
    ["words that are a number", doc(p(words("a"), { type: "text", text: 1 }, words("b"))), [p(words("ab"))]],
    ["a point without words", doc({ type: "bulletList", content: [{ type: "listItem" }, { type: "listItem", content: [good] }] }), [list("bulletList", [good])]],
    ["a list of nothing", doc({ type: "orderedList" }, { type: "blockquote", content: [] }, good), [good]],
  ];
  for (const [name, stored, content] of damaged) {
    const read = storedDoc(stored);
    assert.deepEqual(read, doc(...content), name);
    // All that the pages and the editor do with it goes through, and the writing area can open what is left.
    assert.equal(typeof isEmptyDoc(read), "boolean", name);
    html(read);
    if (content.length > 0) throughEditor(read);
  }
});

test("a stored text that today's rules would refuse is read as it is", () => {
  const long = doc(...Array.from({ length: richDocLimits.blocks + 5 }, () => p(words("a"))), p(words("b", link("javascript:alert(1)"))), list("bulletList", [p(words("1")), list("bulletList", [p(words("2")), list("bulletList", [p(words("3")), list("bulletList", [p(words("4"))])])])]));
  assert.equal(richDocSchema.safeParse(long).success, false);
  assert.ok(sameDoc(storedDoc(long), long as RichDoc));
  assert.equal(html(storedDoc(long)).includes("javascript"), false, "a page still draws no such link");
  for (const { body } of seeds) assert.deepEqual(storedDoc(body), body);
});

test("links and looks cannot make a text larger than it may be", () => {
  const linked = (count: number) => doc(p(...Array.from({ length: count }, (_, index) => words("a", link(`https://example.com/${index}-${"x".repeat(1900)}`)))));
  assert.ok(richDocSchema.safeParse(linked(200)).success);
  assert.match(richDocSchema.safeParse(linked(2100)).error!.issues[0].message, /^This text is too large to be saved, because it has so many links/);
  assert.match(docProblem(doc(p(...Array.from({ length: 20_000 }, (_, index) => words("a", { type: index % 2 ? "bold" : "italic" })))) as RichDoc) ?? "", /^This text is too large/);
});

test("the cover of an article is shown once when its text begins with it", () => {
  const shown = text(picture({ mediaId: id, caption: "Written here" }), p(words("a"))).content;
  const cover = pictures[id];
  assert.equal(openingCover(shown, cover, pictures), shown[0]);
  assert.equal(openingCover([...shown].reverse(), cover, pictures), undefined, "further on it may be shown again");
  assert.equal(openingCover(shown, { ...cover, src: "/media/another.webp" }, pictures), undefined);
  assert.equal(openingCover(shown, undefined, pictures), undefined);
  assert.equal(openingCover(shown, cover, {}), undefined);
  assert.equal(openingCover([], cover, pictures), undefined);
});

test("a text has an end: blocks, characters, captions and lists within lists", () => {
  const many = (count: number) => doc(...Array.from({ length: count }, () => p(words("a"))));
  assert.ok(richDocSchema.safeParse(many(richDocLimits.blocks)).success);
  assert.match(richDocSchema.safeParse(many(richDocLimits.blocks + 1)).error!.issues[0].message, /^This text has 301 parts/);
  // Points count as well, however they are divided over lists.
  const points = doc(...Array.from({ length: 10 }, () => list("bulletList", ...Array.from({ length: 31 }, () => [p(words("a"))]))));
  assert.match(richDocSchema.safeParse(points).error!.issues[0].message, /^This text has 310 parts/);

  const long = (length: number) => doc(p(words("a".repeat(length))));
  assert.ok(richDocSchema.safeParse(long(richDocLimits.characters)).success);
  assert.equal(richDocSchema.safeParse(long(richDocLimits.characters + 1)).error!.issues[0].message, "This text has 60,001 characters. It may have up to 60,000.");
  // Breaks and captions are characters too.
  assert.equal(sizeOf(text(p(words("ab"), { type: "hardBreak" }), picture({ mediaId: id, caption: "abc" }))).characters, 6);

  const nested = (levels: number): object => list("bulletList", [p(words("a")), ...(levels > 1 ? [nested(levels - 1)] : [])]);
  assert.ok(richDocSchema.safeParse(doc(nested(richDocLimits.listLevels))).success);
  assert.equal(richDocSchema.safeParse(doc(nested(richDocLimits.listLevels + 1))).success, false);
  assert.equal(richDocSchema.safeParse(doc(nested(5000))).success, false, "a very deep text is refused, and does not break the server");
});

test("whatever is refused is refused in plain English", () => {
  for (const wrong of [null, undefined, "text", 7, [], {}, { type: "doc" }, { type: "paragraph" }, doc(7), doc({ type: "script" }), doc({ type: "text", text: "a" }), { ...doc(), extra: 1 }, doc(h(4))]) {
    const result = richDocSchema.safeParse(wrong);
    assert.equal(result.success, false, JSON.stringify(wrong));
    for (const issue of result.error!.issues) assert.match(issue.message, /^A part of this text is something the website cannot show/, JSON.stringify(wrong));
  }
});

test("a text is stored in one form, however it arrives", () => {
  // Marks in any order, pieces that could be one, empty lists, no caption: one way of writing it down.
  const loose = { content: [{ content: [words("a", { type: "italic" }, link("/shop")), words("b", link("/shop"), { type: "italic" })], type: "paragraph" }, { type: "paragraph", content: [] }, { attrs: { mediaId: id }, type: "picture" }], type: "doc" };
  const stored = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "ab", marks: [link("/shop"), { type: "italic" }] }] }, { type: "paragraph" }, { type: "picture", attrs: { mediaId: id, caption: "" } }] };
  assert.equal(JSON.stringify(richDocSchema.parse(loose)), JSON.stringify(stored));
  assert.equal(JSON.stringify(richDocSchema.parse(stored)), JSON.stringify(stored));
  // What the database cannot keep is left out, also when nothing else was there.
  assert.deepEqual(text(p(words("a\0b\uD800"), words("\0", { type: "bold" }))), doc(p(words("ab"))));
});

test("two texts are compared by what they say", () => {
  const one = text(p(words("a", link("/shop"))), picture({ mediaId: id }));
  const fromDatabase = JSON.parse(JSON.stringify(sorted(one)));
  assert.notEqual(JSON.stringify(one), JSON.stringify(fromDatabase));
  assert.ok(sameDoc(one, fromDatabase));
  assert.ok(sameDoc({ type: "doc", content: [{ type: "picture", attrs: { mediaId: id } }] }, text(picture())));
  assert.equal(sameDoc(one, text(p(words("a", link("/shop/"))), picture())), false);
  assert.equal(sameDoc(emptyDoc, text(p())), false);
});

test("the words, the pictures and the emptiness of a text", () => {
  const sample = text(h(2, words("Title")), p(words("One"), { type: "hardBreak" }, words("two", { type: "bold" })), p(), list("bulletList", [p(words("a")), list("orderedList", [p(words("b"))])]), quote(p(words("c"))), picture(), picture({ mediaId: id, caption: "Not text" }));
  assert.equal(plainText(sample), "Title\n\nOne\ntwo\n\na\n\nb\n\nc");
  assert.deepEqual(mediaIdsOf(sample), [id]);
  assert.equal(docProblem(sample), null);
  assert.ok(isEmptyDoc(emptyDoc) && isEmptyDoc(text(p(), h(2), p(words(" ")))));
  assert.equal(isEmptyDoc(text(picture())), false, "a picture alone is something");
  for (const { slug, body } of seeds) assert.ok(plainText(body).length > 100, slug);
});

test("a page is read in one language: its own, or the whole of the English one", () => {
  const body = { en: text(p(words("English"))), hi: text(p(words("हिन्दी"))), gu: text(p(words(" "))) };
  assert.deepEqual(bodyFor(body, "hi"), { doc: body.hi, lang: "hi" });
  assert.deepEqual(bodyFor(body, "gu"), { doc: body.en, lang: "en" });
  assert.deepEqual(bodyFor({ en: body.en }, "hi"), { doc: body.en, lang: "en" });
});

test("the editor is loaded by Studio's writing area alone, never by the public site", () => {
  const files = readdirSync("src", { recursive: true, encoding: "utf8" }).filter((file) => /\.tsx?$/.test(file));
  const importing = (from: RegExp) => files.filter((file) => from.test(readFileSync(`src/${file}`, "utf8")));
  const own = "components/studio/writing/";
  assert.deepEqual(importing(/from "@tiptap\//).filter((file) => !file.startsWith(own)), []);
  // Only `WritingArea` may be imported from elsewhere, and it loads the rest when it is drawn.
  assert.deepEqual(importing(/from "@\/components\/studio\/writing\/(?!writing-area")/).filter((file) => !file.startsWith(own)), []);
  assert.deepEqual(importing(/studio\/writing/).filter((file) => !file.startsWith("components/studio/") && !file.startsWith("app/studio/") && file !== "features/content/rich-doc.ts"), []);
  assert.equal(/from "@tiptap|from "\.\/(area|toolbar|schema|paste|use-reports|link-dialog)"/.test(readFileSync(`src/${own}writing-area.tsx`, "utf8")), false);
});

/* -------------------------------------------------------------------------- */
/* Pasting                                                                     */
/* -------------------------------------------------------------------------- */

/** The editor's own objects have no prototype, which a strict comparison minds. */
const plain = (value: unknown) => JSON.parse(JSON.stringify(value));
const pasted = (...content: object[]) => {
  const slice = tidyPasted(Slice.maxOpen(Node.fromJSON(schema, doc(...content)).content));
  return { content: plain(slice.content.toJSON()), ends: [slice.openStart, slice.openEnd] };
};

test("pasted text loses empty lines, hard spaces and the bold of a heading", () => {
  const br = { type: "hardBreak" };
  const result = pasted(p(), h(2, words("A\u00a0 title", { type: "bold" })), p(words("\u00a0")), p(words("one"), br, words("two"), br, br, br, words("three\0")), p(br), quote(p(), p(words("said"))), p());
  assert.deepEqual(result.content, [h(2, words("A title")), p(words("one"), br, words("two")), p(words("three")), quote(p(words("said")))]);
  assert.deepEqual(result.ends, [1, 2]);
  // A point that holds only a smaller list keeps the line in front of it.
  const inner = list("bulletList", [p(), list("bulletList", [p(words("a"))])]);
  assert.deepEqual(pasted(inner).content, [inner]);
  // A few words out of the middle of a line stay open at both ends.
  const few = tidyPasted(new Slice(Node.fromJSON(schema, doc(p(words("a\u00a0b")), p(words("c")))).content, 1, 0));
  assert.deepEqual([few.content.toJSON(), few.openStart, few.openEnd], [[p(words("a b")), p(words("c"))], 1, 0]);
});

test("a list that gets too deep is made as deep as it may be, and every point stays", () => {
  const nested = (levels: number): object => list(levels % 2 ? "bulletList" : "orderedList", [p(words(`level ${levels}`)), ...(levels > 1 ? [nested(levels - 1)] : []), p(words(`end ${levels}`))]);
  const before = Node.fromJSON(schema, doc(p(words("x")), nested(6), p(words("y")), nested(4)));
  const change = levelLists(EditorState.create({ doc: before }));
  assert.ok(change);
  change.doc.check();
  const after = richDocSchema.parse(change.doc.toJSON());
  const wordsOf = (node: Node) => node.textBetween(0, node.content.size, " ").split(" ");
  assert.deepEqual(wordsOf(change.doc), wordsOf(before), "the same words in the same order");
  assert.ok(sameDoc(after, change.doc.toJSON() as RichDoc));
  assert.equal(levelLists(EditorState.create({ doc: change.doc })), null, "and it is left alone from then on");
});

test("a person is told what pasting left out", () => {
  assert.equal(leftBehind(""), null);
  assert.equal(leftBehind("<p>a <b>b</b></p>"), null);
  assert.equal(leftBehind('<p data-pm-slice="1 1 []" style="color: red">a</p>'), null);
  assert.equal(leftBehind('<p style="color:red">a</p>'), "Pasted. Colours and fonts were left out: the website uses its own.");
  assert.equal(leftBehind("<table><tr><td><img src=x></td></tr></table>"), "Pasted. A table became ordinary lines. Pictures were left out: add them with the Picture button.");
});

/* -------------------------------------------------------------------------- */
/* On the website                                                              */
/* -------------------------------------------------------------------------- */

const t = getDictionary("en");
const row = { id, url: "/media/a.webp", storageKey: null, variants: null, width: 1200, height: 1500, focalX: 50, focalY: 50, alt: { en: "A tray", hi: "एक ट्रे" }, caption: { en: "From the library" }, visualization: true };
const pictures = { [id]: docPicture(row) as DocPicture };
const html = (body: RichDoc, props: object = {}) => renderToStaticMarkup(createElement(RichText, { doc: body, locale: "en", pictures, ...props }));
/** What a reader reads, in order, without the elements. */
const readable = (markup: string) => markup.replace(/<[^>]+>/g, "\n").replace(/&#x27;/g, "'").replace(/&amp;/g, "&").split("\n").map((line) => line.trim()).filter(Boolean);

test("every part of a text is drawn on the page", () => {
  const markup = html(richDocSchema.parse(everything));
  for (const piece of ["<h2", "<h3", "<strong", "<em>", "<br/>", "<ul", "<ol", "<blockquote", "<figure", 'href="https://example.com/a?b=c#d"']) assert.ok(markup.includes(piece), piece);
  assert.equal(markup.match(/<h2/g)!.length, 1, "a heading without words is left out");
  for (const word of ["Large", "and bold", "One line", "marked", "a", "more", "d", "Said", "twice"]) assert.ok(readable(markup).includes(word), word);
  // No element a point of a list or a paragraph may not hold.
  assert.equal(/<p[^>]*>(?:(?!<\/p>).)*<(?:p|ul|ol|figure|h[23]|blockquote)/.test(markup), false);
});

test("a picture shows the caption written there, else the library's, and always says what it is", () => {
  const caption = (attrs: object, props: object = {}) => readable(html(text(picture({ mediaId: id, ...attrs })), props)).join(" ");
  assert.equal(caption({ caption: "Two weeks later" }), "Two weeks later. Design visualization");
  assert.equal(caption({ caption: "Ready!" }), "Ready! Design visualization");
  assert.equal(caption({}), "From the library. Design visualization");
  assert.equal(caption({}, { pictures: { [id]: { ...pictures[id], caption: null } } }), "Design visualization");
  assert.equal(caption({}, { pictures: { [id]: { ...pictures[id], visualization: false } } }), "From the library");
  assert.match(html(text(picture()), { locale: "hi" }), /alt="एक ट्रे"/);
  // Gone from the library: left out, with nothing in its place.
  assert.equal(html(text(picture()), { pictures: {} }), "");
  assert.deepEqual(readable(html(text(p(words("before")), picture(), p(words("after"))), { pictures: {} })), ["before", "after"]);
});

test("links keep the reader's language, and only safe ones are links", () => {
  const to = (href: string, props: object = {}) => /href="([^"]*)"/.exec(html({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "a", marks: [{ type: "link", attrs: { href } }] }] }] }, props))?.[1];
  assert.equal(to("/shop?category=tables", { locale: "gu" }), "/gu/shop?category=tables");
  assert.equal(to("/", { locale: "hi" }), "/hi");
  assert.equal(to("/en/shop", { locale: "hi" }), "/hi/shop");
  assert.equal(to("/media/a.webp", { locale: "hi" }), "/media/a.webp");
  assert.equal(to("/uploads/x/640.webp", { locale: "hi" }), "/uploads/x/640.webp");
  assert.equal(to("https://example.com/"), "https://example.com/");
  for (const address of dangerousLinks) assert.equal(to(address), undefined, address);
});

test("a text in another language than the page says so", () => {
  assert.match(html(text(p(words("a"))), { locale: "hi", lang: "en" }), /^<div lang="en"/);
  assert.match(html(text(p(words("a"))), { locale: "hi", lang: "hi" }), /^<div class/);
});

const many = Array.from({ length: 30 }, (_, index) => [h(2, words(`Part ${index + 1}`)), p(words(`About ${index + 1}`))]).flat();
const shapes: Record<string, object[]> = {
  "nothing at all": [],
  "one paragraph": [p(words("Only this"))],
  "no headings": [p(words("First")), p(words("Second")), list("bulletList", [p(words("Third"))])],
  "small headings only": [p(words("First")), h(3, words("Small one")), p(words("a")), h(3, words("Small two")), list("orderedList", [p(words("b"))])],
  "a list first": [list("bulletList", [p(words("One"))], [p(words("Two"))]), h(2, words("Then")), p(words("c"))],
  "a picture first": [picture({ mediaId: id, caption: "Seen first" }), p(words("Then words")), h(2, words("And a part")), p(words("d"))],
  "a heading first": [h(2, words("Straight in")), quote(p(words("said"))), h(3, words("Inside")), p(words("e"))],
  "one part": [p(words("Lead")), h(2, words("The only part")), p(words("f"))],
  "small headings before a large one": [p(words("Lead")), h(3, words("Early")), p(words("g")), h(2, words("Late")), p(words("h")), h(3, words("Within")), p(words("i"))],
  "a part that begins with many paragraphs": [h(2, words("Long")), p(words("j")), p(words("k")), picture({ mediaId: id, caption: "Between" }), p(words("l")), h(3, words("Point")), p(words("m"))],
  "headings with nothing under them": [h(2, words("Alone")), h(2, words("Also alone")), h(3, words("And small"))],
  "empty headings and lines": [p(), h(2), p(words("n")), h(2), h(2, words("Real")), p(), p(words("o"))],
  "thirty parts": many,
};

test("whatever the owner writes, an information page shows all of it, once and in order", () => {
  for (const slug of Object.keys(infoPages) as InfoSlug[]) {
    for (const [name, content] of Object.entries(shapes)) {
      const body = text(...content);
      const markup = renderToStaticMarkup(createElement(InfoView, { slug, page: { title: { en: "The title" }, body, pictures }, locale: "en", t, href: (path: string) => `/en${path}`, notice: null }));
      const shown = readable(markup);
      const wanted = body.content.flatMap((node) => (node.type === "picture" ? [`${node.attrs.caption}.`] : plainText({ type: "doc", content: [node] }).split("\n\n").filter(Boolean)));
      // In the page's own order: what it adds (numbers, its own pictures) may stand between.
      let from = 0;
      for (const piece of wanted) {
        const at = shown.indexOf(piece, from);
        assert.ok(at >= from, `${slug}, ${name}: "${piece}" is missing or out of order`);
        from = at + 1;
      }
      assert.equal(new Set(wanted).size === wanted.length && shown.filter((line) => wanted.includes(line)).length, wanted.length, `${slug}, ${name}: once`);
      // One title, then its parts: never a third level straight under the first.
      const levels = [...markup.matchAll(/<h([1-6])/g)].map((match) => Number(match[1]));
      assert.equal(levels[0], 1, `${slug}, ${name}`);
      levels.forEach((level, index) => assert.ok(index === 0 || (level > 1 && level <= levels[index - 1] + 1), `${slug}, ${name}: heading ${index + 1} is of level ${level}`));
      assert.equal(/<(h[1-6]|p|li|ul|ol|blockquote)\b[^>]*>(<span[^>]*>)*(<\/span>)*<\/\1>/.test(markup), false, `${slug}, ${name}: nothing empty`);
    }
  }
});

test("the pages that came with the site keep their shape", () => {
  const view = (slug: InfoSlug) => {
    const page = pagesFromSeed(read("pages")).find((candidate) => candidate.slug === slug)!;
    return renderToStaticMarkup(createElement(InfoView, { slug, page, locale: "en", t, href: (path: string) => `/en${path}` }));
  };
  assert.equal(view("about").match(/<section/g)!.length, 3);
  assert.equal(view("process").match(/<li[ >]/g)!.length, 4);
  assert.deepEqual([view("materials-care").match(/<h2/g)!.length, view("materials-care").match(/<h3/g)!.length], [2, 6]);
  for (const [slug, { images }] of Object.entries(infoPages)) assert.equal(view(slug as InfoSlug).match(/<img/g)!.length, images.length, slug);
});
