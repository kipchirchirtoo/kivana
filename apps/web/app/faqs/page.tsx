import type { Metadata } from "next";
import { serverApi } from "@/lib/api";

export const metadata: Metadata = { title: "FAQs", description: "Answers to common questions about ordering, delivery and payment at Kivana Care." };
export const dynamic = "force-dynamic";

export default async function FaqPage() {
  const res = await serverApi<{ id: string; question: string; answer: string }[]>("/content/faqs");
  const faqs = res?.data ?? [];
  const ld = { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.question, acceptedAnswer: { "@type": "Answer", text: f.answer } })) };
  return (
    <div className="container-page max-w-3xl py-16 lg:py-24">
      {faqs.length > 0 && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />}
      <p className="eyebrow">Help</p>
      <h1 className="mt-2 text-5xl">Frequently asked questions</h1>
      <div className="mt-10 divide-y divide-line border-y border-line">
        {faqs.length === 0 && <p className="py-8 text-muted">No FAQs have been published yet.</p>}
        {faqs.map((f) => (
          <details key={f.id} className="group py-5">
            <summary className="flex cursor-pointer list-none items-center justify-between font-serif text-2xl text-cocoa">{f.question}<span className="ml-4 text-xl transition group-open:rotate-45" aria-hidden>+</span></summary>
            <p className="mt-3 whitespace-pre-line leading-relaxed text-ink/85">{f.answer}</p>
          </details>
        ))}
      </div>
    </div>
  );
}
