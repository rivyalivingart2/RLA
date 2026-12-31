import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { contrastRatio, passesAA } from "../../src/lib/contrast";
import { brandColours, hexOf, statusColours, textPairings } from "../../src/styles/palette";

const css = readFileSync("src/styles/tokens.css", "utf8");

test("the colour list matches src/styles/tokens.css", () => {
  for (const colour of [...brandColours, ...statusColours]) {
    const match = css.match(new RegExp(`${colour.token}:\\s*(#[0-9a-f]{6})`, "i"));
    assert.ok(match, `${colour.token} is defined in tokens.css as a hex colour`);
    assert.equal(match[1].toLowerCase(), colour.hex, `${colour.name} (${colour.token})`);
  }
});

test("contrast is calculated as WCAG defines it", () => {
  assert.equal(contrastRatio("#000000", "#ffffff"), 21);
  assert.equal(contrastRatio("#777777", "#777777"), 1);
  assert.ok(Math.abs(contrastRatio("#767676", "#ffffff") - 4.54) < 0.01);
});

test("every text and background pairing the site uses passes WCAG AA", () => {
  for (const pair of textPairings) {
    const ratio = contrastRatio(hexOf(pair.textToken), hexOf(pair.onToken));
    assert.ok(passesAA(ratio, pair.large), `${pair.text} on ${pair.on} is ${ratio.toFixed(2)}:1`);
  }
});

test("Antique Gold is too dim for text, which is why it is used for borders only", () => {
  assert.ok(!passesAA(contrastRatio(hexOf("--brand-gold-dark"), hexOf("--surface-raised"))));
  // A field's border must still be seen: 3:1 against the field and the page.
  assert.ok(contrastRatio(hexOf("--brand-gold-dark"), hexOf("--surface")) >= 3);
  assert.ok(contrastRatio(hexOf("--brand-gold-dark"), hexOf("--brand-obsidian")) >= 3);
});
