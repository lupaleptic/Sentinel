// Minimal OpenID Connect authorization-code flow with PKCE (server-side only).
// Works with any standards-compliant issuer (Auth0, Okta, Entra ID, Google,
// Keycloak, ...). Identity is accepted only from the issuer's token + userinfo
// endpoints over TLS, and only with a verified email address.
import { createHash, randomBytes } from "node:crypto";

type Discovery = { authorization_endpoint: string; token_endpoint: string; userinfo_endpoint: string; issuer: string };
let discovery: { at: number; value: Discovery } | undefined;

export function oidcSettings() {
  const issuer = (process.env.OIDC_ISSUER || "").replace(/\/+$/, "");
  return { issuer, clientId: process.env.OIDC_CLIENT_ID || "", clientSecret: process.env.OIDC_CLIENT_SECRET || "", scope: process.env.OIDC_SCOPE || "openid email profile" };
}

export async function discover(): Promise<Discovery> {
  if (discovery && discovery.at > Date.now() - 3600000) return discovery.value;
  const { issuer } = oidcSettings();
  if (!issuer.startsWith("https://")) throw new Error("OIDC_ISSUER must be an https URL");
  const response = await fetch(`${issuer}/.well-known/openid-configuration`, { cache: "no-store", signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error(`Identity provider discovery failed (${response.status})`);
  const value = (await response.json()) as Discovery;
  if (!value.authorization_endpoint || !value.token_endpoint || !value.userinfo_endpoint) throw new Error("Identity provider discovery is incomplete");
  discovery = { at: Date.now(), value };
  return value;
}

export function pkcePair() {
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge };
}

export function randomToken() {
  return randomBytes(24).toString("base64url");
}

export async function exchangeCode(code: string, verifier: string, redirectUri: string) {
  const { clientId, clientSecret } = oidcSettings();
  const d = await discover();
  const tokenResponse = await fetch(d.token_endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: redirectUri, client_id: clientId, client_secret: clientSecret, code_verifier: verifier }),
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
  if (!tokenResponse.ok) throw new Error(`Token exchange failed (${tokenResponse.status})`);
  const tokens = (await tokenResponse.json()) as { access_token?: string };
  if (!tokens.access_token) throw new Error("Token exchange returned no access token");
  const infoResponse = await fetch(d.userinfo_endpoint, { headers: { Authorization: `Bearer ${tokens.access_token}`, Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(10000) });
  if (!infoResponse.ok) throw new Error(`Userinfo failed (${infoResponse.status})`);
  const info = (await infoResponse.json()) as { sub?: string; email?: string; email_verified?: boolean | string; name?: string };
  const verified = info.email_verified === true || info.email_verified === "true";
  if (!info.sub || !info.email || !verified) throw new Error("A verified email address is required to sign in");
  return { sub: `oidc:${new URL(d.issuer || oidcSettings().issuer).host}:${info.sub}`, email: info.email, name: info.name?.trim() || null };
}
