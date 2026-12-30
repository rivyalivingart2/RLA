import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE } from "@/lib/auth/constants";

/**
 * First, cheap check for Studio: a visitor with no session cookie is sent to
 * the login page before any Studio page runs. The real check (is the session
 * valid, who is it) is requireStaff() inside each page.
 */
export function proxy(request: NextRequest) {
  if (request.nextUrl.pathname === "/studio/login") return NextResponse.next();
  if (!request.cookies.has(SESSION_COOKIE)) {
    return NextResponse.redirect(new URL("/studio/login", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/studio/:path*"],
};
