import { NextRequest, NextResponse } from "next/server";
import { SITE_ORIGIN } from "../../../lib/access-policy";
import { cookieOptions, createSession, FLOW_COOKIE, SESSION_COOKIE, SESSION_TTL_MS, unseal } from "../../../lib/session";
import { exchangeCode } from "../../../lib/oidc";

export const dynamic = "force-dynamic";

type Flow = { state: string; verifier: string; returnTo: string; exp: number };

export async function GET(request: NextRequest) {
  const flow = unseal<Flow>(request.cookies.get(FLOW_COOKIE)?.value);
  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");
  const fail = (reason: string) => {
    const response = NextResponse.redirect(new URL(`/login?error=${reason}`, SITE_ORIGIN));
    response.cookies.set(FLOW_COOKIE, "", cookieOptions(0));
    return response;
  };
  if (!flow || flow.exp < Date.now() || !code || !state || state !== flow.state) return fail("expired");
  try {
    const identity = await exchangeCode(code, flow.verifier, `${SITE_ORIGIN}/auth/callback`);
    const response = NextResponse.redirect(new URL(flow.returnTo || "/account", SITE_ORIGIN));
    response.cookies.set(SESSION_COOKIE, createSession(identity), cookieOptions(SESSION_TTL_MS / 1000));
    response.cookies.set(FLOW_COOKIE, "", cookieOptions(0));
    return response;
  } catch (error) {
    console.error("[sentinel] sign-in callback failed", error);
    return fail("verification");
  }
}
