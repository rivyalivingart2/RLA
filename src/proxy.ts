import { NextResponse, type NextRequest } from "next/server";
import { LOCALE_COOKIE, isLocale, localePath, matchLocale, splitLocale } from "@/i18n/config";
import { SESSION_COOKIE } from "@/lib/auth/constants";

/**
 * Runs before a page is served. Two jobs:
 *
 * 1. Studio: a visitor with no session cookie is sent to the login page before
 *    any Studio page runs. This is only the first, cheap check; the real one
 *    (is the session valid, who is it) is requireStaff() inside each page.
 *    A server action is let through: it calls requireStaff() itself, and only
 *    its own answer can tell the open page that the login has ended. A
 *    redirect from here reaches that page as a failed connection.
 *
 * 2. Language: a public address without a language (/, /shop) is sent to the
 *    same address in the visitor's language: the one they chose before, or
 *    else their browser's language, or else English.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname === "/studio" || pathname.startsWith("/studio/")) {
    // The pages for getting in need no session: login, first-time setup, and a one-time password link.
    if (pathname === "/studio/login" || pathname === "/studio/setup" || pathname.startsWith("/studio/set-password/")) return NextResponse.next();
    const serverAction = request.method === "POST" && request.headers.has("next-action");
    if (!request.cookies.has(SESSION_COOKIE) && !serverAction) {
      return NextResponse.redirect(new URL("/studio/login", request.url));
    }
    return NextResponse.next();
  }

  if (splitLocale(pathname).locale) return NextResponse.next();

  const saved = request.cookies.get(LOCALE_COOKIE)?.value;
  const locale = isLocale(saved) ? saved : matchLocale(request.headers.get("accept-language"));
  const url = request.nextUrl.clone();
  url.pathname = localePath(locale, pathname);
  const response = NextResponse.redirect(url);
  // The answer depends on the visitor, so a shared cache must not reuse it for someone else.
  response.headers.set("Vary", "Accept-Language, Cookie");
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = {
  // Every address except the site's own files (_next), API routes, and the files in public/:
  // the folders brand, media, videos and images, and the few files served from the top level.
  // Add a new top-level folder of public/ here, or its files will be treated as pages.
  // Also left out: uploads/, the pictures and videos added in Studio, studio/files/upload/, which takes in their
  // parts, and studio/files/orders-export, which hands out the order list. Those two check the login themselves, so
  // that the open page is told when it has ended.
  matcher: ["/((?!api/|_next/|brand/|media/|videos/|images/|uploads/|studio/files/upload/|studio/files/orders-export$|robots\\.txt$|sitemap\\.xml$|favicon\\.ico$).*)"],
};
