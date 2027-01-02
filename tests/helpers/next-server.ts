import { registerHooks } from "node:module";
import type { Db } from "../../src/db/client";
import type { Staff } from "../../src/features/staff/store";
import type { Locale } from "../../src/i18n/config";

/*
 * Stands in for the server around a page or a server action (the cache of
 * Next.js, the language of the address, the login and the database
 * connection), so that a test can open the page or press the button itself.
 * Import the code of the site with `await import(...)` inside the test, after
 * this file:
 *
 *   request.db = db; request.staff = owner;
 *   const { removeInstagramPostAction } = await import("../../src/features/instagram/studio-actions");
 */
const replaced = new Set(["next/cache", "next/navigation", "next/root-params", "server-only", "@/lib/auth/session", "@/db/client"]);
registerHooks({ resolve: (specifier, context, next) => next(replaced.has(specifier) && context.parentURL !== import.meta.url ? import.meta.url : specifier, context) });

/** Who asks, in which language and database, and what came of it: the cached parts of the website that were cleared, and whether the pages that the browser keeps were (`refresh`). */
export const request: { db?: Db; staff?: Staff; locale: Locale; cleared: string[]; refreshed: boolean } = { locale: "en", cleared: [], refreshed: false };

/** What Next.js throws to leave a page or an action. `to` is the address it leads to, or "404". */
class Leaves extends Error {
  constructor(readonly to: string) {
    super(`Leaves for ${to}`);
  }
}

/** Runs an action or a page: what it answered, what it cleared, and the address it led to instead ("404" for "not found"). */
export async function run<Answer>(task: () => Promise<Answer>): Promise<{ answer?: Answer; cleared: string[]; to?: string }> {
  request.cleared = [];
  request.refreshed = false;
  try {
    return { answer: await task(), cleared: request.cleared };
  } catch (error) {
    if (!(error instanceof Leaves)) throw error;
    return { cleared: request.cleared, to: error.to };
  }
}

/* What the code of the site imports instead. The rest of Next.js is as it is. */
export * from "next/navigation";
export const updateTag = (tag: string) => void request.cleared.push(tag);
export const refresh = () => void (request.refreshed = true);
export const cacheLife = () => {};
export const cacheTag = () => {};
export function redirect(address: string): never {
  throw new Leaves(address);
}
export const permanentRedirect = redirect;
export const notFound = () => redirect("404");
export const locale = async () => request.locale;
export const getDb = () => request.db;
export const requireStaff = async () => request.staff ?? null;
export const requireOwner = async () => (request.staff?.role === "owner" ? request.staff : redirect("/studio"));
