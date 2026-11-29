import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { serverApi } from "@/lib/api";

export const dynamic = "force-dynamic";

const POLICIES: Record<string, { title: string; fallback: string }> = {
  shipping: { title: "Shipping & Delivery Policy", fallback: "Delivery options, fees and estimated times for your location are shown at checkout before you pay. Store pickup is available at Superior Centre, GM4, Nairobi (Monday to Saturday, 9:30 AM to 6:00 PM). You'll receive a tracking number by email when your order ships, where available." },
  returns: { title: "Returns & Refund Policy", fallback: "If there is a problem with your order, please contact us and we'll work with you to put it right. Our full returns and refund terms are being finalised and will be published here." },
  privacy: { title: "Privacy Policy", fallback: "We collect only the information needed to process your orders and run your account (such as your name, contact details and delivery address). Card details are handled by our payment provider's hosted page and are never stored by us. Our full privacy policy is being finalised and will be published here." },
  terms: { title: "Terms & Conditions", fallback: "By using this website and placing an order you agree to our terms of sale. Full terms and conditions are being finalised and will be published here." },
};

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  return { title: POLICIES[slug]?.title ?? "Policy" };
}

export default async function PolicyPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const p = POLICIES[slug];
  if (!p) notFound();
  const res = await serverApi<{ title?: string; body?: string } | null>(`/content/page/policy_${slug}`);
  const body = res?.data?.body || p.fallback;
  return (
    <article className="container-page max-w-3xl py-16 lg:py-24">
      <p className="eyebrow">Kivana Care</p>
      <h1 className="mt-2 text-5xl">{res?.data?.title || p.title}</h1>
      <div className="prose-kv mt-10 whitespace-pre-line">{body}</div>
    </article>
  );
}
