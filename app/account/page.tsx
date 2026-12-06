import Link from "next/link";
import {currentAccount,runtimeCatalog} from '../../db/accounts';
import {AccountActions} from '../../components/account-actions';
import type { Metadata } from "next";
import { requireUser, signOutPath } from "../identity";
import { Brand, Icon } from "../../components/primitives";
import { LegalLinks } from "../../components/legal-page";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Account · Sentinel" };
export default async function Account({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const wanted = (await searchParams).plan;
  const user = await requireUser("/account");
  const account=await currentAccount();
  const catalog=await runtimeCatalog();
  return (
    <main className="auth-page">
      <header className="auth-header">
        <Link href="/" aria-label="Sentinel dashboard">
          <Brand />
        </Link>
        <Link href="/" className="text-link">
          Back to markets <Icon name="arrow" />
        </Link>
      </header>
      <div className="account-main">
        <div className="breadcrumb">
          <span>Sentinel</span>
          <span>/</span>
          <span>Account</span>
        </div>
        <section className="auth-card">
          <div className="auth-card-symbol">
            <Icon name="user" />
          </div>
          <p className="eyebrow">Your account</p>
          <h1>
            Welcome back
            {user.fullName ? `, ${user.fullName.split(" ")[0]}` : ""}.
          </h1>
          <p className="account-description">
            You’re securely signed in to Sentinel.
          </p>
          <dl className="account-details">
            <div>
              <dt>Email</dt>
              <dd>{user.email}</dd>
            </div>
            <div>
              <dt>Membership</dt>
              <dd>
                <span className="badge">{catalog.access.source==='staff'?'Staff access':catalog.access.plan??'No active membership'}</span>
              </dd>
            </div>
          </dl>
          <p className="account-note">{catalog.access.source} access{catalog.access.expiresAt?` until ${new Date(catalog.access.expiresAt).toLocaleString()}`:''}. {account?.status==='suspended'?'This account is suspended.':''}</p>
          {account?.billing_plan&&<p className="account-note">Billing: {account.billing_plan} · {account.billing_status}{account.cancel_at_end?' · Cancels at the end of this billing period':''}</p>}
          <AccountActions plans={catalog.plans} connected={catalog.billingConnected} customer={!!account?.customer_id} staff={catalog.access.role!=='user'} suspended={account?.status==='suspended'} chosen={typeof wanted === 'string' ? wanted : undefined}/>
          {catalog.access.role!=='user'&&<Link className="secondary-button" href="/admin">Open admin</Link>}
          <Link className="primary-button" href="/">
            Open dashboard <Icon name="arrow" />
          </Link>
          <a
            className="secondary-button"
            href={signOutPath("/login")}
          >
            Sign out <Icon name="arrow" />
          </a>
        </section>
      </div>
      <footer className="auth-footer">
        <span>Sentinel / Account</span>
        <span>Market information only. Not financial advice.</span>
        <LegalLinks />
      </footer>
    </main>
  );
}
