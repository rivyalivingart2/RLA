import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { listCaption } from "@/components/site/picture";
import { ProductCard } from "@/components/site/product-card";
import { ConflictNotice } from "@/components/studio/editor/attention";
import { checkForm, detailsOf, formOf, sameForm, type EditedItem } from "@/components/studio/media/item/item-doc";
import { dropUpload, leftBehind, letGo, noteUpload } from "@/components/studio/media/left-behind";
import { StorageLine } from "@/components/studio/media/storage-line";
import { isLosable, isOpen, type UploadPhase, type UploadRow } from "@/components/studio/media/upload-queue";
import { shows } from "@/components/studio/media/words";
import { saveMediaSchema } from "@/features/media/rules";
import type { ProductSummary } from "@/features/products/summary";
import { getDictionary } from "@/i18n/dictionaries";

const MB = 1024 * 1024;

/* -------------------------------------------------------------------------- */
/* The page of one item.                                                       */
/* -------------------------------------------------------------------------- */

const item: EditedItem = { id: "3f0e9a52-6c1d-4f0b-9a55-0a2c6f1d7e11", kind: "image", src: "/a.webp", alt: { en: "A tray", hi: "ट्रे" }, caption: null, visualization: true, width: 800, height: 600, focalX: 50, focalY: 40 };

test("a save tells what the page was opened with, and the server can read it", () => {
  const before = formOf(item);
  const form = { ...before, alt: { ...before.alt, en: "A green tray " } };
  assert.ok(!sameForm(form, before) && sameForm({ ...before, alt: { en: "A tray ", hi: "ट्रे", gu: "" } }, before), "a space at the end is no change");

  const sent = detailsOf(item.id, form, before);
  assert.deepEqual(sent.seen, { alt: item.alt, caption: null, focalX: 50, focalY: 40, visualization: true });
  assert.ok(!("visualization" in sent), "sent only when it was changed: staff may not send it");
  assert.equal(detailsOf(item.id, { ...form, visualization: false }, before).visualization, false);
  assert.ok(saveMediaSchema.safeParse(sent).success);
  assert.ok(saveMediaSchema.safeParse({ ...sent, overwrite: true }).success);

  // What is saved is kept as the server writes it, so that the next save speaks of the same text.
  const checked = checkForm(sent, form);
  assert.ok(checked.ok);
  assert.deepEqual([checked.kept.alt, checked.kept.caption, checked.kept.point], [{ en: "A green tray", hi: "ट्रे" }, { en: "" }, { x: 50, y: 40 }]);

  const wrong = checkForm(detailsOf(item.id, { ...form, alt: { en: "" }, caption: { en: "", hi: "ट्रे" } }, before), form);
  assert.ok(!wrong.ok && wrong.problems.alt && wrong.problems.caption);
});

test("the warning that two people edited the same thing offers to save over theirs only when a save was refused", () => {
  const nothing = () => {};
  const notice = (during: "save" | "publish") =>
    renderToStaticMarkup(createElement(ConflictNotice, { what: "product", conflict: { by: "Meera", at: "2027-01-01T05:25:00Z", version: 3, during }, dirty: true, busy: false, href: "/", onOpenTheirs: nothing, onSaveMine: nothing })).replaceAll("\u00a0", " ");
  assert.match(notice("save"), /Meera saved this product on 1 Jan 2027, 10:55 am, after you opened it\..*Your changes are not saved\..*Open their version.*Save mine anyway/);
  assert.match(notice("publish"), /Nothing was published\. Open their version to see what changed/);
  assert.ok(!notice("publish").includes("Save mine anyway"));
});

/* -------------------------------------------------------------------------- */
/* Files on their way.                                                         */
/* -------------------------------------------------------------------------- */

test("a file that is being added at this moment is not lost with its page", () => {
  const phases: UploadPhase[] = ["checking", "waiting", "sending", "sent", "adding", "added", "stopped", "refused"];
  const those = (test: (row: UploadRow) => boolean) => phases.filter((phase) => test({ phase } as UploadRow));
  assert.deepEqual(those(isOpen), ["checking", "waiting", "sending", "sent", "adding", "stopped"]);
  assert.deepEqual(those(isLosable), ["checking", "waiting", "sending", "sent", "stopped"]);
});

