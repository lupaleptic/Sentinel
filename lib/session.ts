// Signed, HttpOnly session cookies for the trusted server-side identity.
//
// v182 relied on its host to inject verified identity headers. This rebuild owns
// the identity boundary itself: only this module mints sessions, and it does so
// only after an identity provider (or the loopback-only development sign-in) has
// verified the email address. Nothing a browser sends besides this signed cookie
// is ever treated as identity.
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

export const SESSION_COOKIE = "sentinel_session";
export const FLOW_COOKIE = "sentinel_auth_flow";
export const SESSION_TTL_MS = 7 * 86400000;

export type SessionIdentity = {
  /** Stable subject: provider-scoped, never an email or display name. */
  sub: string;
  email: string;
  name: string | null;
  /** Expiry, epoch ms. */
  exp: number;
};

let cachedSecret: Buffer | undefined;

export function sessionSecret(): Buffer {
  if (cachedSecret) return cachedSecret;
  const configured = process.env.SENTINEL_SESSION_SECRET;
  if (configured) {
    if (configured.length < 32) throw new Error("SENTINEL_SESSION_SECRET must be at least 32 characters");
    cachedSecret = Buffer.from(configured, "utf8");
    return cachedSecret;
  }
  // A real (non-loopback) origin must configure its own secret.
  if (!isLoopbackHost(configuredOriginHost())) throw new Error("SENTINEL_SESSION_SECRET is required for a non-local origin");
  // Local preview: generate once and keep it beside the local database.
  const file = path.join(/*turbopackIgnore: true*/ process.cwd(), ".data", "session-secret");
  if (!existsSync(file)) {
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, randomBytes(48).toString("hex"), { mode: 0o600 });
  }
  cachedSecret = Buffer.from(readFileSync(file, "utf8").trim(), "utf8");
  return cachedSecret;
}

function sign(body: string, secret = sessionSecret()) {
  return createHmac("sha256", secret).update(body).digest("base64url");
}

export function seal(payload: object, secret?: Buffer): string {
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  return `${body}.${sign(body, secret)}`;
}

export function unseal<T>(token: string | undefined | null, secret?: Buffer): T | null {
  if (!token || token.length > 4096) return null;
  const [body, mac, extra] = token.split(".");
  if (!body || !mac || extra !== undefined) return null;
  const expected = Buffer.from(sign(body, secret));
  const given = Buffer.from(mac);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    return JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as T;
  } catch {
    return null;
  }
}

export function createSession(input: Omit<SessionIdentity, "exp">, now = Date.now(), secret?: Buffer) {
  const email = input.email.trim().toLowerCase();
  if (!input.sub || !email.includes("@")) throw new Error("A verified subject and email are required");
  return seal({ sub: input.sub, email, name: input.name, exp: now + SESSION_TTL_MS } satisfies SessionIdentity, secret);
}

export function readSession(token: string | undefined | null, now = Date.now(), secret?: Buffer): SessionIdentity | null {
  const s = unseal<SessionIdentity>(token, secret);
  if (!s || typeof s.sub !== "string" || typeof s.email !== "string" || typeof s.exp !== "number" || s.exp <= now) return null;
  return s;
}

export function cookieOptions(maxAgeSeconds: number) {
  const secure = (process.env.SENTINEL_ORIGIN || "").startsWith("https://");
  return { httpOnly: true, sameSite: "lax" as const, secure, path: "/", maxAge: maxAgeSeconds };
}

/** Only same-site relative paths, never back into the auth routes. */
export function safeReturnPath(value: string | null | undefined): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return "/";
  let url: URL;
  try {
    url = new URL(value, "https://app.local");
  } catch {
    return "/";
  }
  if (url.origin !== "https://app.local" || url.pathname.startsWith("/auth/")) return "/";
  return `${url.pathname}${url.search}${url.hash}`;
}

export function isLoopbackHost(host: string | null | undefined) {
  if (!host) return false;
  const name = host.replace(/:\d+$/, "").replace(/^\[|\]$/g, "").toLowerCase();
  return name === "localhost" || name === "127.0.0.1" || name === "::1" || name.endsWith(".localhost");
}

/**
 * Development sign-in exists only when explicitly enabled, the configured public
 * origin is itself a loopback address, and the request arrived for a loopback host.
 * A Host header alone is not trusted: a deployment with a real origin never offers it.
 */
export function devLoginEnabled(host: string | null | undefined) {
  if (process.env.SENTINEL_DEV_LOGIN !== "1") return false;
  return isLoopbackHost(configuredOriginHost()) && isLoopbackHost(host);
}

function configuredOriginHost(): string | null {
  try {
    return new URL(process.env.SENTINEL_ORIGIN || "http://127.0.0.1:8787").host;
  } catch {
    return null;
  }
}

export function oidcConfigured() {
  return !!(process.env.OIDC_ISSUER && process.env.OIDC_CLIENT_ID && process.env.OIDC_CLIENT_SECRET);
}
