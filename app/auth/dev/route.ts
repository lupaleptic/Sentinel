// Loopback-only development sign-in (SENTINEL_DEV_LOGIN=1). Lets the owner test
// roles locally without an identity provider. Never available on a real origin.
import { NextRequest, NextResponse } from "next/server";
import { SITE_ORIGIN } from "../../../lib/access-policy";
import { cookieOptions, createSession, devLoginEnabled, safeReturnPath, SESSION_COOKIE, SESSION_TTL_MS } from "../../../lib/session";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  if (!devLoginEnabled(request.headers.get("host"))) return NextResponse.json({ error: "Not available." }, { status: 404 });
  if (request.headers.get("origin") !== SITE_ORIGIN) return NextResponse.json({ error: "This action must come from Sentinel." }, { status: 403 });
  const form = await request.formData();
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const name = String(form.get("name") ?? "").trim().slice(0, 100) || null;
  const returnTo = safeReturnPath(String(form.get("return_to") ?? "/account"));
  if (!/^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(email)) return NextResponse.redirect(new URL(`/login?error=email&return_to=${encodeURIComponent(returnTo)}`, SITE_ORIGIN), 303);
  const response = NextResponse.redirect(new URL(returnTo, SITE_ORIGIN), 303);
  response.cookies.set(SESSION_COOKIE, createSession({ sub: `dev:${email}`, email, name }), cookieOptions(SESSION_TTL_MS / 1000));
  return response;
}
