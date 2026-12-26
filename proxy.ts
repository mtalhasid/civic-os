
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";

import { isProtectedRoute } from "@/server/auth/protectedRoutes";

export async function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;

  if (!isProtectedRoute(pathname)) {
    return NextResponse.next();
  }

  const token = await getToken({
    req,
    secret: process.env.NEXTAUTH_SECRET,
  });

  if (token) {
    return NextResponse.next();
  }

  const url = req.nextUrl.clone();

  // The existing homepage is the configured NextAuth sign-in page.
  url.pathname = "/";
  url.search = "";
  url.searchParams.set("callbackUrl", `${pathname}${search}`);

  return NextResponse.redirect(url);
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/upload/:path*",
    "/notifications/:path*",
    "/profile/:path*",
  ],
};
