import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIE = "lk_session";

/**
 * Fast path only: sends visitors with no session cookie straight to the sign-in page.
 * The cookie itself is verified on the server for every page and action (see lib/session.ts).
 */
export function proxy(request: NextRequest) {
  if (request.cookies.has(SESSION_COOKIE)) return NextResponse.next();
  return NextResponse.redirect(new URL("/login", request.url));
}

export const config = {
  matcher: ["/((?!login|_next/|favicon.ico).*)"],
};
