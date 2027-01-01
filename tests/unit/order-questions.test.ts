import assert from "node:assert/strict";
import { test } from "node:test";
import { askedQuestions } from "../../src/features/orders/asked";
import { answerName, checkOrder } from "../../src/features/orders/schema";
import type { CatalogueField } from "../../src/features/products/types";

const choice = (key: string, values: string[], visibleWhen?: CatalogueField["visibleWhen"]): CatalogueField => ({
  key,
  type: "select",
  label: { en: key },
  options: values.map((value) => ({ value, label: { en: value } })),
  required: true,
  visibleWhen,
});

/** Wood, then the kind of teak only for Teak, then the age only for old teak. */
const chain: CatalogueField[] = [
  choice("wood", ["Teak", "Oak"]),
  choice("teak", ["New", "Old"], { field: "wood", value: "Teak" }),
  { key: "age", type: "text", label: { en: "age" }, options: [], required: true, visibleWhen: { field: "teak", value: "Old" } },
];

test("a question is asked only while the question it depends on is asked", () => {
  const asked = (answers: Record<string, string>) => askedQuestions(chain, (key) => answers[key]).map((field) => field.key);
  assert.deepEqual(asked({}), ["wood"]);
  assert.deepEqual(asked({ wood: "Teak" }), ["wood", "teak"]);
  assert.deepEqual(asked({ wood: "Teak", teak: "Old" }), ["wood", "teak", "age"]);
  assert.deepEqual(asked({ wood: "Oak", teak: "Old" }), ["wood"], "an earlier answer about teak does not keep the age on the form");
});

test("the server goes by the same rule as the form", () => {
  const customer = { name: "Asha Patel", phone: "9876543210", addressLine1: "12 Lake Road", city: "Surat", state: "Gujarat", pincode: "395007", consent: "yes" };
  const check = (answers: Record<string, string>) => checkOrder({ ...customer, ...Object.fromEntries(Object.entries(answers).map(([key, value]) => [answerName(key), value])) }, chain, "2027-01-01");

  const oak = check({ wood: "Oak", teak: "Old", age: "40 years" });
  assert.ok(oak.ok);
  assert.deepEqual(oak.order.answers, [{ question: "wood", answer: "Oak" }]);

  const old = check({ wood: "Teak", teak: "Old" });
  assert.ok(!old.ok);
  assert.deepEqual(old.problems, { [answerName("age")]: "required" });
});
