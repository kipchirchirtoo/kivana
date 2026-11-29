import type { Metadata } from "next";
import { getSettings } from "@/lib/settings";
import { TERMS } from "@/lib/legal";
import { LegalPage } from "@/components/legal/legal-page";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: "The terms for shopping with Kivana Care online and in store in Nairobi, Kenya.",
  alternates: { canonical: "/terms" },
};

export default async function TermsPage() {
  return <LegalPage doc={TERMS} s={await getSettings()} other={{ href: "/privacy-policy", label: "Read our Privacy Policy" }} />;
}
