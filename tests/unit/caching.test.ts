import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import { test } from "node:test";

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
    // Each part that is kept, up to the next one: its time and its tag stand at the top of it.
    for (const kept of code.split(/^\s*"use cache";$/m).slice(1)) {
      const [, life] = /cacheLife\("(\w+)"\)/.exec(kept) ?? [];
      const [, tag] = /cacheTag\("(\w+)"\)/.exec(kept) ?? [];
      assert.equal(life, "days", file);
      assert.ok(tag, `${file}: without a tag a change would show only a day later`);
      assert.ok(actions.some((action) => action.code.includes(`"${tag}"`)), `no action of Studio clears "${tag}"`);
    }
  }
});
