import assert from "node:assert/strict";
import { test } from "node:test";
import { calendarDate, dateTime } from "@/components/studio/format";
import { studioNav, studioPart } from "@/lib/site-config";

test("a date in Studio is in Indian time and can only be split after the comma", () => {
  const text = dateTime(new Date("2027-01-01T05:25:00Z"));
  assert.equal(text.replace(/\u00a0/g, " "), "1 Jan 2027, 10:55 am");
  assert.deepEqual(text.match(/ /g)?.length, 1, "one ordinary space, the one after the comma");
  assert.match(text, /^1\u00a0Jan\u00a02027, 10:55\u00a0am$/);
  assert.equal(calendarDate("2027-01-31"), "31 Jan 2027");
});

test("the Studio menu marks the part a page belongs to", () => {
  const part = (pathname: string) => studioPart(pathname, studioNav)?.label;
  assert.equal(part("/studio"), "Dashboard");
  assert.equal(part("/studio/products"), "Products");
  assert.equal(part("/studio/products/DP001"), "Products");
  assert.equal(part("/studio/products/categories"), "Products");
  assert.equal(part("/studio/orders/RLA-7KQ4M-X2PDB"), "Orders");
  assert.equal(part("/studio/productsheet"), undefined, "only a whole part of the address counts");
  assert.equal(part("/studio/unknown"), undefined, "and never the dashboard by accident");
});
