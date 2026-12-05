// Server-side identity for pages, route handlers and db/accounts.ts.
// Replaces v182's app/chatgpt-auth.ts (hosted identity headers) with the
// signed session cookie minted by the /auth routes. Same return shape.
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { readSession, safeReturnPath, SESSION_COOKIE } from "../lib/session";

export type SentinelUser = {
  id: string;
  displayName: string;
  email: string;
  fullName: string | null;
};

export async function getUser(): Promise<SentinelUser | null> {
  const jar = await cookies();
  const session = readSession(jar.get(SESSION_COOKIE)?.value);
  if (!session) return null;
  return { id: session.sub, displayName: session.name ?? session.email, email: session.email, fullName: session.name };
}

export async function requireUser(returnTo: string): Promise<SentinelUser> {
  const user = await getUser();
  if (user) return user;
  redirect(signInPath(returnTo));
}

export function signInPath(returnTo: string): string {
  return `/login?return_to=${encodeURIComponent(safeReturnPath(returnTo))}`;
}

export function signOutPath(returnTo = "/"): string {
  return `/auth/logout?return_to=${encodeURIComponent(safeReturnPath(returnTo))}`;
}
