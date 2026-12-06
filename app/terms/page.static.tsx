import type { Metadata } from "next";
import { TermsContent } from "../../components/legal-content";
export const metadata: Metadata = { title: "Terms of Service · Sentinel" };
export default function Page() { return <TermsContent />; }
