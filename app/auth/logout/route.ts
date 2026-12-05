import { NextRequest, NextResponse } from "next/server";
import { SITE_ORIGIN } from "../../../lib/access-policy";
import { cookieOptions, safeReturnPath, SESSION_COOKIE } from "../../../lib/session";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const response = NextResponse.redirect(new URL(safeReturnPath(request.nextUrl.searchParams.get("return_to")), SITE_ORIGIN));
  response.cookies.set(SESSION_COOKIE, "", cookieOptions(0));
  return response;
}
