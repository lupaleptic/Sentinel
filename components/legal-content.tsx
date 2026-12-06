// Plain-language legal pages. They are a starting point written for this
// product, not legal advice: have them reviewed for your jurisdiction.
import Link from "next/link";
import { LegalPage } from "./legal-page";
import { LEGAL, contactLine } from "../lib/legal";

export function TermsContent() {
  return (
    <LegalPage title="Terms of Service" intro={`These terms govern your use of Sentinel${LEGAL.name !== "Sentinel" ? `, provided by ${LEGAL.name}` : ""}. By creating an account or using the service, you agree to them.`}>
      <section>
        <h2>1. What Sentinel is</h2>
        <p>Sentinel is a market-monitoring tool. It shows whether USDT perpetual futures markets are in an uptrend, a downtrend or no confirmed trend on several timeframes, and how price has moved since that state began.</p>
      </section>
      <section>
        <h2>2. Not financial advice</h2>
        <p>Sentinel provides general market information only. Nothing in the service is investment, financial, legal or tax advice, a recommendation to buy or sell, or a forecast. Trend readings describe past and current price behaviour and can change at any time. Trading futures carries a high risk of loss, including more than your initial deposit when leverage is used. You alone are responsible for your trading decisions. Past performance does not guarantee future results.</p>
      </section>
      <section>
        <h2>3. No orders, no alerts, no guarantees</h2>
        <p>Sentinel never places orders, holds funds or connects to your exchange account. We do not guarantee that readings are accurate, complete, timely or uninterrupted. Market data comes from third-party exchanges and may be delayed, incorrect or unavailable.</p>
      </section>
      <section>
        <h2>4. Your account</h2>
        <p>You must be at least 18 years old and allowed to use this kind of service where you live. Keep your sign-in secure; you are responsible for activity on your account. One person per account. Do not share, resell or redistribute access or readings.</p>
      </section>
      <section>
        <h2>5. Plans, trial and billing</h2>
        <p>New accounts receive a 7-day Starter trial. Paid plans are billed monthly in US dollars, in advance, through our payment processor Stripe, and renew automatically each month until cancelled. You can cancel at any time from your account; cancellation takes effect at the end of the current billing period and you keep access until then. Prices may change with at least 14 days&apos; notice before your next renewal. Refunds are covered by our <Link href="/refunds/">Refund Policy</Link>.</p>
      </section>
      <section>
        <h2>6. Acceptable use</h2>
        <p>Do not scrape, copy or automate access to the service, reverse engineer how readings are produced, interfere with its operation, or use it for anything unlawful. We may suspend or close accounts that break these terms.</p>
      </section>
      <section>
        <h2>7. Intellectual property</h2>
        <p>Sentinel, its design, software and readings belong to {LEGAL.name}. You may share the performance cards Sentinel generates for personal, non-commercial use.</p>
      </section>
      <section>
        <h2>8. Limitation of liability</h2>
        <p>The service is provided &quot;as is&quot; and &quot;as available&quot;. To the fullest extent the law allows, {LEGAL.name} is not liable for trading losses, lost profits, or indirect or consequential damages. Our total liability for any claim is limited to the amount you paid us in the three months before the claim.</p>
      </section>
      <section>
        <h2>9. Changes and termination</h2>
        <p>We may update the service and these terms. We will post changes here and, for material changes, tell you in advance. You may stop using Sentinel and close your account at any time.</p>
      </section>
      <section>
        <h2>10. Governing law and contact</h2>
        <p>{LEGAL.law ? `These terms are governed by the laws of ${LEGAL.law}.` : "These terms are governed by the laws of the place where the provider is established."} Questions: {contactLine()}.</p>
      </section>
    </LegalPage>
  );
}

export function PrivacyContent() {
  return (
    <LegalPage title="Privacy Policy" intro="This policy explains what personal data we collect when you use Sentinel, why, and the choices you have.">
      <section>
        <h2>What we collect</h2>
        <ul>
          <li><strong>Account details:</strong> your email address, name and a sign-in identifier from our sign-in provider.</li>
          <li><strong>Subscription details:</strong> your plan, billing status and renewal date. Card details are handled by Stripe and never reach our servers.</li>
          <li><strong>Technical data:</strong> a session cookie that keeps you signed in, and standard server logs (such as IP address and time of request) kept for security.</li>
        </ul>
        <p>We do not use advertising trackers and we do not sell your data.</p>
      </section>
      <section>
        <h2>Why we use it</h2>
        <p>To provide the service, sign you in, apply your plan, take payments, keep the service secure, and contact you about your account or important changes.</p>
      </section>
      <section>
        <h2>Who processes it for us</h2>
        <ul>
          <li><strong>Auth0 (Okta)</strong> for sign-in.</li>
          <li><strong>Stripe</strong> for payments and invoices.</li>
          <li><strong>Fly.io</strong> for hosting.</li>
        </ul>
        <p>Market prices come from public exchange data feeds; no personal data is sent to them.</p>
      </section>
      <section>
        <h2>How long we keep it</h2>
        <p>Account data is kept while your account is open. Billing records are kept as long as tax law requires. Server logs are kept for up to 30 days.</p>
      </section>
      <section>
        <h2>Your choices and rights</h2>
        <p>You can ask to access, correct, export or delete your personal data, or object to how we use it. Depending on where you live (for example under the GDPR or CCPA) you may have further rights, including complaining to a data protection authority. To make a request, {contactLine()}.</p>
      </section>
      <section>
        <h2>Cookies</h2>
        <p>Sentinel uses one essential session cookie to keep you signed in. It is not used for tracking.</p>
      </section>
      <section>
        <h2>Changes</h2>
        <p>We will post updates to this policy here and tell you about material changes.</p>
      </section>
    </LegalPage>
  );
}

export function RefundsContent() {
  return (
    <LegalPage title="Refund Policy" intro="We want you to be confident before you pay, which is why every new account starts with a free 7-day Starter trial.">
      <section>
        <h2>First payment</h2>
        <p>If Sentinel is not for you, ask for a refund within 7 days of your first paid charge and we will refund it in full.</p>
      </section>
      <section>
        <h2>Renewals</h2>
        <p>Monthly renewals are not refunded, but you can cancel at any time from your account. Cancelling stops the next renewal and you keep access until the end of the period you paid for.</p>
      </section>
      <section>
        <h2>Service problems</h2>
        <p>If the service was unavailable for a significant part of your billing period, contact us and we will make it right with a credit or a partial refund.</p>
      </section>
      <section>
        <h2>How to ask</h2>
        <p>To request a refund, {contactLine()} with the email address on your account. Refunds go back to the original payment method, usually within 5–10 business days. This policy does not affect any rights you have under consumer law where you live.</p>
      </section>
    </LegalPage>
  );
}
