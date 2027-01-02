import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { pictureTags } from "../../src/features/media/studio";

/*
 * What the website keeps of the database it keeps for a day (docs/HOSTING.md,
 * "Traffic"). That is safe only because every change in Studio clears its part
 * at once. Here the two are held side by side, as they stand in the code.
 */
const read = (pattern: string) => globSync(pattern).map((file) => ({ file, code: readFileSync(file, "utf8") }));
const queries = read("src/**/*.{ts,tsx}").filter(({ code }) => /^\s*"use cache";$/m.test(code));
const actions = read("src/features/**/*actions.ts").filter(({ code }) => /\bupdateTag\(/.test(code));

test("everything that is kept for a day is cleared by a change in Studio", () => {
  assert.ok(queries.length >= 5 && actions.length >= 5);
  for (const { file, code } of queries) {
    // Each part that is kept, up to the next one: its time and its tags stand at the top of it.
    for (const kept of code.split(/^\s*"use cache";$/m).slice(1)) {
      const [, life] = /cacheLife\("(\w+)"\)/.exec(kept) ?? [];
      const tags = [...kept.matchAll(/cacheTag\("(\w+)"\)/g)].map(([, tag]) => tag);
      assert.equal(life, "days", file);
      assert.ok(tags.length > 0, `${file}: without a tag a change would show only a day later`);
      for (const tag of tags) assert.ok(actions.some((action) => action.code.includes(`"${tag}"`)), `no action of Studio clears "${tag}"`);
    }
  }
});

test("a description or caption changed in the library is cleared wherever visitors read it", () => {
  // The products and collections, the articles, the pages with the home page, the finished pieces, and the customers' photos.
  assert.deepEqual([...pictureTags].sort(), ["catalogue", "creations", "journal", "pages", "testimonials"]);
  const saves = actions.filter(({ code }) => code.includes("updateMedia(") && code.includes("for (const tag of pictureTags) updateTag(tag);"));
  assert.equal(saves.length, 1);
});

test("a build never takes the answers of the database from the build before it", () => {
  // Next.js would keep them in .next/cache for 15 minutes, without a tag, so nothing in Studio could clear them.
  assert.match(readFileSync("src/db/client.ts", "utf8"), /neon\(url, \{ fetchOptions: \{ cache: "no-store" \} \}\)/);
});
