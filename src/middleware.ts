import { jwtVerify } from "jose";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

const PUBLIC_PATHS = ["/api/auth/login"];

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some(
    (p) => pathname === p || pathname.startsWith(p + "/"),
  );
}

function unauthorized(): NextResponse {
  return NextResponse.json(
    {
      success: false,
      error: { code: "UNAUTHORIZED", message: "인증이 필요합니다" },
    },
    { status: 401 },
  );
}

export async function middleware(req: NextRequest): Promise<NextResponse> {
  const { pathname } = req.nextUrl;

  if (!pathname.startsWith("/api/") || isPublicPath(pathname)) {
    return NextResponse.next();
  }

  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return unauthorized();
  }

  const token = authHeader.slice(7);
  const jwtSecret = process.env.JWT_SECRET;
  if (!jwtSecret) {
    return unauthorized();
  }

  try {
    const secret = new TextEncoder().encode(jwtSecret);
    const { payload } = await jwtVerify(token, secret);

    const userId = payload["userId"];
    const role = payload["role"];

    if (typeof userId !== "number" || typeof role !== "string") {
      return unauthorized();
    }

    const requestHeaders = new Headers(req.headers);
    requestHeaders.set("x-user-id", String(userId));
    requestHeaders.set("x-user-role", role);

    return NextResponse.next({ request: { headers: requestHeaders } });
  } catch {
    return unauthorized();
  }
}

export const config = {
  matcher: ["/api/:path*"],
};
