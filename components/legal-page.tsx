import Link from "next/link";
import type { ReactNode } from "react";
import { Brand, Icon } from "./primitives";
import { LEGAL } from "../lib/legal";

export function LegalPage({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return (
    <main className="auth-page legal-page">
      <header className="auth-header">
        <Link href="/" aria-label="Sentinel dashboard"><Brand /></Link>
        <Link href="/" className="text-link">Back to markets <Icon name="arrow" /></Link>
      </header>
      <article className="legal-main">
        <p className="eyebrow">Sentinel / Legal</p>
        <h1>{title}</h1>
        <p className="legal-intro">{intro}</p>
        <p className="legal-updated">Last updated {LEGAL.updated}</p>
        {children}
        <LegalLinks />
      </article>
    </main>
  );
}

export function LegalLinks() {
  return (
    <nav className="legal-links" aria-label="Legal">
      <Link href="/pricing/">Pricing</Link>
      <Link href="/terms/">Terms</Link>
      <Link href="/privacy/">Privacy</Link>
      <Link href="/refunds/">Refunds</Link>
    </nav>
  );
}
