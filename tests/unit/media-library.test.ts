import assert from "node:assert/strict";
import { test } from "node:test";
import { filtersOf, isNarrowed, mediaFilters, readMediaView, searchAnswered, searchLimit, searchSent, wholeLibrary, whyNotShown, writeMediaView, type MediaView, type SearchBox } from "@/features/media/list-view";

const query = (text: string) => {
  const found: Record<string, string | string[]> = {};
  for (const [key, value] of new URLSearchParams(text)) found[key] = key in found ? [found[key], value].flat() : value;
  return found;
};

/* -------------------------------------------------------------------------- */
/* The view in the address.                                                    */
/* -------------------------------------------------------------------------- */

test("the library's view is written in the address and read back the same", () => {
  const view: MediaView = { q: "blue tray & wood", kind: "image", source: "upload", use: "unused", shows: "real", page: 3 };
  assert.equal(writeMediaView(view), "q=blue+tray+%26+wood&kind=image&source=upload&use=unused&shows=real&page=3");
  assert.deepEqual(readMediaView(query(writeMediaView(view))), view);
  assert.deepEqual(readMediaView({}), wholeLibrary);
  assert.equal(writeMediaView(wholeLibrary), "", "nothing chosen leaves the address bare");
  assert.equal(writeMediaView({ ...wholeLibrary, q: "  " }), "", "only spaces are no search");
  for (const { key, choices } of mediaFilters) {
    for (const [value] of choices) assert.equal(readMediaView({ [key]: value })[key], value);
  }
});

test("an old or mistyped address still opens the library", () => {
  assert.deepEqual(readMediaView(query("kind=sound&source=web&use=maybe&shows=all&page=-2&colour=blue")), wholeLibrary);
  for (const page of ["0", "1.5", "two", "1e99", ""]) assert.equal(readMediaView({ page }).page, 1, page);
  assert.equal(readMediaView(query("q=first&q=second")).q, "first");
  assert.equal(readMediaView({ q: "x".repeat(500) }).q.length, searchLimit);
  assert.equal(readMediaView({ q: "a\0b" }).q, "ab", "the database refuses this character");
});

test("the view is asked for as the library's own filters", () => {
  assert.deepEqual(filtersOf(wholeLibrary), { page: 1 });
  assert.deepEqual(filtersOf({ q: "tray", kind: "video", source: "site", use: "used", shows: "visualization", page: 2 }), { search: "tray", kind: "video", source: "site", use: "used", visualization: true, page: 2 });
  assert.equal(filtersOf({ ...wholeLibrary, shows: "real" }).visualization, false);
  assert.equal(isNarrowed({ ...wholeLibrary, page: 4 }), false, "another page shows no less");
  assert.equal(isNarrowed({ ...wholeLibrary, q: "tray" }), true);
  assert.equal(isNarrowed({ ...wholeLibrary, shows: "real" }), true);
});

test("an item that was just added says why it is not in the list", () => {
  const item = { kind: "image" as const, source: "upload" as const, visualization: true, useCount: 0, alt: { en: "A blue tray" }, caption: { en: "Poured in two layers" } };
  const why = (change: Partial<MediaView>) => whyNotShown(item, { ...wholeLibrary, ...change });
  assert.equal(why({}), undefined);
  for (const seen of [{ q: "TRAY layers" }, { kind: "image" }, { source: "upload" }, { use: "unused" }, { shows: "visualization" }] as const) assert.equal(why(seen), undefined, JSON.stringify(seen));
  for (const hidden of [{ q: "tray green" }, { kind: "video" }, { source: "site" }, { use: "used" }, { shows: "real" }] as const) assert.match(why(hidden) ?? "", /hidden by the filters/, JSON.stringify(hidden));
  assert.match(why({ page: 2 }) ?? "", /page 1/);
  assert.match(why({ page: 2, kind: "video" }) ?? "", /hidden by the filters/);
});

/* -------------------------------------------------------------------------- */
/* The search box.                                                             */
/* -------------------------------------------------------------------------- */

test("the search box keeps what is typed while answers arrive, and follows a change from outside", () => {
  let box: SearchBox = { typed: "riv", seen: "", asked: [] };
  box = searchSent(box, "riv");
  box = searchSent({ ...box, typed: "river" }, "river");
  box = searchAnswered({ ...box, typed: "river table" }, "riv");
  assert.equal(box.typed, "river table", "the answer to an earlier search takes nothing away");
  box = searchAnswered(box, "river");
  assert.deepEqual(box, { typed: "river table", seen: "river", asked: [] });

  // The Studio menu opens the whole library.
  assert.deepEqual(searchAnswered(box, ""), { typed: "", seen: "", asked: [] });

  // A filter pressed meanwhile asks for the same words again. That is no new search to wait for.
  box = { typed: "", seen: "", asked: [] };
  assert.equal(searchSent(box, ""), box);
  assert.equal(searchSent(box, "   "), box);
  box = searchSent({ ...box, typed: "tray" }, "tray");
  assert.deepEqual(searchSent(box, "tray").asked, ["tray"]);

  // Typed, emptied and typed again: an answer already given does not count as one still to come.
  box = searchAnswered(searchAnswered(searchAnswered(searchSent(searchSent(searchSent({ typed: "a", seen: "", asked: [] }, "a"), ""), "a"), "a"), ""), "a");
  assert.deepEqual(box.asked, []);
  assert.equal(searchAnswered(box, "").typed, "");
});