test("uploads that were left behind are taken back by the person who sent them, and by nobody else", async (t) => {
  // Stands in for what the browser keeps, and for its locks: each of those is an open page.
  const open = new Set<string>();
  const shelf = new Map<string, string>();
  const localStorage = { getItem: (key: string) => shelf.get(key) ?? null, setItem: (key: string, value: string) => shelf.set(key, value), removeItem: (key: string) => shelf.delete(key) };
  const locks = { request: async (name: string) => void open.add(name), query: async () => ({ held: [...open].map((name) => ({ name })), pending: [] }) };
  const before = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  Object.defineProperty(globalThis, "window", { configurable: true, value: { localStorage } });
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: { locks } });
  t.after(() => {
    Reflect.deleteProperty(globalThis, "window");
    if (before) Object.defineProperty(globalThis, "navigator", before);
  });

  noteUpload("a1", "asha");
  noteUpload("a2", "asha");
  noteUpload("b1", "bina");
  assert.deepEqual(await leftBehind("asha"), [], "the page that sends them is still open");

  letGo("a1");
  assert.deepEqual(await leftBehind("asha"), ["a1"], "the open page knows nothing of it any more");
  assert.deepEqual(await leftBehind("bina"), []);

  open.clear();
  assert.deepEqual([await leftBehind("asha"), await leftBehind("bina")], [["a1", "a2"], ["b1"]], "the page was closed");
  dropUpload("a1");
  assert.deepEqual(await leftBehind("asha"), ["a2"]);
  dropUpload("a2");
  dropUpload("b1");
  assert.equal(shelf.size, 0);
});

/* -------------------------------------------------------------------------- */
/* Words.                                                                      */
/* -------------------------------------------------------------------------- */

test("the library says how much room it has, and what is kept for customers", () => {
  const line = (used: number) => renderToStaticMarkup(createElement(StorageLine, { storage: { usedBytes: used * MB, capBytes: 250 * MB, customerCapBytes: 300 * MB, owner: true }, onShowUnused: () => {} }));
  assert.match(line(120), /120 of 250 MB used.*Another 50 MB is kept for customers/);
  assert.match(line(240), /Nearly full: .*240 of 250 MB/);
  assert.match(line(250), /There is no room left: .*Another 50 MB is kept for customers/);
  assert.match(line(299.5), /250 of 250 MB used.*Customers cannot send photos with their orders either/);
  assert.deepEqual([shows("image", true), shows("image", false), shows("video", false)], ["Design visualization", "Photo of a real finished piece", "Film of a real finished piece"]);
});

test("one line under a list of pieces says what their pictures are, and only photographs of real pieces carry a mark", () => {
  const { shop } = getDictionary("en");
  const piece = (visualization?: boolean) => ({ id: "DP001", slug: "tray", name: "Tray", subtitle: "Tray", ...(visualization === undefined ? {} : { image: { src: "/media/a.webp", alt: "A tray", width: 8, height: 10, role: "gallery", visualization } }) }) as unknown as ProductSummary;
  const caption = (...kinds: (boolean | undefined)[]) => {
    const pieces = kinds.map(piece);
    const { note, markOf } = listCaption(pieces, shop);
    return [note, pieces.map(markOf)];
  };
  const mark = shop.finishedPiece;
  assert.deepEqual(caption(true, true, undefined), [shop.picturesNote, [undefined, undefined, undefined]]);
  assert.deepEqual(caption(true, false, undefined), [shop.picturesNoteMixed, [undefined, mark, undefined]]);
  assert.deepEqual(caption(false, false), [undefined, [undefined, undefined]], "nothing to say of photographs alone");
  assert.deepEqual(caption(), [undefined, []]);

  const card = (words?: string) => renderToStaticMarkup(createElement(ProductCard, { product: piece(false), href: "/", price: "Price on request", mark: words }));
  assert.ok(card(mark).includes(`>${mark}</span>`) && !card().includes("<span"));
});
