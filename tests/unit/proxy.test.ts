import assert from "node:assert/strict";
import { test } from "node:test";
import { NextRequest } from "next/server";
import { SESSION_COOKIE } from "../../src/lib/auth/constants";
import { proxy } from "../../src/proxy";

const site = "https://rivya.example";
const ask = (path: string, init: { method?: string; headers?: Record<string, string> } = {}) => proxy(new NextRequest(`${site}${path}`, init));
const loggedIn = { cookie: `${SESSION_COOKIE}=a-token` };

test("a Studio page without a login cookie opens the login page", () => {
  for (const path of ["/studio", "/studio/products", "/studio/products/DP001/preview", "/studio/files/order/1"]) {
    assert.equal(ask(path).headers.get("location"), `${site}/studio/login`, path);
    assert.equal(ask(path, { headers: loggedIn }).headers.get("location"), null, `${path} with a cookie`);
  }
  for (const path of ["/studio/login", "/studio/setup", "/studio/set-password/a-link"]) assert.equal(ask(path).headers.get("location"), null, path);
});

test("a server action without a login cookie reaches its own login check, so the open page hears that the login has ended", () => {
  const action = { "next-action": "00abc" };
  assert.equal(ask("/studio/products/DP001", { method: "POST", headers: action }).headers.get("location"), null);
  // Only an action is let through: opening a page or sending anything else is not.
  assert.equal(ask("/studio/products/DP001", { headers: action }).headers.get("location"), `${site}/studio/login`);
  assert.equal(ask("/studio/products/DP001", { method: "POST" }).headers.get("location"), `${site}/studio/login`);
});
