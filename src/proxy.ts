import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  getDefaultHomeForRole,
  isAdminRole,
  SESSION_COOKIE_NAME,
  verifySessionToken,
} from "@/lib/auth";

const PUBLIC_PATHS = ["/login", "/api/auth/login", "/api/auth/logout"];

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`)
  );
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = verifySessionToken(token);

  if (pathname === "/") {
    // Visitors get the public landing page; signed-in users go straight to their home.
    if (!session) {
      return NextResponse.next();
    }
    return NextResponse.redirect(
      new URL(getDefaultHomeForRole(session.role), request.url)
    );
  }

  if (pathname === "/login") {
    if (request.nextUrl.searchParams.get("session") === "invalid") {
      const response = NextResponse.next();
      response.cookies.delete(SESSION_COOKIE_NAME);
      return response;
    }
    if (session) {
      return NextResponse.redirect(
        new URL(getDefaultHomeForRole(session.role), request.url)
      );
    }
    return NextResponse.next();
  }

  if (isPublicPath(pathname)) {
    return NextResponse.next();
  }

  if (!session) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  const isAdminRoute =
    pathname.startsWith("/admin") || pathname.startsWith("/api/admin");

  if (isAdminRoute && !isAdminRole(session.role)) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { error: "Access denied. Administrator or Facility Manager privileges required." },
        { status: 403 }
      );
    }
    return NextResponse.redirect(new URL("/schedule", request.url));
  }

  return NextResponse.next();
}

export const config = {
  // Static assets (images, the public 3D models) skip the auth gate; the landing page needs them signed out.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|models/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|glb)$).*)"],
};
