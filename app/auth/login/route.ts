import { NextRequest, NextResponse } from "next/server";
import { SITE_ORIGIN } from "../../../lib/access-policy";
import { cookieOptions, FLOW_COOKIE, oidcConfigured, safeReturnPath, seal } from "../../../lib/session";
import { discover, oidcSettings, pkcePair, randomToken } from "../../../lib/oidc";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const returnTo = safeReturnPath(request.nextUrl.searchParams.get("return_to"));
  if (!oidcConfigured()) return NextResponse.redirect(new URL(`/login?error=unavailable&return_to=${encodeURIComponent(returnTo)}`, SITE_ORIGIN));
  try {
    const d = await discover();
    const { clientId, scope } = oidcSettings();
    const { verifier, challenge } = pkcePair();
    const state = randomToken();
    const nonce = randomToken();
    const url = new URL(d.authorization_endpoint);
    url.search = new URLSearchParams({ response_type: "code", client_id: clientId, redirect_uri: `${SITE_ORIGIN}/auth/callback`, scope, state, nonce, code_challenge: challenge, code_challenge_method: "S256" }).toString();
    const response = NextResponse.redirect(url);
    response.cookies.set(FLOW_COOKIE, seal({ state, verifier, returnTo, exp: Date.now() + 600000 }), cookieOptions(600));
    return response;
  } catch (error) {
    console.error("[sentinel] sign-in start failed", error);
    return NextResponse.redirect(new URL(`/login?error=provider&return_to=${encodeURIComponent(returnTo)}`, SITE_ORIGIN));
  }
}
