import Link from "next/link";
import { LegalLinks } from "../../components/legal-page";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { getUser, signOutPath } from "../identity";
import { devLoginEnabled, oidcConfigured, safeReturnPath } from "../../lib/session";
import { Brand, Icon } from "../../components/primitives";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Log in · Sentinel" };

const ERRORS: Record<string, string> = {
  unavailable: "Sign-in is not configured on this server yet.",
  provider: "The sign-in service could not be reached. Please try again.",
  expired: "That sign-in attempt expired. Please start again.",
  verification: "Sign-in needs a verified email address. Please try again.",
  email: "Enter a valid email address.",
};

export default async function Login({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const user = await getUser();
  const returnTo = safeReturnPath(typeof params.return_to === "string" ? params.return_to : "/account");
  const error = typeof params.error === "string" ? ERRORS[params.error] : undefined;
  const host = (await headers()).get("host");
  const oidc = oidcConfigured();
  const dev = devLoginEnabled(host);
  return (
    <main className="auth-page">
      <header className="auth-header">
        <Link href="/" aria-label="Sentinel dashboard">
          <Brand />
        </Link>
        <Link className="text-link" href="/">
          Explore the dashboard <Icon name="arrow" />
        </Link>
      </header>
      <div className="auth-layout">
        <section className="auth-story">
          <p className="eyebrow">Sentinel / Signal intelligence</p>
          <h1>
            A clearer read.
            <br />A quieter mind.
          </h1>
          <p className="auth-intro">
            Two checks, one rule, completed candles only. A clear view of the
            trend across every timeframe.
          </p>
          <div className="auth-condition-list">
            <div>
              <span>01</span>
              <span>EMA 5 vs BB middle</span>
              <span>Direction</span>
            </div>
            <div>
              <span>02</span>
              <span>MACD line vs 0</span>
              <span>Confirmation</span>
            </div>
            <div>
              <span>03</span>
              <span>Smaller timeframes</span>
              <span>Momentum</span>
            </div>
          </div>
        </section>
        <section className="auth-card">
          <div className="auth-card-symbol">
            <Icon name={user ? "check" : "lock"} />
          </div>
          <p className="eyebrow">
            {user ? "Account connected" : "Your workspace"}
          </p>
          <h2>{user ? "Welcome back." : "Log in to Sentinel"}</h2>
          <p className="auth-description">
            {user
              ? `Signed in as ${user.email}`
              : "Sign in securely to access your Sentinel account."}
          </p>
          {error && !user && <p className="auth-error" role="alert">{error}</p>}
          {user ? (
            <Link className="primary-button" href="/">
              Open dashboard <Icon name="arrow" />
            </Link>
          ) : oidc ? (
            <a className="primary-button" href={`/auth/login?return_to=${encodeURIComponent(returnTo)}`}>
              Continue to secure sign-in <Icon name="arrow" />
            </a>
          ) : !dev ? (
            <p className="auth-description">Sign-in has not been set up on this server. You can still explore the dashboard as a guest.</p>
          ) : null}
          {!user && dev && (
            <form className="dev-login" method="post" action="/auth/dev">
              <p className="eyebrow">Local development sign-in</p>
              <label>
                <span>Email</span>
                <input name="email" type="email" required autoComplete="email" placeholder="you@example.com" />
              </label>
              <label>
                <span>Name (optional)</span>
                <input name="name" type="text" maxLength={100} autoComplete="name" />
              </label>
              <input type="hidden" name="return_to" value={returnTo} />
              <button className="primary-button" type="submit">
                Sign in locally <Icon name="arrow" />
              </button>
              <small>Only offered on this computer while SENTINEL_DEV_LOGIN=1. No password is stored.</small>
            </form>
          )}
          <div className="auth-divider">
            <span>or</span>
          </div>
          <a
            className="secondary-button"
            href={user ? signOutPath("/login") : "/"}
          >
            {user ? "Sign out" : "Continue as a guest"}
            <Icon name="arrow" />
          </a>
          <div className="auth-security">
            <Icon name="lock" />
            <p>
              {user
                ? "Your account is connected. Market and preview preferences stay in this browser."
                : "Sign-in is handled by a secure identity provider. Sentinel never receives or stores your password."}
            </p>
          </div>
        </section>
      </div>
      <footer className="auth-footer">
        <span>Sentinel / Market intelligence</span>
        <span>Market information only. Not financial advice.</span>
        <LegalLinks />
      </footer>
    </main>
  );
}
